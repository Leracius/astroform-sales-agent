import type { Integration } from '../../src/types/domain';

function hasEnv(name: string): boolean {
  const v = process.env[name];
  return Boolean(v && v.trim().length > 0 && !v.startsWith('MY_'));
}

export function getIntegrationsStatus(): Integration[] {
  const geminiReady = hasEnv('GEMINI_API_KEY');
  const placesReady = hasEnv('VITE_GOOGLE_MAPS_API_KEY') || hasEnv('GOOGLE_MAPS_API_KEY');
  const n8nReady = hasEnv('N8N_WEBHOOK_URL') || (hasEnv('N8N_BASE_URL') && hasEnv('N8N_API_KEY'));
  const whatsappCloudReady =
    hasEnv('WHATSAPP_CLOUD_ACCESS_TOKEN') && hasEnv('WHATSAPP_PHONE_NUMBER_ID');
  const notionReady = hasEnv('NOTION_API_KEY');
  const supabaseReady = hasEnv('SUPABASE_URL') && hasEnv('SUPABASE_SERVICE_ROLE_KEY');

  return [
    {
      id: 'gemini',
      name: 'Gemini API',
      category: 'ia',
      status: geminiReady ? 'configurado' : 'pendiente',
      description: 'Motor de análisis comercial, scoring, propuestas y agente con herramientas.',
      requiredEnvVars: ['GEMINI_API_KEY'],
      setupSteps: [
        'Verificar GEMINI_API_KEY en Settings > Secrets del entorno.',
        'Seleccionar modelo eficiente (gemini-4-hydrogen por defecto).',
      ],
      priorityTier: 'P0',
    },
    {
      id: 'google_places',
      name: 'Google Places API (New)',
      category: 'datos',
      status: placesReady ? 'configurado' : geminiReady ? 'parcial' : 'pendiente',
      description:
        'Búsqueda estructurada de comercios con dirección, teléfono, sitio web y reseñas verificadas.',
      requiredEnvVars: ['VITE_GOOGLE_MAPS_API_KEY'],
      setupSteps: [
        'Habilitar Places API (New) en Google Cloud / AI Studio.',
        'Restringir la clave a los referrers y APIs necesarias en producción.',
      ],
      priorityTier: 'P0',
    },
    {
      id: 'google_search',
      name: 'Google Search Grounding',
      category: 'datos',
      status: geminiReady ? 'configurado' : 'pendiente',
      description: 'Verificación de presencia web pública y fuentes externas mediante Gemini.',
      requiredEnvVars: ['GEMINI_API_KEY'],
      setupSteps: ['Se habilita automáticamente al contar con GEMINI_API_KEY.'],
      priorityTier: 'P0',
    },
    {
      id: 'firebase',
      name: 'Firebase Auth & Firestore',
      category: 'persistencia',
      status: 'configurado',
      description: 'Autenticación de operadores y persistencia multi-sesión con reglas de seguridad.',
      requiredEnvVars: ['firebase-applet-config.json'],
      setupSteps: [
        'Iniciar sesión con Google en la barra superior para sincronizar con Firestore.',
        'Alternativamente, usar el almacenamiento local de demostración.',
      ],
      priorityTier: 'P0',
    },
    {
      id: 'whatsapp_supervised',
      name: 'WhatsApp Supervisado (wa.me)',
      category: 'mensajeria',
      status: 'configurado',
      description:
        'Preparación de mensajes, enlace wa.me precargado y confirmación manual obligatoria de envío.',
      requiredEnvVars: [],
      setupSteps: ['Disponible sin credenciales externas. Requiere autorización del contacto.'],
      priorityTier: 'P0',
    },
    {
      id: 'whatsapp_cloud',
      name: 'WhatsApp Business Cloud API',
      category: 'mensajeria',
      status: whatsappCloudReady ? 'configurado' : 'pendiente',
      description: 'Envío oficial verificado y recepción de estados mediante webhooks de Meta.',
      requiredEnvVars: [
        'WHATSAPP_CLOUD_ACCESS_TOKEN',
        'WHATSAPP_PHONE_NUMBER_ID',
        'WHATSAPP_VERIFY_TOKEN',
      ],
      setupSteps: [
        'Crear app en Meta for Developers y configurar WhatsApp Cloud API.',
        'Cargar WHATSAPP_CLOUD_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_VERIFY_TOKEN en Secrets.',
        'Apuntar el webhook de Meta a /api/integrations/whatsapp/webhook.',
      ],
      priorityTier: 'P2',
    },
    {
      id: 'n8n',
      name: 'n8n (Webhooks & API REST)',
      category: 'automatizacion',
      status: n8nReady ? 'configurado' : 'pendiente',
      description: 'Disparo de flujos externos autorizados y recepción de eventos en Express.',
      requiredEnvVars: ['N8N_WEBHOOK_URL', 'N8N_BASE_URL', 'N8N_API_KEY'],
      setupSteps: [
        'Configurar N8N_WEBHOOK_URL (HTTPS público) o N8N_BASE_URL + N8N_API_KEY en Secrets.',
        'El endpoint /api/integrations/n8n/trigger envía payloads autorizados bajo demanda.',
      ],
      priorityTier: 'P2',
    },
    {
      id: 'notion',
      name: 'Notion API',
      category: 'persistencia',
      status: notionReady ? 'configurado' : 'pendiente',
      description: 'Sincronización futura de base de conocimiento y fichas comerciales.',
      requiredEnvVars: ['NOTION_API_KEY'],
      setupSteps: ['Crear integración interna en Notion y cargar NOTION_API_KEY en Secrets.'],
      priorityTier: 'P2',
    },
    {
      id: 'supabase',
      name: 'Supabase (PostgreSQL + pgvector)',
      category: 'persistencia',
      status: supabaseReady ? 'configurado' : 'pendiente',
      description: 'Alternativa relacional / vectorial futura para grandes volúmenes de documentos.',
      requiredEnvVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
      setupSteps: [
        'Cargar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en Secrets del servidor.',
      ],
      priorityTier: 'P2',
    },
  ];
}
