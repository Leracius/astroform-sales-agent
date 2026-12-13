# AGENTS.md — Guía técnica para Codex y agentes en paralelo

Este archivo define la arquitectura, invariantes críticos, reglas de seguridad, optimización de cuotas y flujos de verificación de **Astroform Sales Agent** para que desarrolladores humanos y agentes de código (como OpenAI Codex) puedan trabajar en paralelo sin romper funcionalidades existentes.

---

## 1. Contexto del proyecto

- **Producto:** **Astroform Sales Agent** (`https://www.astroform.online/`).
- **Objetivo:** Asistente comercial inteligente para investigar comercios reales, analizar oportunidades digitales con Gemini, calificar prospectos con un *Lead Score* explicable, gestionar un CRM multi-vista y preparar propuestas consultivas supervisadas (sin spam ni envíos automáticos no confirmados).
- **Idioma y tono:** Toda la interfaz de usuario, mensajes de error y copy comercial deben estar en **español argentino** (`es-AR`), claro, directo y profesional.
- **Responsables de CRM soportados:** `'Axel' | 'Cintia' | 'Sin asignar'`.

---

## 2. Stack y comandos esenciales

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (`@import "tailwindcss";` en `src/index.css`), Lucide React, Recharts.
- **Backend / Dev Server:** Express (`server.ts`) en el puerto **`3000`** con `vite.middlewares` en desarrollo y archivos estáticos (`dist/`) en producción.
- **IA:** `@google/genai` (modelo por defecto `gemini-4-hydrogen`, alias soportados en `server/services/geminiService.ts`).
- **Mapas:** Google Places API (New) (`places:searchText` y `places/{placeId}`) con respaldo explícito de Gemini Google Maps Grounding (desactivado silenciosamente si hay `RESOURCE_EXHAUSTED`).
- **Persistencia:** Firebase Auth (Google Sign-In) + Cloud Firestore cuando el usuario inicia sesión; `localStorage` como respaldo local/offline y modo demostración etiquetado (`isDemo`).

### Comandos de verificación (ejecutar siempre tras cambios)

```bash
npm run lint                  # Verificación de tipos TypeScript (tsc --noEmit)
npm run build                 # Compilación de producción con Vite (dist/)
npx eslint firestore.rules    # Auditoría obligatoria si se edita firestore.rules
npm run dev                   # Servidor Express + Vite en http://localhost:3000
npm start                     # Servidor en modo producción (NODE_ENV=production tsx server.ts)
```

> **Regla para entorno con servidor gestionado:** No dejes procesos `npm run dev` colgados en segundo plano desde herramientas CLI si el entorno ya administra el dev server en el puerto 3000.

---

## 3. Mapa de archivos del repositorio

### Backend (`server.ts` y `server/services/`)
- `server.ts`: Servidor Express único (puerto `3000`), rate limiting por IP, validación con Zod, endpoints `/api/*` y montaje de Vite.
- `server/services/placesAdapter.ts`: Adaptador de Google Places API (New) (`searchText` en lote de hasta 20 resultados y `Place Details` solo para prospectos calificados), caché temporal de sesión (15 min), deduplicación *in-flight* y fallback controlado.
- `server/services/quotaService.ts`: Contadores diarios independientes por API (`places_text_search`, `places_details`, `gemini_maps_grounding`, `gemini_api`), persistencia diaria en `os.tmpdir()/astroform-api-quota-v1.json`, umbrales 70%/90%/100%, límite preventivo configurable (default `90`) y manejo de `RESOURCE_EXHAUSTED`.
- `server/services/geminiService.ts`: Cliente `@google/genai`, *Function Calling* del agente comercial, análisis de negocio con `googleSearch` + `urlContext` (sin `googleMaps`), generador de 3 variantes de mensajes y recomendaciones estratégicas.
- `server/services/integrationsAdapter.ts`: Reporte honesto del estado real de integraciones P0/P2 según variables de entorno configuradas.

### Frontend (`src/`)
- `src/types/domain.ts`: Tipos TypeScript centrales (`Prospect`, `Business`, `Activity`, `KnowledgeDocument`, `Campaign`, `Conversation`, `AgentSettings`, `QuotaStatusSnapshot`, `PlaceDetailsResult`, etc.).
- `src/context/AppContext.tsx`: Estado global, autenticación Firebase / modo local, CRUD sincronizado con Firestore, `quotaStatus`, `refreshQuotaStatus` y `updateQuotaConfig`.
- `src/services/storageService.ts`: Adaptadores `firestoreStore` y `localStore` (atención a los campos serializados hacia Firestore).
- `src/services/scoring.ts`: Cálculo heurístico explicable del *Lead Score* (0–100), detección de duplicados, exportación CSV y constructor seguro de `wa.me`.
- `src/data/astroformKnowledge.ts`: Catálogo base de productos de Astroform, documentos iniciales de conocimiento y configuración por defecto (`searchLimit: 20`).
- `src/lib/firebase.ts`: Inicialización de Firebase con `firebase-applet-config.json`.
- `src/components/`: `LayoutShell.tsx`, `AstroformLogo.tsx`, `OnboardingPanel.tsx`, `ErrorBoundary.tsx`.
- `src/views/`:
  - `DashboardView.tsx`: KPIs reales, embudo, gráficos Recharts, recomendaciones Gemini y **monitor de cuota diaria y consumo por API**.
  - `ProspectingView.tsx`: Búsqueda en lote (hasta 20 negocios), debounce 350 ms, `AbortController` + botón Cancelar, caché hit indicator, análisis Gemini separado de Maps y *Place Details* restringido a calificados.
  - `CrmView.tsx`: Tabla + Kanban, ficha lateral, análisis Gemini (sin Maps), *Place Details* para calificados (`Calificado+` o `Lead Score >= 60`), notas e historial.
  - `AgentView.tsx`: Chat SSE con herramientas de Gemini, confirmación manual previa para mutaciones/WhatsApp y cancelación de streaming.
  - `ConversationsView.tsx`: Generación de 3 variantes de outreach y flujo supervisado de WhatsApp (`wa.me` + confirmación manual).
  - `KnowledgeView.tsx`, `CampaignsView.tsx`, `AnalyticsView.tsx`, `SettingsView.tsx`.

### Configuración, Reglas y Seguridad
- `firebase-blueprint.json`: Esquema canónico de entidades y colecciones Firestore.
- `firestore.rules`: Reglas estrictas de Firestore (`isVerifiedUser`, `hasOnly`, `affectedKeys().hasOnly`, protección `doNotContact`).
- `firebase-applet-config.json`: Configuración pública del proyecto Firebase (no modificar manualmente).
- `eslint.config.js`: Incluye `@firebase/eslint-plugin-security-rules`.
- `vite.config.ts`: Incluye el plugin `copy-unbundled-src-assets` (no eliminar).

---

## 4. Endpoints del servidor (`server.ts`)

| Método | Ruta | Propósito | Notas clave |
|---|---|---|---|
| `GET` | `/api/health` | Healthcheck del servidor | Devuelve `{ ok: true, timestamp }` |
| `GET` | `/api/integrations/status` | Estado real de conectores P0/P2 | No simula conexiones exitosas |
| `GET` | `/api/quota/status` | Snapshot de cuotas diarias y caché | Lee `quotaService` + stats de `placesAdapter` |
| `POST` | `/api/quota/config` | Configura `preventiveLimitMaps` (10–100) y `enforcePreventiveLimit` | Default preventivo: `90` |
| `POST` | `/api/prospecting/search` | Búsqueda en lote (`maxResults` hasta 20) | Retorna `429` si cuota bloqueada o `RESOURCE_EXHAUSTED` |
| `POST` | `/api/prospecting/place-details` | Detalles individuales por `placeId` | Retorna `403` si no está calificado; `429` si sin cuota |
| `POST` | `/api/ai/analyze-business` | Análisis comercial con Gemini (`googleSearch` + `urlContext`) | Nunca consulta Google Maps |
| `POST` | `/api/ai/generate-proposal` | Genera 3 variantes (`breve`, `cercana`, `profesional`) | Bloquea con `403` si `doNotContact === true` |
| `POST` | `/api/ai/recommendations` | Recomendaciones estratégicas del Dashboard | Usa métricas y prospectos del CRM |
| `POST` | `/api/agent/chat` | Agente conversacional SSE con *Function Calling* | Mutaciones externas requieren confirmación en UI |
| `GET/POST` | `/api/integrations/whatsapp/webhook` | Webhook Meta Cloud API (P2) | Devuelve `503` si faltan secretos |
| `POST` | `/api/integrations/whatsapp/send` | Envío vía WhatsApp Cloud API (P2) | Requiere `authorized: true` y tokens en servidor |
| `POST` | `/api/integrations/n8n/trigger` | Disparo de webhook n8n (P2) | Protegido con `isSafePublicHttpUrl` (anti-SSRF) |

---

## 5. Invariantes críticos (NO ROMPER)

### A. Optimización para Google Maps Demo Key (100 llamadas/día por API)
1. **Búsquedas en lote:** Priorizar `pageSize` de hasta `20` negocios por solicitud en `places:searchText`.
2. **Place Details solo en calificados:** Nunca habilites llamadas a `/api/prospecting/place-details` ni a `places/{placeId}` para prospectos sin calificar. Debe cumplirse `status` en `['Calificado', 'Interesado', 'Reunión coordinada', 'Presupuesto enviado', 'Negociación', 'Ganado']` o `leadScore >= 60`.
3. **Sin llamadas automáticas en render/mount:** Nunca dispares búsquedas de Places/Maps ni análisis masivos dentro de `useEffect` al montar vistas o en cada cambio de input sin acción explícita o debounce (`>= 350 ms`) + `AbortController` + deduplicación *in-flight*.
4. **Caché compatible con ToS de Google Maps:** El caché en `placesAdapter.ts` es estrictamente temporal en memoria de sesión (TTL 15 min, máximo 40 entradas). **Está prohibido** persistir catálogos masivos o respuestas crudas de Google Places en Firestore para armar un directorio propio. Guardar `placeId` en el prospecto del CRM sí está permitido.
5. **Header obligatorio:** Mantener `X-Goog-Maps-Solution-ID: gmp_mcp_codeassist_v1_aistudio` en las peticiones a Google Places API.
6. **Manejo estricto de `RESOURCE_EXHAUSTED` (429) y cuota agotada:**
   - Prohibido hacer reintentos automáticos ante `429`, `403` o `400`.
   - Prohibido inventar comercios ficticios o hacer fallback silencioso a otro endpoint cuando Places devuelve `RESOURCE_EXHAUSTED`.
   - Detener solicitudes cuando se alcance el límite preventivo (`90`) o el `100%` de la cuota diaria.
7. **Separación Gemini vs. Google Maps:** `analyzeBusinessWithGemini`, `generateSalesMessagesWithGemini` y `generateStrategicRecommendationsWithGemini` **nunca** deben activar `{ googleMaps: {} }`. En el agente conversacional, `searchBusinesses` solo se invoca ante búsqueda explícita de comercios nuevos.

### B. Reglas de Firestore y sincronización de esquema
`firestore.rules` valida estrictamente las claves permitidas con `keys().hasOnly(...)` y `diff(existing()).affectedKeys().hasOnly(...)`.
- Si agregás o renombrás cualquier campo en `Prospect`, `Activity`, `KnowledgeDocument`, `Campaign`, `Conversation` o `AgentSettings`, **tenés que actualizar los 4 lugares en el mismo cambio**:
  1. `src/types/domain.ts`
  2. `src/services/storageService.ts`
  3. `firebase-blueprint.json`
  4. `firestore.rules` (y validar con `npx eslint firestore.rules`)
- **Regla `doNotContact`:** Cuando un prospecto pasa a `'No contactar'` (`doNotContact: true`), no debe permitirse revertirlo por un usuario no admin ni generar mensajes de outreach.
- **No enviar campos extra a Firestore:** Por ejemplo, datos efímeros de Place Details como `regularOpeningHours` o `editorialSummary` se muestran en sesión o se anexan a `notes` (campo permitido), evitando propiedades raíz no declaradas en `firestore.rules`.

### C. Privacidad, claves y supervisión humana
- **Secretos solo en servidor:** `GEMINI_API_KEY`, `N8N_API_KEY`, `WHATSAPP_CLOUD_ACCESS_TOKEN`, `WHATSAPP_VERIFY_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` y `NOTION_API_KEY` solo se leen en `process.env` dentro de `server.ts` / `server/services/`. Nunca crear inputs en la UI para pegar API keys privadas.
- **WhatsApp supervisado:** Abrir `https://wa.me/...` solo registra `'whatsapp_abierto'`. Únicamente la confirmación explícita del usuario registra `'envio_confirmado'` y cambia el estado a `'Contactado'`.
- **Datos reales vs. demo:** Las métricas del Dashboard y Analítica calculan únicamente registros existentes. Los datos de prueba deben llevar `isDemo: true` y no sincronizarse como registros reales en Firestore.

---

## 6. Identidad visual de Astroform

- **Logotipo:** tipografía `astroform.` + asterisco negro de 8 puntas dentro de cuadrado verde menta redondeado (`src/components/AstroformLogo.tsx`).
- **Paleta:**
  - Fondo principal claro: `#FFFFFF` / `#F8FBFA` · Oscuro: `#0B0F0E` / `#121817`
  - Acento primario: `#B5F5D8` (verde menta) · Secundario: `#E5FAF2`
  - Texto principal: `#101514` (claro) / `#F1F6F4` (oscuro)
  - Bordes sutiles: `#E3EBE8` (claro) / `#1F2B28` (oscuro)
- **Estilo:** Minimalista tipo Linear/Notion, tipografía geométrica sans serif + `font-mono tabular-nums` para métricas/cuotas/scores, soporte completo de modo claro y oscuro, y diseño responsive. Evitar degradados cargados, exceso de badges/pills o indicadores decorativos de "estado del sistema".

---

## 7. Protocolo recomendado para trabajar en paralelo con Codex

1. **Dividir por límites de módulo claros** para evitar conflictos de merge:
   - *Carril Backend:* `server.ts`, `server/services/*.ts`.
   - *Carril Estado & Persistencia:* `src/types/domain.ts`, `src/context/AppContext.tsx`, `src/services/*.ts`, `firestore.rules`, `firebase-blueprint.json`.
   - *Carril Vistas UI:* cada vista en `src/views/*.tsx` es independiente y consume `useApp()`.
2. **Antes de iniciar una tarea paralela**, leer `src/types/domain.ts` y `AGENTS.md` para respetar contratos de API (`quotaSnapshot`, `AbortController`, esquemas Zod).
3. **Checklist de cierre obligatorio antes de dar por terminada una tarea:**
   - `npm run lint` sin errores.
   - `npm run build` exitoso.
   - Si se modificó `firestore.rules`: `npx eslint firestore.rules` con código de salida `0`.
   - Confirmar que no quedaron claves secretas en archivos del cliente (`src/`).
