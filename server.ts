import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  AGENT_FUNCTION_DECLARATIONS,
  ASTROFORM_SYSTEM_PROMPT,
  analyzeBusinessWithGemini,
  calculateExplainableScore,
  createGeminiClient,
  estimateTokenCostUsd,
  executeAgentToolCall,
  generateSalesMessagesWithGemini,
  generateStrategicRecommendationsWithGemini,
  isSafePublicHttpUrl,
  resolveSafeModel,
} from './server/services/geminiService';
import { getIntegrationsStatus } from './server/services/integrationsAdapter';
import {
  getPlaceDetailsForQualifiedProspect,
  getPlacesCacheStats,
  isProspectQualifiedForDetails,
  searchBusinessesViaAdapter,
} from './server/services/placesAdapter';
import { quotaService } from './server/services/quotaService';
import { DEFAULT_SCORING_WEIGHTS } from './src/data/astroformKnowledge';
import type { AgentToolCallRecord, Prospect } from './src/types/domain';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Simple per-IP in-memory rate limiter for AI endpoints
const rateBucket = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, maxPerMinute = 40): boolean {
  const now = Date.now();
  const cur = rateBucket.get(ip);
  if (!cur || cur.resetAt < now) {
    rateBucket.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (cur.count >= maxPerMinute) return false;
  cur.count += 1;
  return true;
}

const searchSchema = z.object({
  country: z.string().min(1).max(80),
  province: z.string().max(100).optional(),
  city: z.string().min(1).max(100),
  neighborhood: z.string().max(100).optional(),
  category: z.string().min(1).max(100),
  maxResults: z.number().int().min(1).max(20).default(10),
  productFocus: z.string().max(80).optional(),
  commercialTraits: z.string().max(300).optional(),
});

const analyzeSchema = z.object({
  business: z.object({
    businessName: z.string().min(1).max(180),
    category: z.string().min(1).max(100),
    city: z.string().min(1).max(100),
    country: z.string().max(80).optional(),
    address: z.string().max(250).optional(),
    website: z.string().max(300).optional(),
    phone: z.string().max(40).optional(),
    rating: z.number().min(0).max(5).optional(),
    reviewCount: z.number().int().min(0).optional(),
    digitalPresence: z.string().max(500).optional(),
  }),
  knowledgeDocs: z.array(z.any()).default([]),
  scoringWeights: z
    .object({
      productFit: z.number().min(0).max(100),
      digitalNeed: z.number().min(0).max(100),
      commercialActivity: z.number().min(0).max(100),
      infoQuality: z.number().min(0).max(100),
      contactChannel: z.number().min(0).max(100),
    })
    .optional(),
  model: z.string().optional(),
});

const proposalSchema = z.object({
  prospect: z.any(),
  channel: z.enum(['whatsapp', 'instagram', 'email', 'linkedin']),
  tone: z.string().min(1).max(120),
  identifiedNeed: z.string().min(1).max(500),
  productId: z.string().min(1).max(80),
  callToAction: z.string().min(1).max(240),
  isFirstContact: z.boolean().default(true),
  model: z.string().optional(),
});

const agentChatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .min(1)
    .max(30),
  context: z.object({
    prospects: z.array(z.any()).max(200).default([]),
    knowledgeDocs: z.array(z.any()).max(100).default([]),
    metrics: z.any(),
    operationMode: z.enum(['manual', 'asistido', 'investigacion_automatica']).default('asistido'),
    scoringWeights: z.any().optional(),
    model: z.string().optional(),
  }),
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/integrations/status', (_req: Request, res: Response) => {
  res.json({ integrations: getIntegrationsStatus() });
});

app.get('/api/quota/status', (_req: Request, res: Response) => {
  res.json({ quota: quotaService.getSnapshot(getPlacesCacheStats()) });
});

const quotaConfigSchema = z.object({
  preventiveLimitMaps: z.number().int().min(10).max(100).optional(),
  enforcePreventiveLimit: z.boolean().optional(),
  geminiDailyLimit: z.number().int().min(20).max(5000).optional(),
});

app.post('/api/quota/config', (req: Request, res: Response) => {
  const parsed = quotaConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Configuración de cuota inválida', details: parsed.error.issues });
    return;
  }
  const updated = quotaService.updateConfig(parsed.data);
  res.json({ quota: { ...updated, cacheStats: getPlacesCacheStats() } });
});

app.post('/api/prospecting/search', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    res.status(429).json({ error: 'Límite temporal de búsquedas alcanzado. Esperá unos segundos.' });
    return;
  }
  const parsed = searchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Parámetros de búsqueda inválidos', details: parsed.error.issues });
    return;
  }

  try {
    const ai = createGeminiClient();
    const result = await searchBusinessesViaAdapter(parsed.data, ai);
    if (result.quotaBlocked || result.resourceExhausted) {
      res.status(429).json({
        ...result,
        error: result.warning || 'Cuota de Google Maps alcanzada.',
      });
      return;
    }
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error al buscar negocios';
    res.status(500).json({
      error: message,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    });
  }
});

const placeDetailsSchema = z.object({
  placeId: z.string().min(3).max(180),
  prospectStatus: z.string().max(80).optional(),
  leadScore: z.number().min(0).max(100).optional(),
});

app.post('/api/prospecting/place-details', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    res.status(429).json({ error: 'Límite temporal de consultas alcanzado. Esperá unos segundos.' });
    return;
  }
  const parsed = placeDetailsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Place ID inválido', details: parsed.error.issues });
    return;
  }

  if (!isProspectQualifiedForDetails(parsed.data.prospectStatus, parsed.data.leadScore)) {
    res.status(403).json({
      error:
        'Para optimizar la cuota diaria, los detalles individuales de Place Details solo están permitidos para prospectos previamente calificados (estado Calificado+ o Lead Score ≥ 60).',
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    });
    return;
  }

  try {
    const result = await getPlaceDetailsForQualifiedProspect(parsed.data.placeId);
    if (result.quotaBlocked || result.resourceExhausted) {
      res.status(429).json({
        ...result,
        error: result.warning || 'Cuota diaria de Place Details alcanzada.',
      });
      return;
    }
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error consultando Place Details';
    res.status(500).json({
      error: message,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    });
  }
});

app.post('/api/ai/analyze-business', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    res.status(429).json({ error: 'Límite temporal de análisis alcanzado.' });
    return;
  }
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de negocio inválidos', details: parsed.error.issues });
    return;
  }
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY no está configurada en los secretos del servidor.',
    });
    return;
  }

  const startedAt = Date.now();
  try {
    const { analysis, tokenUsage } = await analyzeBusinessWithGemini(
      ai,
      parsed.data.business,
      parsed.data.knowledgeDocs,
      parsed.data.model
    );
    const scoreBreakdown = calculateExplainableScore(
      {
        ...parsed.data.business,
        recommendedProductId: analysis.recommendedProductId,
        analysis,
      },
      parsed.data.scoringWeights ?? DEFAULT_SCORING_WEIGHTS
    );
    res.json({
      analysis,
      scoreBreakdown,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      execution: {
        ...tokenUsage,
        durationMs: Date.now() - startedAt,
        isEstimatedCost: true,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error en análisis con Gemini';
    const status = message.includes('Cuota diaria') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
    res.status(status).json({ error: message, quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()) });
  }
});

app.post('/api/ai/generate-proposal', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 30)) {
    res.status(429).json({ error: 'Límite temporal de generación alcanzado.' });
    return;
  }
  const parsed = proposalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Solicitud de propuesta inválida', details: parsed.error.issues });
    return;
  }
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY no configurada en el servidor.' });
    return;
  }

  const startedAt = Date.now();
  try {
    const prospect = parsed.data.prospect as Prospect;
    if (prospect?.doNotContact) {
      res.status(403).json({
        error: 'Este contacto está marcado como "No contactar". No se pueden generar mensajes.',
      });
      return;
    }

    const out = await generateSalesMessagesWithGemini(ai, {
      prospect,
      channel: parsed.data.channel,
      tone: parsed.data.tone,
      identifiedNeed: parsed.data.identifiedNeed,
      productId: parsed.data.productId,
      callToAction: parsed.data.callToAction,
      isFirstContact: parsed.data.isFirstContact,
      model: parsed.data.model,
    });
    res.json({
      variants: out.variants,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      execution: {
        ...out.tokenUsage,
        durationMs: Date.now() - startedAt,
        isEstimatedCost: true,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error generando propuesta';
    const status = message.includes('Cuota diaria') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
    res.status(status).json({ error: message, quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()) });
  }
});

const recommendationsSchema = z.object({
  metrics: z.record(z.string(), z.any()),
  prospects: z.array(z.any()).max(200).default([]),
  model: z.string().optional(),
});

app.post('/api/ai/recommendations', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    res.status(429).json({ error: 'Límite temporal de recomendaciones alcanzado.' });
    return;
  }
  const parsed = recommendationsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos inválidos para recomendaciones', details: parsed.error.issues });
    return;
  }
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY no configurada en el servidor.' });
    return;
  }
  const startedAt = Date.now();
  try {
    const out = await generateStrategicRecommendationsWithGemini(
      ai,
      parsed.data.metrics as any,
      parsed.data.prospects as Prospect[],
      parsed.data.model
    );
    res.json({
      recommendations: out.recommendations,
      priorityCategory: out.priorityCategory,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      execution: {
        ...out.tokenUsage,
        durationMs: Date.now() - startedAt,
        isEstimatedCost: true,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error generando recomendaciones';
    const status = message.includes('Cuota diaria') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
    res.status(status).json({ error: message, quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()) });
  }
});

// Streaming conversational agent via SSE with function calling
app.post('/api/agent/chat', async (req: Request, res: Response) => {
  if (!checkRateLimit(req.ip || 'unknown', 25)) {
    res.status(429).json({ error: 'Límite temporal del agente alcanzado.' });
    return;
  }
  const parsed = agentChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Payload inválido para el agente', details: parsed.error.issues });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY no configurada en el servidor.' });
    return;
  }

  const geminiGate = quotaService.canCall('gemini_api');
  if (!geminiGate.allowed) {
    res.status(429).json({
      error: geminiGate.reason,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const startedAt = Date.now();
  const model = resolveSafeModel(parsed.data.context.model);
  let totalPromptTokens = 0;
  let totalOutputTokens = 0;
  const collectedSources: { title: string; uri: string }[] = [];
  const toolRecords: AgentToolCallRecord[] = [];

  try {
    const { messages, context } = parsed.data;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const modeInstruction = `\nModo de operación actual: ${context.operationMode}.
- Si estás en modo "manual", no propongas modificaciones automáticas; solo informa y sugiere.
- Si estás en modo "asistido" o necesitas crear/editar un prospecto o preparar WhatsApp, usa las herramientas createProspect, updateProspect o prepareWhatsAppMessage para pedir confirmación explícita al usuario.
- REGLA ESTRICTA DE OPTIMIZACIÓN DE CUOTA: NO llames a searchBusinesses para analizar prospectos existentes o generar reportes de CRM; usá generateSalesReport, analyzeBusiness o scoreProspect (que NO consumen cuota de Google Maps). Solo llamá a searchBusinesses si el usuario pide buscar negocios nuevos y pedí hasta 20 resultados en una sola solicitud.`;

    const tools = [
      { googleSearch: {} },
      { functionDeclarations: AGENT_FUNCTION_DECLARATIONS },
    ];
    const toolConfig = { includeServerSideToolInvocations: true };

    // Step 1: Check for tool calls (non-streamed turn 1 for clean function calling + hybrid tools)
    const firstResponse = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: ASTROFORM_SYSTEM_PROMPT + modeInstruction,
        tools,
        toolConfig,
      },
    });
    quotaService.recordCall('gemini_api');

    totalPromptTokens += firstResponse.usageMetadata?.promptTokenCount ?? 0;
    totalOutputTokens += firstResponse.usageMetadata?.candidatesTokenCount ?? 0;

    // Collect grounding chunks if Search was triggered server-side
    const grounding1 = firstResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    for (const ch of grounding1) {
      const w = (ch as { web?: { uri?: string; title?: string } }).web;
      if (w?.uri) collectedSources.push({ title: w.title || w.uri, uri: w.uri });
    }

    const functionCalls = firstResponse.functionCalls;
    const previousContent = firstResponse.candidates?.[0]?.content;

    if (functionCalls && functionCalls.length > 0 && previousContent) {
      const functionResponseParts: Array<{
        functionResponse: { id?: string; name: string; response: { result: unknown } };
      }> = [];

      for (const call of functionCalls) {
        const callName = call.name || 'unknown';
        const callArgs = (call.args as Record<string, unknown>) || {};
        sendEvent('tool_start', { name: callName, args: callArgs });

        const execOut = await executeAgentToolCall(ai, callName, callArgs, {
          prospects: context.prospects,
          knowledgeDocs: context.knowledgeDocs,
          metrics: context.metrics,
          operationMode: context.operationMode,
          scoringWeights: context.scoringWeights ?? DEFAULT_SCORING_WEIGHTS,
          model,
        });

        totalPromptTokens += execOut.promptTokensDelta ?? 0;
        totalOutputTokens += execOut.outputTokensDelta ?? 0;
        if (execOut.sources) {
          collectedSources.push(...execOut.sources);
        }

        const record: AgentToolCallRecord = {
          id: call.id || `${callName}_${Date.now()}`,
          name: callName,
          args: callArgs,
          requiresConfirmation: execOut.requiresConfirmation,
          resultSummary: execOut.requiresConfirmation
            ? 'Esperando confirmación del usuario'
            : 'Ejecutado correctamente',
        };
        toolRecords.push(record);
        sendEvent('tool_result', record);

        functionResponseParts.push({
          functionResponse: {
            id: call.id,
            name: callName,
            response: { result: execOut.result },
          },
        });
      }

      // Stream final answer using function responses
      const streamResp = await ai.models.generateContentStream({
        model,
        contents: [
          ...contents,
          previousContent,
          { role: 'user', parts: functionResponseParts },
        ],
        config: {
          systemInstruction: ASTROFORM_SYSTEM_PROMPT + modeInstruction,
          tools,
          toolConfig,
        },
      });

      for await (const chunk of streamResp) {
        if (chunk.text) {
          sendEvent('chunk', { text: chunk.text });
        }
        if (chunk.usageMetadata) {
          totalPromptTokens += chunk.usageMetadata.promptTokenCount ?? 0;
          totalOutputTokens += chunk.usageMetadata.candidatesTokenCount ?? 0;
        }
      }
    } else {
      // Stream or emit directly if no function calls were triggered
      const text = firstResponse.text ?? '';
      const chunkSize = 40;
      for (let i = 0; i < text.length; i += chunkSize) {
        sendEvent('chunk', { text: text.slice(i, i + chunkSize) });
      }
    }

    const uniqueSources = Array.from(
      new Map(collectedSources.map((s) => [s.uri, s])).values()
    );

    sendEvent('done', {
      sources: uniqueSources,
      toolCalls: toolRecords,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      execution: {
        model,
        promptTokens: totalPromptTokens,
        outputTokens: totalOutputTokens,
        estimatedCostUsd: estimateTokenCostUsd(model, totalPromptTokens, totalOutputTokens),
        isEstimatedCost: true,
        durationMs: Date.now() - startedAt,
      },
    });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error ejecutando el agente Gemini';
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      quotaService.markResourceExhausted('gemini_api', message);
    }
    sendEvent('error', {
      error: message,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    });
    res.end();
  }
});

// P2 Ready Adapter: WhatsApp Business Cloud API Webhook (Verification + Incoming Event)
app.get('/api/integrations/whatsapp/webhook', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

  if (!expectedToken) {
    res.status(503).json({
      configured: false,
      error: 'WHATSAPP_VERIFY_TOKEN no está configurado en el servidor.',
    });
    return;
  }
  if (mode === 'subscribe' && token === expectedToken) {
    res.status(200).send(challenge);
    return;
  }
  res.sendStatus(403);
});

app.post('/api/integrations/whatsapp/webhook', (req: Request, res: Response) => {
  if (!process.env.WHATSAPP_CLOUD_ACCESS_TOKEN) {
    res.status(503).json({
      configured: false,
      error: 'WhatsApp Business Cloud API aún no está configurada.',
    });
    return;
  }
  // Future official webhook payload receiver
  res.status(200).json({ received: true, entries: Array.isArray(req.body?.entry) ? req.body.entry.length : 0 });
});

app.post('/api/integrations/whatsapp/send', async (req: Request, res: Response) => {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) {
    res.status(503).json({
      configured: false,
      error:
        'WhatsApp Business Cloud API pendiente de configuración. Utiliza el modo supervisado con wa.me y confirmación manual.',
    });
    return;
  }

  const schema = z.object({
    to: z.string().min(6).max(30),
    body: z.string().min(1).max(2000),
    authorized: z.literal(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Solicitud inválida o sin autorización de contacto explícita.' });
    return;
  }

  try {
    const cleanPhone = parsed.data.to.replace(/[^\d]/g, '');
    const graphRes = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'text',
        text: { body: parsed.data.body },
      }),
    });
    const payload = await graphRes.json();
    if (!graphRes.ok) {
      res.status(graphRes.status).json({ error: 'Error desde Meta Cloud API', details: payload });
      return;
    }
    res.json({ sent: true, provider: 'whatsapp_cloud', payload });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error de red' });
  }
});

// P2 Ready Adapter: n8n Webhook Trigger
app.post('/api/integrations/n8n/trigger', async (req: Request, res: Response) => {
  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) {
    res.status(503).json({
      configured: false,
      error: 'n8n pendiente de configuración. Define N8N_WEBHOOK_URL en las variables de entorno del servidor.',
    });
    return;
  }
  if (!isSafePublicHttpUrl(webhookUrl)) {
    res.status(400).json({ error: 'N8N_WEBHOOK_URL no es una URL pública HTTPS/HTTP válida.' });
    return;
  }

  const n8nSchema = z.object({
    event: z.string().min(1).max(100).default('manual_sync'),
    payload: z.record(z.string(), z.any()).default({}),
  });
  const parsedBody = n8nSchema.safeParse(req.body ?? {});
  if (!parsedBody.success) {
    res.status(400).json({ error: 'Payload inválido para disparar flujo de n8n.' });
    return;
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.N8N_API_KEY) {
      headers['X-N8N-API-KEY'] = process.env.N8N_API_KEY;
    }
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        source: 'astroform-sales-agent',
        timestamp: new Date().toISOString(),
        event: parsedBody.data.event,
        payload: parsedBody.data.payload,
      }),
    });
    const text = await resp.text();
    res.status(resp.ok ? 200 : resp.status).json({
      ok: resp.ok,
      status: resp.status,
      responsePreview: text.slice(0, 500),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Error conectando con n8n' });
  }
});

async function startServer() {
  const port = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Astroform Sales Agent server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
