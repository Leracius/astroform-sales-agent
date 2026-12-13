export type ProspectStatus =
  | 'Nuevo'
  | 'Por investigar'
  | 'Calificado'
  | 'Pendiente de autorización de contacto'
  | 'Contactado'
  | 'Respondió'
  | 'Interesado'
  | 'Reunión coordinada'
  | 'Presupuesto enviado'
  | 'Negociación'
  | 'Ganado'
  | 'Perdido'
  | 'No contactar';

export const PROSPECT_STATUSES: ProspectStatus[] = [
  'Nuevo',
  'Por investigar',
  'Calificado',
  'Pendiente de autorización de contacto',
  'Contactado',
  'Respondió',
  'Interesado',
  'Reunión coordinada',
  'Presupuesto enviado',
  'Negociación',
  'Ganado',
  'Perdido',
  'No contactar',
];

export type ConfidenceLevel = 'alta' | 'media' | 'baja';
export type AssigneeName = 'Axel' | 'Cintia' | 'Sin asignar';
export type OperationMode = 'manual' | 'asistido' | 'investigacion_automatica';
export type ChannelType = 'whatsapp' | 'instagram' | 'email' | 'linkedin' | 'interno';
export type OutreachVariant = 'breve' | 'cercana' | 'profesional';

export type KnowledgeCategory =
  | 'Identidad empresarial'
  | 'Propuesta de valor'
  | 'Catálogo de productos'
  | 'Precios'
  | 'Demostraciones'
  | 'Funcionalidades'
  | 'Público objetivo'
  | 'Argumentos comerciales'
  | 'Preguntas frecuentes'
  | 'Objeciones'
  | 'Condiciones de contratación'
  | 'Hosting y dominios'
  | 'Mantenimiento'
  | 'Políticas comerciales';

export const KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = [
  'Identidad empresarial',
  'Propuesta de valor',
  'Catálogo de productos',
  'Precios',
  'Demostraciones',
  'Funcionalidades',
  'Público objetivo',
  'Argumentos comerciales',
  'Preguntas frecuentes',
  'Objeciones',
  'Condiciones de contratación',
  'Hosting y dominios',
  'Mantenimiento',
  'Políticas comerciales',
];

export const INITIAL_CITIES = [
  { city: 'Córdoba', province: 'Córdoba', country: 'Argentina' },
  { city: 'Rosario', province: 'Santa Fe', country: 'Argentina' },
  { city: 'Buenos Aires', province: 'CABA / GBA', country: 'Argentina' },
  { city: 'Mendoza', province: 'Mendoza', country: 'Argentina' },
  { city: 'Madrid', province: 'Comunidad de Madrid', country: 'España' },
  { city: 'Ciudad de México', province: 'CDMX', country: 'México' },
];

export const INITIAL_CATEGORIES = [
  'Centros de estética',
  'Barberías',
  'Peluquerías',
  'Consultorios odontológicos',
  'Centros de kinesiología',
  'Profesionales de la salud',
  'Estudios jurídicos',
  'Estudios de arquitectura',
  'Perfumerías',
  'Comercios de tecnología',
  'Comercios minoristas',
];

export interface User {
  uid: string;
  displayName: string;
  email: string;
  assigneeName: AssigneeName;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Business {
  id: string;
  placeId?: string;
  name: string;
  category: string;
  city: string;
  province?: string;
  country: string;
  neighborhood?: string;
  address?: string;
  website?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  googleMapsUrl?: string;
  digitalPresence: string;
  source: string;
  queriedAt: string;
  location?: { lat: number; lng: number };
  openingHours?: string[];
  editorialSummary?: string;
  isVerifiedSource: boolean;
}

export interface ScoringWeights {
  productFit: number; // default 25
  digitalNeed: number; // default 30
  commercialActivity: number; // default 15
  infoQuality: number; // default 10
  contactChannel: number; // default 20
}

export interface LeadScoreBreakdown {
  productFit: { score: number; max: number; reason: string };
  digitalNeed: { score: number; max: number; reason: string };
  commercialActivity: { score: number; max: number; reason: string };
  infoQuality: { score: number; max: number; reason: string };
  contactChannel: { score: number; max: number; reason: string };
  total: number;
  priorityTier: 'prioridad alta' | 'prioridad media' | 'prioridad baja' | 'oportunidad insuficiente';
  isHeuristicNote: string;
}

export interface BusinessAnalysis {
  hasPublicWebsiteEvidence: 'confirmada' | 'no_encontrada' | 'no_inspeccionable';
  websiteQualityAssessment: string;
  hasDigitalCatalog: 'si' | 'no_evidencia' | 'incierto';
  hasBookingSystem: 'si' | 'no_evidencia' | 'incierto';
  availableChannels: string[];
  verifiedFacts: string[];
  inferredNeeds: string[];
  unknownOrUnverified: string[];
  recommendedProductId: string;
  recommendedProductName: string;
  salesArgument: string;
  possibleObjections: string[];
  nextRecommendedAction: string;
  confidence: ConfidenceLevel;
  sources: { title: string; uri: string }[];
  analyzedAt: string;
}

export interface Prospect {
  id: string;
  ownerId: string;
  placeId?: string;
  businessName: string;
  category: string;
  city: string;
  country: string;
  province?: string;
  neighborhood?: string;
  address?: string;
  website?: string;
  phone?: string;
  rating?: number;
  reviewCount?: number;
  googleMapsUrl?: string;
  digitalPresence?: string;
  source: string;
  queriedAt?: string;
  status: ProspectStatus;
  recommendedProductId?: string;
  leadScore: number;
  confidence: ConfidenceLevel;
  scoreBreakdown?: LeadScoreBreakdown;
  analysis?: BusinessAnalysis;
  assignee: AssigneeName;
  estimatedValue?: number;
  lossReason?: string;
  contactAuthorized: boolean;
  doNotContact: boolean;
  nextFollowUp?: string;
  notes?: string;
  campaignId?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  name: string;
  targetCategories: string[];
  summary: string;
  description: string;
  demoUrl?: string;
  features: string[];
  pricingNote: string;
  complianceNote?: string;
}

export interface KnowledgeDocument {
  id: string;
  ownerId: string;
  category: KnowledgeCategory;
  title: string;
  summary?: string;
  content: string;
  demoUrl?: string;
  pricingNote?: string;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  location: string;
  productId: string;
  goalCount: number;
  goalDescription?: string;
  startDate?: string;
  estimatedBudget?: number;
  status: 'Planificada' | 'Activa' | 'Pausada' | 'Completada';
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  resultSummary?: string;
  requiresConfirmation?: boolean;
  confirmed?: boolean;
  rejected?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: { title: string; uri: string }[];
  toolCalls?: AgentToolCallRecord[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  lastMessagePreview?: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface MessageDraft {
  id: string;
  prospectId: string;
  channel: Exclude<ChannelType, 'interno'>;
  variant: OutreachVariant;
  subject?: string;
  body: string;
  recommendedProductId?: string;
  confirmedSent?: boolean;
  sentAt?: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  ownerId: string;
  prospectId: string;
  type:
    | 'nota'
    | 'analisis'
    | 'borrador'
    | 'whatsapp_abierto'
    | 'envio_confirmado'
    | 'cambio_estado'
    | 'reunion'
    | 'presupuesto';
  channel: ChannelType;
  summary: string;
  content?: string;
  status?: string;
  createdAt: string;
}

export interface SalesOpportunity {
  id: string;
  prospectId: string;
  businessName: string;
  productId: string;
  stage: ProspectStatus;
  estimatedValue: number;
  leadScore: number;
  assignee: AssigneeName;
  updatedAt: string;
}

export type IntegrationStatus = 'configurado' | 'parcial' | 'pendiente';

export interface Integration {
  id: string;
  name: string;
  category: 'ia' | 'datos' | 'mensajeria' | 'automatizacion' | 'persistencia';
  status: IntegrationStatus;
  description: string;
  requiredEnvVars: string[];
  setupSteps: string[];
  priorityTier: 'P0' | 'P1' | 'P2';
}

export interface AgentExecution {
  id: string;
  action: string;
  model: string;
  promptTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  isEstimatedCost: boolean;
  status: 'ok' | 'error';
  durationMs: number;
  createdAt: string;
}

export interface CommercialMetrics {
  researchedCount: number;
  qualifiedCount: number;
  contactedCount: number;
  repliedCount: number;
  interestedCount: number;
  meetingsCount: number;
  quotesSentCount: number;
  wonCount: number;
  totalRevenue: number;
  openPipelineValue: number;
  responseRate: number;
  conversionRate: number;
}

export interface AgentSettings {
  ownerId: string;
  model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' | 'gemini-4-neon';
  tone: string;
  language: string;
  targetCountry: string;
  priorityProducts: string[];
  operationMode: OperationMode;
  searchLimit: number;
  monthlyApiBudgetUsd: number;
  scoringWeights: ScoringWeights;
  updatedAt: string;
}

export type ApiQuotaId =
  | 'places_text_search'
  | 'places_details'
  | 'gemini_maps_grounding'
  | 'gemini_api';

export interface ApiQuotaEntry {
  id: ApiQuotaId;
  label: string;
  provider: string;
  used: number;
  dailyLimit: number;
  preventiveLimit: number;
  cacheHitsToday: number;
  blockedToday: number;
  resourceExhausted: boolean;
  percentUsed: number;
  alertLevel: 'ok' | 'warning_70' | 'warning_90' | 'exhausted_100';
  lastUsedAt?: string;
  lastError?: string;
}

export interface QuotaStatusSnapshot {
  dateKey: string;
  preventiveLimitMaps: number;
  enforcePreventiveLimit: boolean;
  apis: Record<ApiQuotaId, ApiQuotaEntry>;
  cacheStats: {
    searchCacheEntries: number;
    detailsCacheEntries: number;
  };
}

export interface QuotaConfigUpdate {
  preventiveLimitMaps?: number;
  enforcePreventiveLimit?: boolean;
  geminiDailyLimit?: number;
}

export interface PlaceDetailsResult {
  placeId: string;
  name?: string;
  formattedAddress?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: string[];
  editorialSummary?: string;
  googleMapsUri?: string;
  directionsUri?: string;
  reviewsUri?: string;
  businessStatus?: string;
  fromCache?: boolean;
  cacheExpiresAt?: string;
}
