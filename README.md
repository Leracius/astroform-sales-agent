# Astroform Sales Agent — V1.0

Asistente de inteligencia comercial diseñado para ayudar a **Astroform** (`https://www.astroform.online/`) a investigar negocios reales, identificar oportunidades digitales verificables, calificar prospectos con un *lead score* explicable, gestionar el CRM y preparar propuestas consultivas supervisadas.

## Stack tecnológico

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts.
- **Backend:** Express (`server.ts`) en puerto `3000` con validación Zod y límites de tasa por IP.
- **IA:** `@google/genai` (por defecto `gemini-4-hydrogen`) con *Function Calling*, *Google Search Grounding*, *URL Context* y streaming SSE.
- **Mapas y lugares:** Adaptador para **Google Places API (New)** (`places:searchText`) con respaldo automático mediante **Gemini Google Maps Grounding**.
- **Autenticación y persistencia:** Firebase Authentication (Google Sign-In) + Cloud Firestore con reglas de seguridad auditadas, y almacenamiento local de desarrollo/demostración cuando no se inicia sesión.

## Instalación local

```bash
npm install
npm run dev
```

Para compilar y ejecutar en producción:

```bash
npm run build
npm start
```

## Variables de entorno

Revisá `.env.example`. Las credenciales privadas se mantienen exclusivamente en el servidor:

- `GEMINI_API_KEY`: Requerida para el agente, análisis comercial, propuestas y Grounding.
- `VITE_GOOGLE_MAPS_API_KEY`: Habilita búsquedas estructuradas en Google Places API (New).
- Variables opcionales (P2): `N8N_WEBHOOK_URL`, `N8N_API_KEY`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `NOTION_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## Integraciones disponibles y estado

- **P0 Activas:** Gemini API, Google Search Grounding, Google Places API (New) / Maps Grounding, Firebase Auth & Firestore, WhatsApp supervisado (`wa.me` con confirmación manual obligatoria).
- **P2 Preparadas (pendientes de credenciales):**
  - **n8n:** Endpoint `/api/integrations/n8n/trigger` con validación SSRF.
  - **WhatsApp Business Cloud API:** Endpoints `/api/integrations/whatsapp/webhook` y `/api/integrations/whatsapp/send`.
  - **Notion / Supabase:** Registradas en el panel de estado de integraciones en Configuración.

## Limitaciones y buenas prácticas

- Las métricas del Dashboard reflejan exclusivamente registros reales del CRM (o datos etiquetados `[DEMO]` si el usuario activa el Modo demostración).
- El *Lead Score* (0–100) es una heurística orientativa editable desde Configuración, no una probabilidad estadística de cierre.
- No se realizan envíos automáticos ni scraping no autorizado; abrir `wa.me` no marca un mensaje como enviado hasta confirmación manual.
- El uso de Google Maps Platform está sujeto a los Términos de Servicio de Google Maps Platform y restricciones de caché/atribución.
