import { GoogleGenAI } from '@google/genai';
import type { Business, PlaceDetailsResult, QuotaStatusSnapshot } from '../../src/types/domain';
import { quotaService } from './quotaService';

export interface ProspectSearchInput {
  country: string;
  province?: string;
  city: string;
  neighborhood?: string;
  category: string;
  maxResults: number;
  productFocus?: string;
  commercialTraits?: string;
}

export interface ProspectSearchResult {
  businesses: Business[];
  providerUsed: 'google_places_api' | 'gemini_maps_grounding' | 'blocked';
  sources: { title: string; uri: string }[];
  quotaExceeded?: boolean;
  quotaBlocked?: boolean;
  resourceExhausted?: boolean;
  fromCache?: boolean;
  cacheExpiresAt?: string;
  warning?: string;
  tokenUsage?: { promptTokens: number; outputTokens: number };
  quotaSnapshot?: QuotaStatusSnapshot;
}

export interface PlaceDetailsResponse {
  detail: PlaceDetailsResult | null;
  quotaExceeded?: boolean;
  quotaBlocked?: boolean;
  resourceExhausted?: boolean;
  fromCache?: boolean;
  warning?: string;
  quotaSnapshot: QuotaStatusSnapshot;
}

interface PlacesApiNewPlace {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  websiteUri?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  googleMapsLinks?: { directionsUri?: string; reviewsUri?: string };
  primaryTypeDisplayName?: { text?: string };
  businessStatus?: string;
  location?: { latitude?: number; longitude?: number };
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  editorialSummary?: { text?: string };
}

const CITY_COUNTRY_CODES: Record<string, string> = {
  Argentina: 'ar',
  España: 'es',
  México: 'mx',
  Uruguay: 'uy',
  Chile: 'cl',
  Colombia: 'co',
};

// Temporary in-memory session cache (15 minutes TTL) to avoid duplicate Demo Key calls
// Compliant with Google Maps Platform ToS: transient session performance cache only, not a persistent directory.
const SESSION_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
  expiresAtIso: string;
}

const searchCache = new Map<string, CacheEntry<ProspectSearchResult>>();
const detailsCache = new Map<string, CacheEntry<PlaceDetailsResult>>();
const inFlightSearches = new Map<string, Promise<ProspectSearchResult>>();
const inFlightDetails = new Map<string, Promise<PlaceDetailsResponse>>();

export function getPlacesCacheStats(): { searchCacheEntries: number; detailsCacheEntries: number } {
  const now = Date.now();
  for (const [k, v] of searchCache.entries()) {
    if (v.expiresAtMs <= now) searchCache.delete(k);
  }
  for (const [k, v] of detailsCache.entries()) {
    if (v.expiresAtMs <= now) detailsCache.delete(k);
  }
  return {
    searchCacheEntries: searchCache.size,
    detailsCacheEntries: detailsCache.size,
  };
}

function setBoundedCache<T>(map: Map<string, CacheEntry<T>>, key: string, value: T): string {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  const expiresAtMs = Date.now() + SESSION_CACHE_TTL_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();
  map.set(key, { value, expiresAtMs, expiresAtIso });
  return expiresAtIso;
}

function normalizeSearchKey(input: ProspectSearchInput): string {
  return [
    input.country.trim().toLowerCase(),
    (input.province || '').trim().toLowerCase(),
    input.city.trim().toLowerCase(),
    (input.neighborhood || '').trim().toLowerCase(),
    input.category.trim().toLowerCase(),
    Math.min(Math.max(input.maxResults, 1), 20),
    (input.commercialTraits || '').trim().toLowerCase(),
  ].join('|');
}

function isResourceExhaustedError(status: number, bodyText: string): boolean {
  if (status === 429) return true;
  if (bodyText.includes('RESOURCE_EXHAUSTED')) return true;
  try {
    const parsed = JSON.parse(bodyText) as { error?: { status?: string; code?: number } };
    return parsed?.error?.status === 'RESOURCE_EXHAUSTED' || parsed?.error?.code === 429;
  } catch {
    return false;
  }
}

export const QUALIFIED_PROSPECT_STATUSES = new Set([
  'Calificado',
  'Interesado',
  'Reunión coordinada',
  'Presupuesto enviado',
  'Negociación',
  'Ganado',
]);

export function isProspectQualifiedForDetails(status?: string, leadScore?: number): boolean {
  if (status && QUALIFIED_PROSPECT_STATUSES.has(status)) return true;
  if (typeof leadScore === 'number' && leadScore >= 60) return true;
  return false;
}

// Source attribution note: Places API (New) Text Search pattern adapted from Google Maps Platform documentation
export async function searchBusinessesViaAdapter(
  input: ProspectSearchInput,
  aiClient: GoogleGenAI | null
): Promise<ProspectSearchResult> {
  const cacheKey = normalizeSearchKey(input);
  const now = Date.now();

  // 1. Reuse temporary session cache when permitted
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAtMs > now) {
    const apiToCredit =
      cached.value.providerUsed === 'gemini_maps_grounding'
        ? 'gemini_maps_grounding'
        : 'places_text_search';
    quotaService.recordCacheHit(apiToCredit);
    return {
      ...cached.value,
      fromCache: true,
      cacheExpiresAt: cached.expiresAtIso,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  // 2. Deduplicate identical concurrent in-flight requests
  const existingFlight = inFlightSearches.get(cacheKey);
  if (existingFlight) {
    return existingFlight;
  }

  const execPromise = executeSearchInternal(input, aiClient, cacheKey).finally(() => {
    inFlightSearches.delete(cacheKey);
  });
  inFlightSearches.set(cacheKey, execPromise);
  return execPromise;
}

async function executeSearchInternal(
  input: ProspectSearchInput,
  aiClient: GoogleGenAI | null,
  cacheKey: string
): Promise<ProspectSearchResult> {
  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  const nowIso = new Date().toISOString();

  const locationParts = [input.neighborhood, input.city, input.province, input.country]
    .filter((s) => Boolean(s && s.trim()))
    .join(', ');
  const textQuery = `${input.category} en ${locationParts}`;

  if (mapsKey && mapsKey.trim().length > 10) {
    // Check independent Places Text Search quota / preventive limit BEFORE calling API
    const quotaGate = quotaService.canCall('places_text_search');
    if (!quotaGate.allowed) {
      return {
        businesses: [],
        providerUsed: 'blocked',
        sources: [],
        quotaExceeded: true,
        quotaBlocked: true,
        warning: quotaGate.reason,
        quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      };
    }

    const endpoint = 'https://places.googleapis.com/v1/places:searchText';
    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.websiteUri',
      'places.internationalPhoneNumber',
      'places.rating',
      'places.userRatingCount',
      'places.googleMapsUri',
      'places.primaryTypeDisplayName',
      'places.businessStatus',
      'places.location',
    ].join(',');

    // Always prioritize batching multiple businesses in 1 single request (up to 20 per request)
    const requestedPageSize = Math.min(Math.max(input.maxResults || 20, 1), 20);
    const body: Record<string, unknown> = {
      textQuery,
      pageSize: requestedPageSize,
      languageCode: 'es',
    };

    const regionCode = CITY_COUNTRY_CODES[input.country];
    if (regionCode) {
      body.regionCode = regionCode;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsKey.trim(),
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      if (isResourceExhaustedError(res.status, errText)) {
        quotaService.markResourceExhausted('places_text_search', errText);
        return {
          businesses: [],
          providerUsed: 'google_places_api',
          sources: [],
          quotaExceeded: true,
          resourceExhausted: true,
          warning:
            'Google Places API devolvió RESOURCE_EXHAUSTED (429). Se detuvieron las búsquedas por hoy sin reintentos automáticos ni resultados inventados.',
          quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
        };
      }
      quotaService.recordCall('places_text_search');
      throw new Error(
        `Google Places API (Text Search) respondió ${res.status}. No se inventaron resultados.`
      );
    }

    quotaService.recordCall('places_text_search');

    const data = (await res.json()) as { places?: PlacesApiNewPlace[] };
    const rawPlaces = Array.isArray(data.places) ? data.places : [];

    const businesses: Business[] = rawPlaces
      .filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY')
      .slice(0, requestedPageSize)
      .map((p, idx) => {
        const hasWeb = Boolean(p.websiteUri);
        const hasPhone = Boolean(p.internationalPhoneNumber);
        const presenceSummary = hasWeb
          ? `Sitio web público detectado (${p.websiteUri}).`
          : 'No se encontró sitio web registrado en Google Places.';

        return {
          id: p.id || `place_${Date.now()}_${idx}`,
          placeId: p.id,
          name: p.displayName?.text || 'Comercio sin nombre público',
          category: p.primaryTypeDisplayName?.text || input.category,
          city: input.city,
          province: input.province,
          country: input.country,
          neighborhood: input.neighborhood,
          address: p.formattedAddress,
          website: p.websiteUri,
          phone: p.internationalPhoneNumber,
          rating: typeof p.rating === 'number' ? p.rating : undefined,
          reviewCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
          googleMapsUrl: p.googleMapsUri,
          digitalPresence: `${presenceSummary}${hasPhone ? ' Teléfono comercial público disponible.' : ' Sin teléfono público listado.'}`,
          source: 'Google Places API (New)',
          queriedAt: nowIso,
          location:
            p.location?.latitude != null && p.location?.longitude != null
              ? { lat: p.location.latitude, lng: p.location.longitude }
              : undefined,
          isVerifiedSource: true,
        };
      });

    const sources = businesses
      .filter((b) => Boolean(b.googleMapsUrl))
      .map((b) => ({ title: b.name, uri: b.googleMapsUrl as string }));

    const result: ProspectSearchResult = {
      businesses,
      providerUsed: 'google_places_api',
      sources,
      fromCache: false,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
    const expiresAtIso = setBoundedCache(searchCache, cacheKey, result);
    result.cacheExpiresAt = expiresAtIso;
    return result;
  }

  // Only when NO Google Maps API key exists at all: use Gemini Maps Grounding with its own independent quota
  if (!aiClient) {
    throw new Error(
      'Google Places API y Gemini API no están configurados. No se generarán resultados ficticios.'
    );
  }

  const groundingGate = quotaService.canCall('gemini_maps_grounding');
  if (!groundingGate.allowed) {
    return {
      businesses: [],
      providerUsed: 'blocked',
      sources: [],
      quotaExceeded: true,
      quotaBlocked: true,
      warning: groundingGate.reason,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  const prompt = `Busca hasta ${input.maxResults} comercios reales del rubro "${input.category}" en ${locationParts}.
${input.commercialTraits ? `Prioriza características comerciales: ${input.commercialTraits}.` : ''}
Para cada comercio que encuentres en Google Maps, indica: nombre comercial exacto, dirección completa, sitio web si aparece, teléfono público si aparece, calificación, cantidad de reseñas y si se observa presencia digital. No inventes datos ausentes.`;

  let groundingResponse;
  try {
    groundingResponse = await aiClient.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleMaps: {} }],
      },
    });
    quotaService.recordCall('gemini_maps_grounding');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      quotaService.markResourceExhausted('gemini_maps_grounding', msg);
      return {
        businesses: [],
        providerUsed: 'gemini_maps_grounding',
        sources: [],
        quotaExceeded: true,
        resourceExhausted: true,
        warning: 'Gemini Maps Grounding alcanzó RESOURCE_EXHAUSTED. Se detuvieron las búsquedas.',
        quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      };
    }
    throw err;
  }

  const chunks = groundingResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const mapSources: { title: string; uri: string }[] = [];
  for (const chunk of chunks) {
    const mapsChunk = (chunk as { maps?: { uri?: string; title?: string } }).maps;
    if (mapsChunk?.uri) {
      mapSources.push({
        title: mapsChunk.title || 'Google Maps',
        uri: mapsChunk.uri,
      });
    }
  }

  // Separate Gemini extraction (does not invoke Maps)
  const geminiGate = quotaService.canCall('gemini_api');
  if (!geminiGate.allowed) {
    return {
      businesses: [],
      providerUsed: 'blocked',
      sources: mapSources,
      quotaExceeded: true,
      quotaBlocked: true,
      warning: geminiGate.reason,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  const extraction = await aiClient.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extrae únicamente los negocios reales mencionados en el siguiente texto de Google Maps y enlázalos con las URLs de fuentes cuando coincidan por nombre. Si un campo no aparece explícitamente en el texto, déjalo vacío o nulo. No inventes teléfonos, sitios web ni calificaciones.\n\nTEXTO:\n${groundingResponse.text ?? ''}\n\nFUENTES:\n${JSON.stringify(mapSources)}`,
    config: {
      responseMimeType: 'application/json',
    },
  });
  quotaService.recordCall('gemini_api');

  let parsedList: Array<{
    name?: string;
    address?: string;
    website?: string;
    phone?: string;
    rating?: number;
    reviewCount?: number;
    googleMapsUrl?: string;
    digitalPresence?: string;
  }> = [];

  try {
    const rawJson = JSON.parse((extraction.text ?? '[]').trim());
    parsedList = Array.isArray(rawJson) ? rawJson : Array.isArray(rawJson.businesses) ? rawJson.businesses : [];
  } catch {
    parsedList = [];
  }

  const businesses: Business[] = parsedList
    .filter((b) => Boolean(b.name))
    .slice(0, input.maxResults)
    .map((b, idx) => ({
      id: `gmaps_${Date.now()}_${idx}`,
      name: String(b.name),
      category: input.category,
      city: input.city,
      province: input.province,
      country: input.country,
      neighborhood: input.neighborhood,
      address: b.address || undefined,
      website: b.website || undefined,
      phone: b.phone || undefined,
      rating: typeof b.rating === 'number' ? b.rating : undefined,
      reviewCount: typeof b.reviewCount === 'number' ? b.reviewCount : undefined,
      googleMapsUrl: b.googleMapsUrl || mapSources[idx]?.uri || undefined,
      digitalPresence:
        b.digitalPresence ||
        (b.website
          ? `Sitio web referido: ${b.website}`
          : 'No se encontró evidencia pública de sitio web en el resultado de Maps.'),
      source: 'Gemini Google Maps Grounding',
      queriedAt: nowIso,
      isVerifiedSource: mapSources.length > 0,
    }));

  const usage1 = groundingResponse.usageMetadata;
  const usage2 = extraction.usageMetadata;

  const result: ProspectSearchResult = {
    businesses,
    providerUsed: 'gemini_maps_grounding',
    sources: mapSources,
    fromCache: false,
    tokenUsage: {
      promptTokens: (usage1?.promptTokenCount ?? 0) + (usage2?.promptTokenCount ?? 0),
      outputTokens: (usage1?.candidatesTokenCount ?? 0) + (usage2?.candidatesTokenCount ?? 0),
    },
    quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
  };
  const expiresAtIso = setBoundedCache(searchCache, cacheKey, result);
  result.cacheExpiresAt = expiresAtIso;
  return result;
}

// Source attribution note: Place Details (New) pattern adapted from Google Maps Platform documentation
export async function getPlaceDetailsForQualifiedProspect(
  placeId: string
): Promise<PlaceDetailsResponse> {
  const cleanId = placeId.trim();
  const cached = detailsCache.get(cleanId);
  if (cached && cached.expiresAtMs > Date.now()) {
    quotaService.recordCacheHit('places_details');
    return {
      detail: {
        ...cached.value,
        fromCache: true,
        cacheExpiresAt: cached.expiresAtIso,
      },
      fromCache: true,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  const existingFlight = inFlightDetails.get(cleanId);
  if (existingFlight) {
    return existingFlight;
  }

  const promise = executePlaceDetailsInternal(cleanId).finally(() => {
    inFlightDetails.delete(cleanId);
  });
  inFlightDetails.set(cleanId, promise);
  return promise;
}

async function executePlaceDetailsInternal(placeId: string): Promise<PlaceDetailsResponse> {
  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
  if (!mapsKey || mapsKey.trim().length <= 10) {
    return {
      detail: null,
      warning: 'Google Places API key no configurada en el servidor. No se inventaron detalles.',
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  const quotaGate = quotaService.canCall('places_details');
  if (!quotaGate.allowed) {
    return {
      detail: null,
      quotaExceeded: true,
      quotaBlocked: true,
      warning: quotaGate.reason,
      quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
    };
  }

  const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
  url.searchParams.set('languageCode', 'es');

  const fieldMask = [
    'id',
    'displayName',
    'formattedAddress',
    'websiteUri',
    'nationalPhoneNumber',
    'internationalPhoneNumber',
    'rating',
    'userRatingCount',
    'regularOpeningHours.weekdayDescriptions',
    'editorialSummary',
    'googleMapsUri',
    'googleMapsLinks.directionsUri',
    'googleMapsLinks.reviewsUri',
    'businessStatus',
  ].join(',');

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': mapsKey.trim(),
      'X-Goog-FieldMask': fieldMask,
      'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    if (isResourceExhaustedError(res.status, errText)) {
      quotaService.markResourceExhausted('places_details', errText);
      return {
        detail: null,
        quotaExceeded: true,
        resourceExhausted: true,
        warning:
          'Google Places Details devolvió RESOURCE_EXHAUSTED (429). Se detuvieron las consultas individuales por hoy.',
        quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
      };
    }
    quotaService.recordCall('places_details');
    throw new Error(`Place Details respondió ${res.status}. No se inventaron datos.`);
  }

  quotaService.recordCall('places_details');
  const p = (await res.json()) as PlacesApiNewPlace;

  const detail: PlaceDetailsResult = {
    placeId: p.id || placeId,
    name: p.displayName?.text,
    formattedAddress: p.formattedAddress,
    websiteUri: p.websiteUri,
    nationalPhoneNumber: p.nationalPhoneNumber,
    internationalPhoneNumber: p.internationalPhoneNumber,
    rating: typeof p.rating === 'number' ? p.rating : undefined,
    userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
    regularOpeningHours: p.regularOpeningHours?.weekdayDescriptions,
    editorialSummary: p.editorialSummary?.text,
    googleMapsUri: p.googleMapsUri,
    directionsUri: p.googleMapsLinks?.directionsUri,
    reviewsUri: p.googleMapsLinks?.reviewsUri,
    businessStatus: p.businessStatus,
    fromCache: false,
  };

  const expiresAtIso = setBoundedCache(detailsCache, placeId, detail);
  detail.cacheExpiresAt = expiresAtIso;

  return {
    detail,
    fromCache: false,
    quotaSnapshot: quotaService.getSnapshot(getPlacesCacheStats()),
  };
}
