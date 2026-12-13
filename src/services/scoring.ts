import { ASTROFORM_PRODUCTS, DEFAULT_SCORING_WEIGHTS } from '../data/astroformKnowledge';
import type {
  BusinessAnalysis,
  CommercialMetrics,
  LeadScoreBreakdown,
  Prospect,
  ScoringWeights,
} from '../types/domain';

export function computeLeadScoreClient(
  prospect: {
    category: string;
    website?: string;
    phone?: string;
    address?: string;
    rating?: number;
    reviewCount?: number;
    googleMapsUrl?: string;
    recommendedProductId?: string;
    analysis?: Partial<BusinessAnalysis>;
  },
  weights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
): LeadScoreBreakdown {
  const catLower = prospect.category.toLowerCase();
  const matchedProduct =
    ASTROFORM_PRODUCTS.find((p) => p.id === prospect.recommendedProductId) ||
    ASTROFORM_PRODUCTS.find((p) =>
      p.targetCategories.some(
        (tc) => catLower.includes(tc.toLowerCase()) || tc.toLowerCase().includes(catLower)
      )
    );

  const fitRatio = matchedProduct
    ? matchedProduct.id === 'desarrollo-a-medida'
      ? 0.65
      : 0.95
    : 0.55;
  const fitScore = Math.round(weights.productFit * fitRatio);

  let needRatio = 0.5;
  let needReason = 'Presencia digital por confirmar; requiere revisión manual.';
  if (!prospect.website) {
    needRatio = 0.92;
    needReason =
      'No se encontró evidencia pública de sitio web propio en las fuentes consultadas.';
  } else if (prospect.analysis?.hasBookingSystem === 'no_evidencia') {
    needRatio = 0.78;
    needReason =
      'Posee presencia web básica sin evidencia de sistema de turnos o catálogo optimizado.';
  } else if (prospect.website) {
    needRatio = 0.48;
    needReason = 'Posee sitio web público; oportunidad sujeta a optimización de conversión.';
  }
  const digitalNeedScore = Math.round(weights.digitalNeed * needRatio);

  const reviews = prospect.reviewCount ?? 0;
  const rating = prospect.rating ?? 0;
  let activityRatio = 0.35;
  let activityReason = 'Poca o nula evidencia pública de reseñas.';
  if (reviews >= 50 && rating >= 4.2) {
    activityRatio = 0.92;
    activityReason = `${reviews} reseñas y valoración ${rating}/5 muestran actividad comercial sostenida.`;
  } else if (reviews >= 15) {
    activityRatio = 0.7;
    activityReason = `${reviews} reseñas indican actividad comercial moderada.`;
  } else if (reviews > 0) {
    activityRatio = 0.5;
    activityReason = `${reviews} reseñas registradas; actividad inicial o visibilidad acotada.`;
  }
  const activityScore = Math.round(weights.commercialActivity * activityRatio);

  let infoFields = 0;
  if (prospect.address) infoFields++;
  if (prospect.phone) infoFields++;
  if (prospect.googleMapsUrl) infoFields++;
  if (prospect.rating !== undefined) infoFields++;
  const infoScore = Math.round(weights.infoQuality * Math.min(1, infoFields / 4));
  const infoReason =
    infoFields >= 3
      ? 'Datos públicos verificados (dirección, enlace y ficha comercial).'
      : 'Información pública parcial; conviene completar validación.';

  let channelRatio = 0.2;
  let channelReason = 'No se detectó teléfono comercial público.';
  if (prospect.phone && prospect.website) {
    channelRatio = 0.95;
    channelReason = 'Teléfono comercial público y sitio web verificados para contacto autorizado.';
  } else if (prospect.phone) {
    channelRatio = 0.8;
    channelReason = 'Teléfono comercial público disponible (apto para WhatsApp supervisado).';
  } else if (prospect.website) {
    channelRatio = 0.55;
    channelReason = 'Sitio web disponible para ubicar contacto institucional.';
  }
  const channelScore = Math.round(weights.contactChannel * channelRatio);

  const total = Math.min(
    100,
    Math.max(0, fitScore + digitalNeedScore + activityScore + infoScore + channelScore)
  );

  const priorityTier =
    total >= 80
      ? 'prioridad alta'
      : total >= 60
        ? 'prioridad media'
        : total >= 40
          ? 'prioridad baja'
          : 'oportunidad insuficiente';

  return {
    productFit: {
      score: fitScore,
      max: weights.productFit,
      reason: matchedProduct
        ? `Afinidad directa con ${matchedProduct.name} para ${prospect.category}.`
        : 'Afinidad evaluada sobre catálogo general de Astroform.',
    },
    digitalNeed: { score: digitalNeedScore, max: weights.digitalNeed, reason: needReason },
    commercialActivity: {
      score: activityScore,
      max: weights.commercialActivity,
      reason: activityReason,
    },
    infoQuality: { score: infoScore, max: weights.infoQuality, reason: infoReason },
    contactChannel: { score: channelScore, max: weights.contactChannel, reason: channelReason },
    total,
    priorityTier,
    isHeuristicNote:
      'Heurística de compatibilidad comercial; no representa una probabilidad estadística de cierre.',
  };
}

export function computeCommercialMetrics(prospects: Prospect[]): CommercialMetrics {
  const researchedCount = prospects.length;
  const qualifiedStatuses = new Set([
    'Calificado',
    'Pendiente de autorización de contacto',
    'Contactado',
    'Respondió',
    'Interesado',
    'Reunión coordinada',
    'Presupuesto enviado',
    'Negociación',
    'Ganado',
  ]);
  const contactedStatuses = new Set([
    'Contactado',
    'Respondió',
    'Interesado',
    'Reunión coordinada',
    'Presupuesto enviado',
    'Negociación',
    'Ganado',
    'Perdido',
  ]);
  const repliedStatuses = new Set([
    'Respondió',
    'Interesado',
    'Reunión coordinada',
    'Presupuesto enviado',
    'Negociación',
    'Ganado',
  ]);
  const interestedStatuses = new Set([
    'Interesado',
    'Reunión coordinada',
    'Presupuesto enviado',
    'Negociación',
    'Ganado',
  ]);
  const openPipelineStatuses = new Set([
    'Calificado',
    'Pendiente de autorización de contacto',
    'Contactado',
    'Respondió',
    'Interesado',
    'Reunión coordinada',
    'Presupuesto enviado',
    'Negociación',
  ]);

  const qualifiedCount = prospects.filter(
    (p) => qualifiedStatuses.has(p.status) || p.leadScore >= 60
  ).length;
  const contactedCount = prospects.filter((p) => contactedStatuses.has(p.status)).length;
  const repliedCount = prospects.filter((p) => repliedStatuses.has(p.status)).length;
  const interestedCount = prospects.filter((p) => interestedStatuses.has(p.status)).length;
  const meetingsCount = prospects.filter((p) =>
    ['Reunión coordinada', 'Presupuesto enviado', 'Negociación', 'Ganado'].includes(p.status)
  ).length;
  const quotesSentCount = prospects.filter((p) =>
    ['Presupuesto enviado', 'Negociación', 'Ganado'].includes(p.status)
  ).length;
  const wonProspects = prospects.filter((p) => p.status === 'Ganado');
  const wonCount = wonProspects.length;
  const totalRevenue = wonProspects.reduce((sum, p) => sum + (p.estimatedValue || 0), 0);
  const openPipelineValue = prospects
    .filter((p) => openPipelineStatuses.has(p.status))
    .reduce((sum, p) => sum + (p.estimatedValue || 0), 0);

  const responseRate =
    contactedCount > 0 ? Number(((repliedCount / contactedCount) * 100).toFixed(1)) : 0;
  const conversionRate =
    contactedCount > 0 ? Number(((wonCount / contactedCount) * 100).toFixed(1)) : 0;

  return {
    researchedCount,
    qualifiedCount,
    contactedCount,
    repliedCount,
    interestedCount,
    meetingsCount,
    quotesSentCount,
    wonCount,
    totalRevenue,
    openPipelineValue,
    responseRate,
    conversionRate,
  };
}

export function normalizeText(v?: string): string {
  return (v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function findDuplicateProspect(
  prospects: Prospect[],
  candidate: { businessName: string; city: string; phone?: string },
  excludeId?: string
): Prospect | undefined {
  const targetName = normalizeText(candidate.businessName);
  const targetCity = normalizeText(candidate.city);
  const targetPhone = (candidate.phone || '').replace(/[^\d]/g, '');

  return prospects.find((p) => {
    if (excludeId && p.id === excludeId) return false;
    const sameNameAndCity =
      normalizeText(p.businessName) === targetName && normalizeText(p.city) === targetCity;
    const samePhone =
      targetPhone.length >= 8 && (p.phone || '').replace(/[^\d]/g, '') === targetPhone;
    return sameNameAndCity || samePhone;
  });
}

export function buildWaMeUrl(phone: string, message: string): string | null {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function exportProspectsToCsv(prospects: Prospect[]): string {
  const headers = [
    'ID',
    'Nombre comercial',
    'Rubro',
    'Ciudad',
    'País',
    'Dirección',
    'Sitio web',
    'Teléfono',
    'Valoración',
    'Reseñas',
    'Estado',
    'Producto recomendado',
    'Lead Score',
    'Confianza',
    'Responsable',
    'Valor estimado',
    'Autorización contacto',
    'No contactar',
    'Fuente',
  ];

  const escapeCell = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = prospects.map((p) =>
    [
      p.id,
      p.businessName,
      p.category,
      p.city,
      p.country,
      p.address || '',
      p.website || '',
      p.phone || '',
      p.rating ?? '',
      p.reviewCount ?? '',
      p.status,
      p.recommendedProductId || '',
      p.leadScore,
      p.confidence,
      p.assignee,
      p.estimatedValue ?? '',
      p.contactAuthorized ? 'Sí' : 'No',
      p.doNotContact ? 'Sí' : 'No',
      p.source,
    ]
      .map(escapeCell)
      .join(',')
  );

  return [headers.map(escapeCell).join(','), ...rows].join('\n');
}
