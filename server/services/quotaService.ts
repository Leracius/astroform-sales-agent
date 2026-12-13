import fs from 'fs';
import os from 'os';
import path from 'path';
import type { ApiQuotaEntry, ApiQuotaId, QuotaConfigUpdate, QuotaStatusSnapshot } from '../../src/types/domain';

const QUOTA_FILE_PATH = path.join(os.tmpdir(), 'astroform-api-quota-v1.json');

interface PersistedQuotaFile {
  dateKey: string;
  preventiveLimitMaps: number;
  enforcePreventiveLimit: boolean;
  apis: Record<ApiQuotaId, ApiQuotaEntry>;
}

function getTodayKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function createFreshApis(preventiveLimitMaps: number): Record<ApiQuotaId, ApiQuotaEntry> {
  return {
    places_text_search: {
      id: 'places_text_search',
      label: 'Google Places API (New) — Text Search',
      provider: 'Google Maps Platform',
      used: 0,
      dailyLimit: 100,
      preventiveLimit: preventiveLimitMaps,
      cacheHitsToday: 0,
      blockedToday: 0,
      resourceExhausted: false,
      percentUsed: 0,
      alertLevel: 'ok',
    },
    places_details: {
      id: 'places_details',
      label: 'Google Places API (New) — Place Details (solo calificados)',
      provider: 'Google Maps Platform',
      used: 0,
      dailyLimit: 100,
      preventiveLimit: preventiveLimitMaps,
      cacheHitsToday: 0,
      blockedToday: 0,
      resourceExhausted: false,
      percentUsed: 0,
      alertLevel: 'ok',
    },
    gemini_maps_grounding: {
      id: 'gemini_maps_grounding',
      label: 'Gemini Google Maps Grounding',
      provider: 'Gemini + Maps',
      used: 0,
      dailyLimit: 100,
      preventiveLimit: preventiveLimitMaps,
      cacheHitsToday: 0,
      blockedToday: 0,
      resourceExhausted: false,
      percentUsed: 0,
      alertLevel: 'ok',
    },
    gemini_api: {
      id: 'gemini_api',
      label: 'Gemini API (Análisis, Propuestas y Agente)',
      provider: 'Google AI Studio / Gemini',
      used: 0,
      dailyLimit: 250,
      preventiveLimit: 225,
      cacheHitsToday: 0,
      blockedToday: 0,
      resourceExhausted: false,
      percentUsed: 0,
      alertLevel: 'ok',
    },
  };
}

function computeAlertFields(entry: ApiQuotaEntry): ApiQuotaEntry {
  const pct = entry.dailyLimit > 0 ? Math.min(100, Math.round((entry.used / entry.dailyLimit) * 100)) : 100;
  let alertLevel: ApiQuotaEntry['alertLevel'] = 'ok';
  if (entry.resourceExhausted || entry.used >= entry.dailyLimit || pct >= 100) {
    alertLevel = 'exhausted_100';
  } else if (entry.used >= entry.preventiveLimit || pct >= 90) {
    alertLevel = 'warning_90';
  } else if (pct >= 70) {
    alertLevel = 'warning_70';
  }
  return {
    ...entry,
    percentUsed: pct,
    alertLevel,
  };
}

class QuotaService {
  private state: PersistedQuotaFile;

  constructor() {
    this.state = this.loadOrInit();
  }

  private loadOrInit(): PersistedQuotaFile {
    const today = getTodayKey();
    try {
      if (fs.existsSync(QUOTA_FILE_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE_PATH, 'utf-8')) as PersistedQuotaFile;
        if (parsed && parsed.dateKey === today && parsed.apis) {
          const fresh = createFreshApis(parsed.preventiveLimitMaps ?? 90);
          return {
            dateKey: today,
            preventiveLimitMaps: parsed.preventiveLimitMaps ?? 90,
            enforcePreventiveLimit: parsed.enforcePreventiveLimit ?? true,
            apis: {
              places_text_search: computeAlertFields({ ...fresh.places_text_search, ...parsed.apis.places_text_search }),
              places_details: computeAlertFields({ ...fresh.places_details, ...parsed.apis.places_details }),
              gemini_maps_grounding: computeAlertFields({ ...fresh.gemini_maps_grounding, ...parsed.apis.gemini_maps_grounding }),
              gemini_api: computeAlertFields({ ...fresh.gemini_api, ...parsed.apis.gemini_api }),
            },
          };
        }
      }
    } catch {
      // Fall back to fresh daily state
    }

    const preventiveLimitMaps = 90;
    return {
      dateKey: today,
      preventiveLimitMaps,
      enforcePreventiveLimit: true,
      apis: createFreshApis(preventiveLimitMaps),
    };
  }

  private ensureToday(): void {
    const today = getTodayKey();
    if (this.state.dateKey !== today) {
      this.state = {
        dateKey: today,
        preventiveLimitMaps: this.state.preventiveLimitMaps,
        enforcePreventiveLimit: this.state.enforcePreventiveLimit,
        apis: createFreshApis(this.state.preventiveLimitMaps),
      };
      this.persist();
    }
  }

  private persist(): void {
    try {
      fs.writeFileSync(QUOTA_FILE_PATH, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // Ignore ephemeral disk write errors
    }
  }

  public getSnapshot(cacheStats?: { searchCacheEntries: number; detailsCacheEntries: number }): QuotaStatusSnapshot {
    this.ensureToday();
    const apis: Record<ApiQuotaId, ApiQuotaEntry> = {
      places_text_search: computeAlertFields(this.state.apis.places_text_search),
      places_details: computeAlertFields(this.state.apis.places_details),
      gemini_maps_grounding: computeAlertFields(this.state.apis.gemini_maps_grounding),
      gemini_api: computeAlertFields(this.state.apis.gemini_api),
    };
    return {
      dateKey: this.state.dateKey,
      preventiveLimitMaps: this.state.preventiveLimitMaps,
      enforcePreventiveLimit: this.state.enforcePreventiveLimit,
      apis,
      cacheStats: cacheStats ?? { searchCacheEntries: 0, detailsCacheEntries: 0 },
    };
  }

  public updateConfig(patch: QuotaConfigUpdate): QuotaStatusSnapshot {
    this.ensureToday();
    if (typeof patch.preventiveLimitMaps === 'number') {
      const clamped = Math.min(100, Math.max(10, Math.round(patch.preventiveLimitMaps)));
      this.state.preventiveLimitMaps = clamped;
      this.state.apis.places_text_search.preventiveLimit = clamped;
      this.state.apis.places_details.preventiveLimit = clamped;
      this.state.apis.gemini_maps_grounding.preventiveLimit = clamped;
    }
    if (typeof patch.enforcePreventiveLimit === 'boolean') {
      this.state.enforcePreventiveLimit = patch.enforcePreventiveLimit;
    }
    if (typeof patch.geminiDailyLimit === 'number') {
      const gLimit = Math.min(5000, Math.max(20, Math.round(patch.geminiDailyLimit)));
      this.state.apis.gemini_api.dailyLimit = gLimit;
      this.state.apis.gemini_api.preventiveLimit = Math.round(gLimit * 0.9);
    }
    this.persist();
    return this.getSnapshot();
  }

  public canCall(apiId: ApiQuotaId): { allowed: boolean; reason?: string; statusCode?: number } {
    this.ensureToday();
    const entry = computeAlertFields(this.state.apis[apiId]);
    if (entry.resourceExhausted) {
      entry.blockedToday += 1;
      this.state.apis[apiId] = entry;
      this.persist();
      return {
        allowed: false,
        statusCode: 429,
        reason: `La API ${entry.label} reportó RESOURCE_EXHAUSTED hoy. Solicitudes detenidas hasta el reinicio diario o actualización de cuota.`,
      };
    }
    if (entry.used >= entry.dailyLimit) {
      entry.blockedToday += 1;
      this.state.apis[apiId] = entry;
      this.persist();
      return {
        allowed: false,
        statusCode: 429,
        reason: `Cuota diaria agotada (100% — ${entry.used}/${entry.dailyLimit}) para ${entry.label}. No se realizarán más llamadas hoy.`,
      };
    }
    if (this.state.enforcePreventiveLimit && entry.used >= entry.preventiveLimit) {
      entry.blockedToday += 1;
      this.state.apis[apiId] = entry;
      this.persist();
      return {
        allowed: false,
        statusCode: 429,
        reason: `Se alcanzó el límite preventivo configurado (${entry.used}/${entry.preventiveLimit} llamadas diarias) para ${entry.label}. Podés ajustarlo desde Monitoreo o Configuración.`,
      };
    }
    return { allowed: true };
  }

  public recordCall(apiId: ApiQuotaId): ApiQuotaEntry {
    this.ensureToday();
    const cur = this.state.apis[apiId];
    cur.used += 1;
    cur.lastUsedAt = new Date().toISOString();
    const updated = computeAlertFields(cur);
    this.state.apis[apiId] = updated;
    this.persist();
    return updated;
  }

  public recordCacheHit(apiId: ApiQuotaId): ApiQuotaEntry {
    this.ensureToday();
    const cur = this.state.apis[apiId];
    cur.cacheHitsToday += 1;
    const updated = computeAlertFields(cur);
    this.state.apis[apiId] = updated;
    this.persist();
    return updated;
  }

  public markResourceExhausted(apiId: ApiQuotaId, errorMessage = 'RESOURCE_EXHAUSTED'): ApiQuotaEntry {
    this.ensureToday();
    const cur = this.state.apis[apiId];
    cur.resourceExhausted = true;
    cur.used = Math.max(cur.used, cur.dailyLimit);
    cur.lastError = errorMessage.slice(0, 240);
    cur.lastUsedAt = new Date().toISOString();
    const updated = computeAlertFields(cur);
    this.state.apis[apiId] = updated;
    this.persist();
    return updated;
  }
}

export const quotaService = new QuotaService();
