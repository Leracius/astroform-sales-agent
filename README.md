# Astroform Sales Agent — V1.0

Asistente de inteligencia comercial diseñado para ayudar a **Astroform** (`https://www.astroform.online/`) a investigar negocios reales, identificar oportunidades digitales verificables, calificar prospectos con un *lead score* explicable, gestionar el CRM y preparar propuestas consultivas supervisadas.

> **Trabajo en paralelo con Codex / agentes de IA:** Consultá [`AGENTS.md`](./AGENTS.md) para ver el mapa completo de archivos, invariantes de cuota y reglas de sincronización de Firestore antes de modificar código.

## Stack tecnológico

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts.
- **Backend:** Express (`server.ts`) en puerto `3000` con validación Zod y límites de tasa por IP.
- **IA:** `@google/genai` (por defecto `gemini-4-hydrogen`) con *Function Calling*, *Google Search Grounding*, *URL Context* y streaming SSE.
- **Mapas y lugares:** Adaptador para **Google Places API (New)** (`places:searchText` en lote de hasta 20 comercios y `Place Details` individual solo para prospectos calificados), con respaldo controlado mediante **Gemini Google Maps Grounding**.
- **Autenticación y persistencia:** Firebase Authentication (Google Sign-In) + Cloud Firestore con reglas de seguridad auditadas, y almacenamiento local de desarrollo/demostración cuando no se inicia sesión.

## Instalación y comandos

```bash
npm install                   # Instalar dependencias
npm run dev                   # Iniciar Express + Vite en http://localhost:3000
npm run lint                  # Verificar tipos TypeScript (tsc --noEmit)
npm run build                 # Compilar frontend de producción en dist/
npm start                     # Ejecutar servidor en producción
npx eslint firestore.rules    # Validar reglas de seguridad de Firestore
```

## Optimización para Google Maps Demo Key y monitoreo de cuota

El sistema está optimizado para operar con el límite de **100 llamadas diarias por API** de la Google Maps Demo Key:

- **Búsquedas por lote:** `places:searchText` solicita hasta **20 negocios** en una sola llamada.
- **Detalles bajo calificación:** Las consultas individuales de *Place Details* (`/api/prospecting/place-details`) se habilitan únicamente para prospectos calificados (estado `Calificado+` o `Lead Score >= 60`).
- **Prevención de consumo innecesario:** *Debounce* (`350 ms`), deduplicación de solicitudes simultáneas, cancelación vía `AbortController` y caché temporal de sesión (15 minutos en memoria).
- **Separación de responsabilidades:** El análisis comercial con Gemini (`googleSearch` + `urlContext`) está completamente separado de las consultas a Google Maps.
- **Contadores independientes y alertas:** Seguimiento diario separado para `places_text_search`, `places_details`, `gemini_maps_grounding` y `gemini_api`, con alertas al **70%**, **90%** y **100%**, límite preventivo configurable (por defecto **90 llamadas/día**), detención automática ante cuota agotada o `RESOURCE_EXHAUSTED` (sin reintentos ni datos inventados) y panel de monitoreo en el **Dashboard** y **Configuración**.

## Diagramas de flujo

### 1. Flujo comercial, optimización de cuota Demo Key y WhatsApp supervisado

```mermaid
flowchart TD
  U["Usuario en Prospección"] -->|"Submit + Debounce 350ms + AbortController"| S1{"¿Cuota preventiva 90 o 100% alcanzada?"}
  S1 -->|"Sí / RESOURCE_EXHAUSTED"| STOP1["Detener solicitud (HTTP 429) — Sin resultados inventados"]
  S1 -->|"No"| CACHE1{"¿En caché de sesión (15 min)?"}
  CACHE1 -->|"Sí (0 llamadas)"| RES["Mostrar comercios reales (hasta 20)"]
  CACHE1 -->|"No"| PLACES["POST /api/prospecting/search -> Places searchText (pageSize: 20)"]
  PLACES -->|"429 RESOURCE_EXHAUSTED"| STOP1
  PLACES -->|"200 OK"| RES

  RES -->|"Opcional: Analizar con Gemini"| GEM["POST /api/ai/analyze-business (Search + URL Context, sin Maps)"]
  GEM --> SCORE["Lead Score explicable (0-100) + Producto sugerido"]
  SCORE --> CRM["Guardar en CRM (Firestore / localStorage)"]
  RES -->|"Guardar directo"| CRM

  CRM --> QUAL{"¿Calificado+ o Lead Score >= 60 y tiene placeId?"}
  QUAL -->|"No"| MSG
  QUAL -->|"Sí"| DET_GATE{"¿Cuota Place Details disponible?"}
  DET_GATE -->|"Sí"| DET["POST /api/prospecting/place-details -> Enriquecer ficha"]
  DET_GATE -->|"No"| MSG
  DET --> MSG

  MSG["Conversaciones: Generar 3 variantes con Gemini"] --> AUTH{"¿Autorizado y NO 'No contactar'?"}
  AUTH -->|"No"| BLOCK["Bloqueado por cumplimiento"]
  AUTH -->|"Sí"| WA["Abrir wa.me precargado (estado: whatsapp_abierto)"]
  WA -->|"Confirmación manual del usuario"| SENT["Registrar envio_confirmado -> Estado: Contactado"]
```

### 2. Flujo del Agente AI conversacional (SSE + confirmación humana)

```mermaid
sequenceDiagram
  actor Usuario
  participant UI as AgentView (React)
  participant API as /api/agent/chat (Express SSE)
  participant Quota as quotaService
  participant Gemini as Gemini API (@google/genai)
  participant Maps as placesAdapter

  Usuario->>UI: Envía instrucción comercial
  UI->>API: POST /api/agent/chat (AbortController activo)
  API->>Quota: Verificar cuota gemini_api
  alt Cuota agotada / límite alcanzado
    Quota-->>API: Bloqueado
    API-->>UI: HTTP 429 + quotaSnapshot
  else Cuota disponible
    API->>Gemini: generateContent (Tools + System Prompt)
    Gemini-->>API: Llamada a herramienta (functionCalls)
    alt Herramienta de análisis / CRM (generateSalesReport, analyzeBusiness, scoreProspect)
      API->>Gemini: Ejecución sin consultar Google Maps
    else Búsqueda explícita de comercios nuevos (searchBusinesses)
      API->>Maps: Búsqueda en lote (máx. 20) sujeta a cuota
      Maps-->>API: Resultados verificados o aviso de cuota
    else Acción externa / mutación (createProspect, updateProspect, prepareWhatsAppMessage)
      API-->>UI: event: tool_result (requiresConfirmation = true)
    end
    API-->>UI: Stream SSE (chunk, done + quotaSnapshot)
    opt Si requiere confirmación
      Usuario->>UI: Click en "Confirmar acción"
      UI->>UI: Ejecuta cambio en CRM / abre wa.me manualmente
    end
  end
```

## Variables de entorno

Revisá `.env.example`. Las credenciales privadas se mantienen exclusivamente en el servidor:

- `GEMINI_API_KEY`: Requerida para el agente, análisis comercial, propuestas y Grounding.
- `VITE_GOOGLE_MAPS_API_KEY`: Habilita búsquedas estructuradas en Google Places API (New).
- Variables opcionales (P2): `N8N_BASE_URL`, `N8N_API_KEY`, `N8N_WEBHOOK_URL`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `NOTION_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## Integraciones disponibles y estado

- **P0 Activas:** Gemini API, Google Search Grounding, Google Places API (New) / Maps Grounding, Firebase Auth & Firestore, WhatsApp supervisado (`wa.me` con confirmación manual obligatoria).
- **P2 Preparadas (pendientes de credenciales):**
  - **n8n:** Endpoint `/api/integrations/n8n/trigger` con validación anti-SSRF.
  - **WhatsApp Business Cloud API:** Endpoints `/api/integrations/whatsapp/webhook` y `/api/integrations/whatsapp/send`.
  - **Notion / Supabase:** Registradas en el panel de estado de integraciones en Configuración.

## Trabajo en paralelo con Codex

Para colaborar en paralelo sin conflictos ni regresiones:
1. Lee [`AGENTS.md`](./AGENTS.md) al iniciar cada sesión de Codex (Codex lo carga automáticamente desde la raíz).
2. Separá cambios por carriles (`server/` + `server.ts`, `src/context/` + `firestore.rules`, o vistas individuales en `src/views/`).
3. Si agregás campos a entidades persistidas en Firestore, actualizá `src/types/domain.ts`, `src/services/storageService.ts`, `firebase-blueprint.json` y `firestore.rules` en el mismo PR/commit.
4. Ejecutá `npm run lint`, `npm run build` y `npx eslint firestore.rules` antes de finalizar.

## Limitaciones y buenas prácticas

- Las métricas del Dashboard reflejan exclusivamente registros reales del CRM (o datos etiquetados `[DEMO]` si el usuario activa el Modo demostración).
- El *Lead Score* (0–100) es una heurística orientativa editable desde Configuración, no una probabilidad estadística de cierre.
- No se realizan envíos automáticos ni scraping no autorizado; abrir `wa.me` no marca un mensaje como enviado hasta confirmación manual.
- El uso de Google Maps Platform está sujeto a los Términos de Servicio de Google Maps Platform y restricciones de caché/atribución.
