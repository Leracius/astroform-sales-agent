import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Loader2,
  MessageSquarePlus,
  Send,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildWaMeUrl, computeLeadScoreClient } from '../services/scoring';
import { makeSafeId } from '../services/storageService';
import type { AgentToolCallRecord, ChatMessage, Conversation, ProspectStatus } from '../types/domain';

const QUICK_PROMPTS = [
  'Busca centros de estética en Rosario',
  'Identifica barberías con oportunidades de digitalización en Córdoba',
  'Muéstrame los prospectos con mayor potencial en el CRM',
  'Analiza las objeciones comerciales frecuentes y sugiere cómo responder',
  'Recomienda qué rubro debería priorizar mañana según nuestros datos',
  'Genera un informe comercial semanal con métricas reales',
];

export const AgentView: React.FC = () => {
  const {
    prospects,
    knowledgeDocs,
    metrics,
    settings,
    conversations,
    saveConversation,
    addProspect,
    updateProspect,
    addActivity,
    logExecution,
    setQuotaStatus,
    notify,
  } = useApp();

  const [activeConvId, setActiveConvId] = useState<string | null>(
    conversations[0]?.id || null
  );
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [liveTools, setLiveTools] = useState<AgentToolCallRecord[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const handleNewChat = () => {
    setActiveConvId(null);
    setStreamingText('');
    setLiveTools([]);
  };

  const handleConfirmToolAction = async (
    conv: Conversation,
    msgId: string,
    toolCall: AgentToolCallRecord
  ) => {
    try {
      if (toolCall.name === 'createProspect') {
        const args = toolCall.args;
        const breakdown = computeLeadScoreClient(
          {
            category: String(args.category || 'Comercio'),
            website: typeof args.website === 'string' ? args.website : undefined,
            phone: typeof args.phone === 'string' ? args.phone : undefined,
            recommendedProductId:
              typeof args.recommendedProductId === 'string'
                ? args.recommendedProductId
                : undefined,
          },
          settings.scoringWeights
        );
        await addProspect({
          businessName: String(args.businessName || 'Nuevo comercio'),
          category: String(args.category || 'Comercio'),
          city: String(args.city || 'Rosario'),
          country: String(args.country || settings.targetCountry || 'Argentina'),
          phone: typeof args.phone === 'string' ? args.phone : undefined,
          website: typeof args.website === 'string' ? args.website : undefined,
          recommendedProductId:
            typeof args.recommendedProductId === 'string'
              ? args.recommendedProductId
              : undefined,
          notes: typeof args.notes === 'string' ? args.notes : undefined,
          source: 'Propuesto por Gemini Agent',
          status: 'Por investigar',
          leadScore: breakdown.total,
          confidence: 'media',
          scoreBreakdown: breakdown,
          assignee: 'Axel',
          contactAuthorized: false,
          doNotContact: false,
        });
        notify('Prospecto creado en el CRM tras tu confirmación.', 'ok');
      } else if (toolCall.name === 'updateProspect') {
        const args = toolCall.args;
        const id = String(args.prospectId || '');
        await updateProspect(id, {
          status: args.status ? (String(args.status) as ProspectStatus) : undefined,
          notes: typeof args.notes === 'string' ? args.notes : undefined,
        });
        notify('Prospecto actualizado tras tu confirmación.', 'ok');
      } else if (toolCall.name === 'prepareWhatsAppMessage') {
        const args = toolCall.args;
        const phone = String(args.phone || '');
        const msg = String(args.message || '');
        const pid = args.prospectId ? String(args.prospectId) : '';
        if (pid) {
          await addActivity({
            prospectId: pid,
            type: 'borrador',
            channel: 'whatsapp',
            summary: 'Borrador WhatsApp preparado desde AI Agent.',
            content: msg,
          });
        }
        const url = phone ? buildWaMeUrl(phone, msg) : null;
        if (url) {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        notify('Borrador de WhatsApp confirmado y registrado (no enviado automáticamente).', 'ok');
      }

      const updatedMessages = conv.messages.map((m) =>
        m.id === msgId
          ? {
              ...m,
              toolCalls: (m.toolCalls || []).map((tc) =>
                tc.id === toolCall.id
                  ? { ...tc, confirmed: true, resultSummary: 'Confirmado y ejecutado por usuario' }
                  : tc
              ),
            }
          : m
      );
      await saveConversation({ ...conv, messages: updatedMessages, updatedAt: new Date().toISOString() }, false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error ejecutando acción confirmada', 'error');
    }
  };

  const handleRejectToolAction = async (
    conv: Conversation,
    msgId: string,
    toolCall: AgentToolCallRecord
  ) => {
    const updatedMessages = conv.messages.map((m) =>
      m.id === msgId
        ? {
            ...m,
            toolCalls: (m.toolCalls || []).map((tc) =>
              tc.id === toolCall.id
                ? { ...tc, rejected: true, resultSummary: 'Acción cancelada por el usuario' }
                : tc
            ),
          }
        : m
    );
    await saveConversation({ ...conv, messages: updatedMessages, updatedAt: new Date().toISOString() }, false);
  };

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || streaming) return;
    if (!textToSend) setInput('');

    const now = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: makeSafeId('msg'),
      role: 'user',
      content: text,
      createdAt: now,
    };

    const isNewConv = !activeConv;
    const workingConv: Conversation = activeConv
      ? {
          ...activeConv,
          messages: [...activeConv.messages, userMsg],
          lastMessagePreview: text.slice(0, 120),
          updatedAt: now,
        }
      : {
          id: makeSafeId('conv'),
          ownerId: 'local_user',
          title: text.slice(0, 60),
          lastMessagePreview: text.slice(0, 120),
          messages: [userMsg],
          createdAt: now,
          updatedAt: now,
        };

    setActiveConvId(workingConv.id);
    await saveConversation(workingConv, isNewConv);

    setStreaming(true);
    setStreamingText('');
    setLiveTools([]);

    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      const response = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: workingConv.messages
            .filter((m) => m.role === 'user' || m.role === 'assistant')
            .map((m) => ({ role: m.role, content: m.content })),
          context: {
            prospects: prospects.slice(0, 80),
            knowledgeDocs: knowledgeDocs.slice(0, 40),
            metrics,
            operationMode: settings.operationMode,
            scoringWeights: settings.scoringWeights,
            model: settings.model,
          },
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({}));
        if (errPayload.quotaSnapshot) setQuotaStatus(errPayload.quotaSnapshot);
        throw new Error(errPayload.error || 'Error conectando con el agente Gemini');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accText = '';
      let finalSources: { title: string; uri: string }[] = [];
      let finalTools: AgentToolCallRecord[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEv of events) {
          const lines = rawEv.split('\n');
          let evName = 'message';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event: ')) evName = line.slice(7).trim();
            if (line.startsWith('data: ')) dataStr = line.slice(6);
          }
          if (!dataStr) continue;
          const payload = JSON.parse(dataStr);

          if (evName === 'chunk' && payload.text) {
            accText += payload.text;
            setStreamingText(accText);
          } else if (evName === 'tool_start') {
            setLiveTools((prev) => [
              ...prev,
              { id: `${payload.name}_${Date.now()}`, name: payload.name, args: payload.args || {} },
            ]);
          } else if (evName === 'tool_result') {
            finalTools = [...finalTools.filter((t) => t.id !== payload.id), payload];
            setLiveTools(finalTools);
          } else if (evName === 'done') {
            finalSources = payload.sources || [];
            if (payload.toolCalls) finalTools = payload.toolCalls;
            if (payload.quotaSnapshot) setQuotaStatus(payload.quotaSnapshot);
            if (payload.execution) {
              logExecution({
                action: `Agente AI: ${text.slice(0, 50)}`,
                model: payload.execution.model,
                promptTokens: payload.execution.promptTokens,
                outputTokens: payload.execution.outputTokens,
                estimatedCostUsd: payload.execution.estimatedCostUsd,
                isEstimatedCost: true,
                status: 'ok',
                durationMs: payload.execution.durationMs,
              });
            }
          } else if (evName === 'error') {
            if (payload.quotaSnapshot) setQuotaStatus(payload.quotaSnapshot);
            throw new Error(payload.error || 'Error en streaming del agente');
          }
        }
      }

      const assistantMsg: ChatMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        content: accText || 'No se generó respuesta de texto.',
        sources: finalSources,
        toolCalls: finalTools,
        createdAt: new Date().toISOString(),
      };

      const completedConv: Conversation = {
        ...workingConv,
        messages: [...workingConv.messages, assistantMsg],
        lastMessagePreview: assistantMsg.content.slice(0, 120),
        updatedAt: new Date().toISOString(),
      };
      await saveConversation(completedConv, false);
      setStreamingText('');
      setLiveTools([]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        notify('Respuesta del agente cancelada.', 'info');
      } else {
        notify(err instanceof Error ? err.message : 'Error en AI Agent', 'error');
      }
    } finally {
      if (streamAbortRef.current === controller) {
        setStreaming(false);
      }
    }
  };

  const handleCancelStreaming = () => {
    streamAbortRef.current?.abort();
    setStreaming(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-[calc(100vh-140px)] min-h-[540px]">
      {/* Conversation History Sidebar */}
      <div className="lg:col-span-1 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] flex flex-col overflow-hidden">
        <div className="p-3 border-b border-[#E3EBE8] dark:border-[#1F2B28] flex items-center justify-between">
          <span className="text-xs font-semibold">Conversaciones</span>
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[#B5F5D8] text-[#101514]"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Nueva</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-[#52605D] dark:text-[#93A39F] p-2">
              Tus conversaciones con el agente comercial quedarán guardadas aquí.
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConvId(c.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                  c.id === activeConvId
                    ? 'bg-[#E5FAF2] dark:bg-[#132821] font-medium text-[#101514] dark:text-[#B5F5D8]'
                    : 'text-[#52605D] dark:text-[#93A39F] hover:bg-white dark:hover:bg-[#18211F]'
                }`}
              >
                <div className="truncate">{c.title}</div>
                <div className="text-[11px] opacity-75 truncate mt-0.5">
                  {new Date(c.updatedAt).toLocaleDateString('es-AR')}
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Viewport */}
      <div className="lg:col-span-3 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E3EBE8] dark:border-[#1F2B28] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold">
              Asistente comercial Astroform ({settings.model})
            </h2>
            <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
              Modo operativo: <strong>{settings.operationMode}</strong> · Herramientas conectadas con
              confirmación previa para cambios externos.
            </p>
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {(!activeConv || activeConv.messages.length === 0) && !streaming && (
            <div className="space-y-4 py-4">
              <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
                Podés pedirle al agente que investigue negocios, consulte el catálogo de Astroform,
                califique prospectos o prepare borradores comerciales. Ejemplos rápidos:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => sendMessage(qp)}
                    className="text-left p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] text-xs hover:bg-[#E5FAF2] dark:hover:bg-[#132821] transition-colors"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeConv?.messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#E5FAF2] dark:bg-[#132821] text-[#101514] dark:text-[#F1F6F4]'
                    : 'border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]'
                }`}
              >
                {m.content}
              </div>

              {/* Tool Calls & Confirmations */}
              {m.toolCalls && m.toolCalls.length > 0 && (
                <div className="mt-2 max-w-[85%] space-y-2 w-full">
                  {m.toolCalls.map((tc) => (
                    <div
                      key={tc.id}
                      className="p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-medium">
                          <Wrench className="w-3.5 h-3.5" />
                          {tc.name}
                        </span>
                        <span className="text-[#52605D] dark:text-[#93A39F]">
                          {tc.resultSummary}
                        </span>
                      </div>

                      {tc.requiresConfirmation && !tc.confirmed && !tc.rejected && activeConv && (
                        <div className="pt-2 border-t border-[#E3EBE8] dark:border-[#1F2B28] space-y-2">
                          <div className="text-[#52605D] dark:text-[#93A39F] font-mono text-[11px] break-all">
                            {JSON.stringify(tc.args)}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmToolAction(activeConv, m.id, tc)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#B5F5D8] text-[#101514] font-medium"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirmar acción</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectToolAction(activeConv, m.id, tc)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#E3EBE8] dark:border-[#1F2B28]"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancelar</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Grounding Sources */}
              {m.sources && m.sources.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-[#52605D] dark:text-[#93A39F]">
                  <span>Fuentes:</span>
                  {m.sources.map((s, idx) => (
                    <a
                      key={idx}
                      href={s.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline hover:text-[#101514] dark:hover:text-[#B5F5D8]"
                    >
                      <span>{s.title}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Live streaming preview */}
          {streaming && (
            <div className="space-y-2">
              {liveTools.map((lt) => (
                <div
                  key={lt.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] text-xs font-mono text-[#52605D]"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Herramienta: {lt.name}</span>
                </div>
              ))}
              {streamingText && (
                <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]">
                  {streamingText}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-3 border-t border-[#E3EBE8] dark:border-[#1F2B28] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribí una instrucción comercial para el agente..."
            disabled={streaming}
            className="flex-1 px-3.5 py-2.5 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleCancelStreaming}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
            >
              <X className="w-4 h-4" />
              <span>Cancelar</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
