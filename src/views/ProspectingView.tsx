import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Compass,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import { computeLeadScoreClient, findDuplicateProspect } from '../services/scoring';
import type {
  AssigneeName,
  Business,
  BusinessAnalysis,
  LeadScoreBreakdown,
  PlaceDetailsResult,
} from '../types/domain';
import { INITIAL_CATEGORIES, INITIAL_CITIES } from '../types/domain';

interface AnalyzedCache {
  analysis: BusinessAnalysis;
  scoreBreakdown: LeadScoreBreakdown;
}

const QUALIFIED_STATUSES = new Set([
  'Calificado',
  'Interesado',
  'Reunión coordinada',
  'Presupuesto enviado',
  'Negociación',
  'Ganado',
]);

export const ProspectingView: React.FC = () => {
  const {
    prospects,
    knowledgeDocs,
    campaigns,
    settings,
    quotaStatus,
    setQuotaStatus,
    addProspect,
    addActivity,
    logExecution,
    notify,
  } = useApp();

  const [country, setCountry] = useState(settings.targetCountry || 'Argentina');
  const [province, setProvince] = useState('Santa Fe');
  const [city, setCity] = useState('Rosario');
  const [neighborhood, setNeighborhood] = useState('');
  const [category, setCategory] = useState(INITIAL_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [maxResults, setMaxResults] = useState(Math.min(settings.searchLimit || 20, 20));
  const [productFocus, setProductFocus] = useState(ASTROFORM_PRODUCTS[0].id);
  const [commercialTraits, setCommercialTraits] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [defaultAssignee, setDefaultAssignee] = useState<AssigneeName>('Axel');

  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Business[]>([]);
  const [providerUsed, setProviderUsed] = useState<string>('');
  const [fromCache, setFromCache] = useState(false);
  const [searchSources, setSearchSources] = useState<{ title: string; uri: string }[]>([]);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);
  const [analyzedMap, setAnalyzedMap] = useState<Record<string, AnalyzedCache>>({});
  const [detailsMap, setDetailsMap] = useState<Record<string, PlaceDetailsResult>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  // Debounce, deduplication & AbortController refs (zero automatic calls on React render)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const inFlightSearchSigRef = useRef<string | null>(null);
  const inFlightAnalyzeIdRef = useRef<string | null>(null);
  const inFlightDetailsIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchAbortRef.current?.abort();
      analyzeAbortRef.current?.abort();
      detailsAbortRef.current?.abort();
    };
  }, []);

  const effectiveCategory = customCategory.trim() || category;
  const textSearchQuota = quotaStatus?.apis.places_text_search;
  const detailsQuota = quotaStatus?.apis.places_details;
  const isSearchBlocked =
    Boolean(textSearchQuota?.resourceExhausted) ||
    Boolean(textSearchQuota && textSearchQuota.used >= textSearchQuota.dailyLimit) ||
    Boolean(
      quotaStatus?.enforcePreventiveLimit &&
        textSearchQuota &&
        textSearchQuota.used >= textSearchQuota.preventiveLimit
    );

  const isDetailsBlocked =
    Boolean(detailsQuota?.resourceExhausted) ||
    Boolean(detailsQuota && detailsQuota.used >= detailsQuota.dailyLimit) ||
    Boolean(
      quotaStatus?.enforcePreventiveLimit &&
        detailsQuota &&
        detailsQuota.used >= detailsQuota.preventiveLimit
    );

  const handleCityPresetChange = (cityName: string) => {
    setCity(cityName);
    const preset = INITIAL_CITIES.find((c) => c.city === cityName);
    if (preset) {
      setProvince(preset.province);
      setCountry(preset.country);
    }
  };

  const cancelSearch = () => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
      searchAbortRef.current = null;
    }
    inFlightSearchSigRef.current = null;
    setSearching(false);
    notify('Solicitud de prospección cancelada.', 'info');
  };

  const executeSearchRequest = async (payload: {
    country: string;
    province: string;
    city: string;
    neighborhood: string;
    category: string;
    maxResults: number;
    productFocus: string;
    commercialTraits: string;
  }) => {
    const signature = JSON.stringify(payload);
    if (inFlightSearchSigRef.current === signature) {
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    inFlightSearchSigRef.current = signature;

    setSearching(true);
    setResults([]);
    setSearchSources([]);
    setFromCache(false);

    try {
      const res = await fetch('/api/prospecting/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: signature,
        signal: controller.signal,
      });
      const data = await res.json();
      if (data.quotaSnapshot) {
        setQuotaStatus(data.quotaSnapshot);
      }

      if (res.status === 429 || data.quotaExceeded || data.resourceExhausted || data.quotaBlocked) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error(
          data.warning ||
            data.error ||
            'Cuota de Google Maps alcanzada. No se realizarán más búsquedas ni se inventarán resultados.'
        );
      }
      if (!res.ok) {
        throw new Error(data.error || 'Error realizando búsqueda');
      }

      setResults(data.businesses || []);
      setProviderUsed(data.providerUsed || '');
      setFromCache(Boolean(data.fromCache));
      setSearchSources(data.sources || []);
      if ((data.businesses || []).length === 0) {
        notify('No se encontraron comercios verificables para esa combinación.', 'info');
      } else if (data.fromCache) {
        notify('Resultados reutilizados desde caché temporal de sesión (0 llamadas consumidas).', 'ok');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      notify(err instanceof Error ? err.message : 'Error en prospección', 'error');
    } finally {
      if (searchAbortRef.current === controller) {
        inFlightSearchSigRef.current = null;
        setSearching(false);
      }
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSearchBlocked) {
      notify(
        'Búsqueda detenida: se alcanzó el límite preventivo o la cuota diaria configurada.',
        'error'
      );
      return;
    }
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    const payload = {
      country,
      province,
      city,
      neighborhood,
      category: effectiveCategory,
      maxResults,
      productFocus,
      commercialTraits,
    };
    setSearching(true);
    searchDebounceRef.current = setTimeout(() => {
      searchDebounceRef.current = null;
      executeSearchRequest(payload);
    }, 350);
  };

  // Gemini analysis is strictly separated from Google Maps queries (uses only Search + URL context)
  const handleAnalyzeBusiness = async (biz: Business) => {
    if (inFlightAnalyzeIdRef.current === biz.id) return;
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    inFlightAnalyzeIdRef.current = biz.id;
    setAnalyzingId(biz.id);

    try {
      const res = await fetch('/api/ai/analyze-business', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          business: {
            businessName: biz.name,
            category: biz.category,
            city: biz.city,
            country: biz.country,
            address: biz.address,
            website: biz.website,
            phone: biz.phone,
            rating: biz.rating,
            reviewCount: biz.reviewCount,
            digitalPresence: biz.digitalPresence,
          },
          knowledgeDocs,
          scoringWeights: settings.scoringWeights,
          model: settings.model,
        }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (!res.ok) throw new Error(data.error || 'No se pudo analizar el comercio');

      setAnalyzedMap((prev) => ({
        ...prev,
        [biz.id]: {
          analysis: data.analysis,
          scoreBreakdown: data.scoreBreakdown,
        },
      }));

      if (data.execution) {
        logExecution({
          action: `Análisis Gemini (sin Maps): ${biz.name}`,
          model: data.execution.model,
          promptTokens: data.execution.promptTokens,
          outputTokens: data.execution.outputTokens,
          estimatedCostUsd: data.execution.estimatedCostUsd,
          isEstimatedCost: true,
          status: 'ok',
          durationMs: data.execution.durationMs,
        });
      }
      notify(`Análisis completado para ${biz.name} (0 llamadas a Maps).`, 'ok');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error al analizar negocio', 'error');
    } finally {
      if (analyzeAbortRef.current === controller) {
        inFlightAnalyzeIdRef.current = null;
        setAnalyzingId(null);
      }
    }
  };

  // Place Details allowed ONLY for previously qualified prospects
  const handleFetchPlaceDetails = async (biz: Business, isQualified: boolean, leadScore: number) => {
    if (!biz.placeId) return;
    if (!isQualified) {
      notify(
        'Place Details solo está habilitado para prospectos previamente calificados (score ≥ 60 o estado Calificado).',
        'info'
      );
      return;
    }
    if (isDetailsBlocked) {
      notify('Cuota diaria de Place Details alcanzada. Solicitud detenida.', 'error');
      return;
    }
    if (inFlightDetailsIdRef.current === biz.id) return;

    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;
    inFlightDetailsIdRef.current = biz.id;
    setLoadingDetailsId(biz.id);

    try {
      const res = await fetch('/api/prospecting/place-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          placeId: biz.placeId,
          prospectStatus: 'Calificado',
          leadScore,
        }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (res.status === 429 || data.quotaExceeded || data.resourceExhausted || data.quotaBlocked) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error(data.warning || data.error || 'Cuota de Place Details agotada.');
      }
      if (!res.ok) throw new Error(data.error || 'No se pudieron obtener detalles');
      if (data.detail) {
        setDetailsMap((prev) => ({ ...prev, [biz.id]: data.detail }));
        notify(
          data.fromCache
            ? `Detalles cargados desde caché de sesión para ${biz.name} (0 llamadas).`
            : `Detalles individuales obtenidos para ${biz.name}.`,
          'ok'
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error consultando Place Details', 'error');
    } finally {
      if (detailsAbortRef.current === controller) {
        inFlightDetailsIdRef.current = null;
        setLoadingDetailsId(null);
      }
    }
  };

  const handleSaveToCrm = async (biz: Business) => {
    const analyzed = analyzedMap[biz.id];
    const detail = detailsMap[biz.id];
    const fallbackBreakdown = computeLeadScoreClient(
      {
        category: biz.category,
        website: detail?.websiteUri || biz.website,
        phone: detail?.internationalPhoneNumber || biz.phone,
        address: detail?.formattedAddress || biz.address,
        rating: detail?.rating ?? biz.rating,
        reviewCount: detail?.userRatingCount ?? biz.reviewCount,
        googleMapsUrl: detail?.googleMapsUri || biz.googleMapsUrl,
        recommendedProductId: productFocus,
      },
      settings.scoringWeights
    );

    const scoreBreakdown = analyzed?.scoreBreakdown ?? fallbackBreakdown;
    const extraDetailNotes = detail
      ? [
          detail.editorialSummary ? `Resumen Places: ${detail.editorialSummary}` : '',
          detail.regularOpeningHours?.length
            ? `Horarios: ${detail.regularOpeningHours.join(' | ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : undefined;

    const { prospect, duplicateWarning } = await addProspect({
      placeId: biz.placeId,
      businessName: biz.name,
      category: biz.category,
      city: biz.city,
      country: biz.country,
      province: biz.province,
      neighborhood: biz.neighborhood,
      address: detail?.formattedAddress || biz.address,
      website: detail?.websiteUri || biz.website,
      phone: detail?.internationalPhoneNumber || biz.phone,
      rating: detail?.rating ?? biz.rating,
      reviewCount: detail?.userRatingCount ?? biz.reviewCount,
      googleMapsUrl: detail?.googleMapsUri || biz.googleMapsUrl,
      digitalPresence: biz.digitalPresence,
      source: biz.source,
      queriedAt: biz.queriedAt,
      status: analyzed || scoreBreakdown.total >= 60 ? 'Calificado' : 'Por investigar',
      recommendedProductId: analyzed?.analysis.recommendedProductId || productFocus,
      leadScore: scoreBreakdown.total,
      confidence: analyzed?.analysis.confidence || (biz.isVerifiedSource ? 'media' : 'baja'),
      scoreBreakdown,
      analysis: analyzed?.analysis,
      assignee: defaultAssignee,
      contactAuthorized: false,
      doNotContact: false,
      campaignId: selectedCampaignId || undefined,
      notes: extraDetailNotes,
    });

    await addActivity({
      prospectId: prospect.id,
      type: analyzed ? 'analisis' : 'nota',
      channel: 'interno',
      summary: `Prospecto incorporado desde ${biz.source} (Score ${scoreBreakdown.total}/100).`,
    });

    setSavedIds((prev) => ({ ...prev, [biz.id]: true }));
    if (duplicateWarning) {
      notify(
        `Guardado, pero existe un posible duplicado previo: "${duplicateWarning.businessName}".`,
        'info'
      );
    } else {
      notify(`${biz.name} guardado en el CRM comercial.`, 'ok');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Motor de prospección comercial</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F] mt-0.5">
            Prioriza búsquedas por lote (hasta 20 comercios en 1 llamada) y caché temporal de sesión
            para cuidar la cuota diaria.
          </p>
        </div>

        {/* Independent Search Quota Indicator */}
        {textSearchQuota && (
          <div className="px-3.5 py-2 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] text-xs space-y-1 min-w-[240px]">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-[#52605D] dark:text-[#93A39F]">
                Cuota diaria Places Search
              </span>
              <span className="font-mono tabular-nums font-semibold">
                {textSearchQuota.used}/{textSearchQuota.dailyLimit}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#E3EBE8] dark:bg-[#1F2B28] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  textSearchQuota.alertLevel === 'exhausted_100'
                    ? 'bg-red-500'
                    : textSearchQuota.alertLevel === 'warning_90'
                      ? 'bg-orange-500'
                      : textSearchQuota.alertLevel === 'warning_70'
                        ? 'bg-amber-500'
                        : 'bg-[#10B981]'
                }`}
                style={{ width: `${Math.min(100, textSearchQuota.percentUsed)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#52605D] dark:text-[#93A39F]">
              <span>
                Límite preventivo: {textSearchQuota.preventiveLimit}{' '}
                {quotaStatus?.enforcePreventiveLimit ? '(activo)' : '(aviso)'}
              </span>
              <span>Caché hoy: {textSearchQuota.cacheHitsToday}</span>
            </div>
          </div>
        )}
      </div>

      {/* Quota Threshold Alerts (70%, 90%, 100%) */}
      {textSearchQuota && textSearchQuota.alertLevel !== 'ok' && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            textSearchQuota.alertLevel === 'exhausted_100'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
              : textSearchQuota.alertLevel === 'warning_90'
                ? 'bg-orange-50 dark:bg-orange-950/40 border-orange-200 dark:border-orange-800 text-orange-900 dark:text-orange-100'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100'
          }`}
        >
          {textSearchQuota.alertLevel === 'exhausted_100' ? (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <div>
            {textSearchQuota.alertLevel === 'exhausted_100' ? (
              <>
                <strong>Cuota diaria al 100% / RESOURCE_EXHAUSTED:</strong> Las solicitudes a Google
                Places Search están detenidas por hoy. Podés seguir analizando con Gemini los
                prospectos ya guardados o revisar tu CRM sin inventar resultados.
              </>
            ) : textSearchQuota.alertLevel === 'warning_90' ? (
              <>
                <strong>Alerta 90% (límite preventivo):</strong> Consumo en {textSearchQuota.used}/
                {textSearchQuota.dailyLimit}.{' '}
                {quotaStatus?.enforcePreventiveLimit
                  ? 'Las nuevas búsquedas en vivo están pausadas preventivamente (se reutilizan consultas en caché de sesión).'
                  : 'Estás operando por encima del umbral preventivo recomendado.'}
              </>
            ) : (
              <>
                <strong>Alerta 70% de cuota diaria:</strong> Consumo en {textSearchQuota.used}/
                {textSearchQuota.dailyLimit}. Priorizá búsquedas de 20 comercios por consulta y
                evitá repetir filtros similares.
              </>
            )}
          </div>
        </div>
      )}

      {/* Search Filters Form */}
      <form
        onSubmit={handleSearch}
        className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Ciudad sugerida
            </label>
            <select
              value={INITIAL_CITIES.some((c) => c.city === city) ? city : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') handleCityPresetChange(e.target.value);
              }}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              {INITIAL_CITIES.map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city} ({c.country})
                </option>
              ))}
              <option value="__custom__">Otra ciudad...</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Ciudad exacta
            </label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Provincia / Región
            </label>
            <input
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              País
            </label>
            <input
              type="text"
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Barrio o zona (opcional)
            </label>
            <input
              type="text"
              placeholder="Ej. Centro, Nueva Córdoba, Palermo"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Rubro comercial
            </label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setCustomCategory('');
              }}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              {INITIAL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Rubro personalizado (opcional)
            </label>
            <input
              type="text"
              placeholder="Sobrescribe el selector de rubro"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Producto Astroform a ofrecer
            </label>
            <select
              value={productFocus}
              onChange={(e) => setProductFocus(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              {ASTROFORM_PRODUCTS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Negocios por solicitud (rec. 20)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={maxResults}
              onChange={(e) => setMaxResults(Math.min(20, Math.max(1, Number(e.target.value))))}
              className="w-full px-3 py-2 rounded-lg text-sm font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Responsable por defecto
            </label>
            <select
              value={defaultAssignee}
              onChange={(e) => setDefaultAssignee(e.target.value as AssigneeName)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              <option value="Axel">Axel</option>
              <option value="Cintia">Cintia</option>
              <option value="Sin asignar">Sin asignar</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Asociar a campaña (opcional)
            </label>
            <select
              value={selectedCampaignId}
              onChange={(e) => setSelectedCampaignId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              <option value="">Sin campaña</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Características buscadas
            </label>
            <input
              type="text"
              placeholder="Ej. sin web visible, alta calificación"
              value={commercialTraits}
              onChange={(e) => setCommercialTraits(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-[#52605D] dark:text-[#93A39F] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>
              1 solicitud = hasta {maxResults} comercios · Caché temporal de sesión (15 min) según
              políticas de Google Maps Platform.
            </span>
          </span>

          <div className="flex items-center gap-2">
            {searching && (
              <button
                type="button"
                onClick={cancelSearch}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E] hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            )}
            <button
              type="submit"
              disabled={searching || isSearchBlocked}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 disabled:opacity-50"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>
                {isSearchBlocked
                  ? 'Cuota alcanzada'
                  : searching
                    ? 'Buscando comercios...'
                    : 'Buscar lote de prospectos'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Results List */}
      {results.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605D] dark:text-[#93A39F]">
            <span>
              Mostrando <strong className="text-[#101514] dark:text-[#F1F6F4]">{results.length}</strong>{' '}
              comercios · Fuente:{' '}
              {providerUsed === 'google_places_api'
                ? 'Google Places API (New)'
                : 'Gemini Google Maps Grounding'}
              {fromCache ? ' · Reutilizado de caché temporal (0 llamadas)' : ' · 1 llamada consumida'}
            </span>
          </div>

          <div className="space-y-3">
            {results.map((biz) => {
              const analyzed = analyzedMap[biz.id];
              const detail = detailsMap[biz.id];
              const existingMatch = findDuplicateProspect(prospects, {
                businessName: biz.name,
                city: biz.city,
                phone: biz.phone,
              });
              const isDup = Boolean(existingMatch);
              const isSaved = savedIds[biz.id];

              const quickScore = computeLeadScoreClient(
                {
                  category: biz.category,
                  website: biz.website,
                  phone: biz.phone,
                  address: biz.address,
                  rating: biz.rating,
                  reviewCount: biz.reviewCount,
                  googleMapsUrl: biz.googleMapsUrl,
                  recommendedProductId: productFocus,
                },
                settings.scoringWeights
              );

              const currentScore = analyzed?.scoreBreakdown.total ?? quickScore.total;
              const isQualified =
                Boolean(analyzed && analyzed.scoreBreakdown.total >= 60) ||
                Boolean(
                  existingMatch &&
                    (QUALIFIED_STATUSES.has(existingMatch.status) || existingMatch.leadScore >= 60)
                );

              return (
                <article
                  key={biz.id}
                  className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-[#101514] dark:text-[#F1F6F4]">
                          {biz.name}
                        </h3>
                        <span className="text-xs font-mono text-[#52605D] dark:text-[#B5F5D8]">
                          Score: {currentScore}/100
                        </span>
                        {isDup && (
                          <span className="text-xs text-amber-700 dark:text-amber-300 font-medium">
                            · Ya registrado en CRM
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#52605D] dark:text-[#93A39F] flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>{biz.category}</span>
                        <span>·</span>
                        <span>
                          {biz.city}, {biz.country}
                        </span>
                        {biz.rating !== undefined && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Star className="w-3.5 h-3.5 text-amber-500" />
                              {biz.rating} ({biz.reviewCount ?? 0} reseñas)
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>Consultado: {new Date(biz.queriedAt).toLocaleDateString('es-AR')}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAnalyzeBusiness(biz)}
                        disabled={analyzingId === biz.id}
                        title="Analiza presencia web con Gemini Search sin consumir cuota de Google Maps"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] transition-colors disabled:opacity-60"
                      >
                        {analyzingId === biz.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>{analyzed ? 'Reanalizar (Gemini)' : 'Analizar con Gemini'}</span>
                      </button>

                      {biz.placeId && (
                        <button
                          type="button"
                          onClick={() => handleFetchPlaceDetails(biz, isQualified, currentScore)}
                          disabled={!isQualified || loadingDetailsId === biz.id || isDetailsBlocked}
                          title={
                            isQualified
                              ? 'Solicita horarios y resumen editorial vía Place Details (1 llamada)'
                              : 'Disponible solo tras calificar con Gemini (score ≥ 60)'
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#F8FBFA] dark:hover:bg-[#18211F] transition-colors disabled:opacity-45"
                        >
                          {loadingDetailsId === biz.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>{detail ? 'Detalles cargados' : 'Detalles (calificado)'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSaveToCrm(biz)}
                        disabled={isSaved}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 disabled:opacity-60"
                      >
                        {isSaved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{isSaved ? 'Guardado en CRM' : 'Guardar en CRM'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Verified Public Data Row */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="flex items-start gap-2 text-[#52605D] dark:text-[#93A39F]">
                      <MapPin className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {detail?.formattedAddress || biz.address || 'Dirección no informada en la fuente'}
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-[#52605D] dark:text-[#93A39F]">
                      <Phone className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="font-mono">
                        {detail?.internationalPhoneNumber ||
                          biz.phone ||
                          'Teléfono comercial no disponible públicamente'}
                      </span>
                    </div>
                    <div className="flex items-start gap-2 text-[#52605D] dark:text-[#93A39F]">
                      <Globe className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0 truncate">
                        {detail?.websiteUri || biz.website ? (
                          <a
                            href={detail?.websiteUri || biz.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline hover:text-[#101514] dark:hover:text-[#F1F6F4]"
                          >
                            {detail?.websiteUri || biz.website}
                          </a>
                        ) : (
                          <span>No se encontró evidencia pública de sitio web</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Enriched Place Details (only when requested on qualified prospect) */}
                  {detail && (
                    <div className="p-3.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E] text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span>Detalles individuales (Places Details)</span>
                        <span className="font-normal text-[#52605D] dark:text-[#93A39F]">
                          {detail.fromCache ? 'Caché temporal de sesión' : 'Consulta en vivo'}
                        </span>
                      </div>
                      {detail.editorialSummary && (
                        <p className="text-[#52605D] dark:text-[#93A39F]">{detail.editorialSummary}</p>
                      )}
                      {detail.regularOpeningHours && detail.regularOpeningHours.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[#52605D] dark:text-[#93A39F]">
                          {detail.regularOpeningHours.map((line, i) => (
                            <div key={i}>{line}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605D] dark:text-[#93A39F]">
                    <span>{biz.digitalPresence}</span>
                    <div className="flex items-center gap-3">
                      {!isQualified && biz.placeId && (
                        <span className="text-[11px]">
                          Detalles individuales bloqueados hasta calificar (ahorro de cuota).
                        </span>
                      )}
                      {(detail?.googleMapsUri || biz.googleMapsUrl) && (
                        <a
                          href={detail?.googleMapsUri || biz.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 underline text-[#101514] dark:text-[#B5F5D8]"
                        >
                          <span>Ver ficha en Google Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Gemini Intelligent Analysis & Explainable Score */}
                  {analyzed && (
                    <div className="pt-4 border-t border-[#E3EBE8] dark:border-[#1F2B28] space-y-4">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div className="lg:col-span-2 space-y-3 text-sm">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-display font-semibold">
                              Producto recomendado: {analyzed.analysis.recommendedProductName}
                            </span>
                            <span className="text-xs text-[#52605D] dark:text-[#93A39F]">
                              · Confianza: <strong>{analyzed.analysis.confidence}</strong> · Analizado
                              con Gemini Search (sin consumo de Maps)
                            </span>
                          </div>

                          <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
                            {analyzed.analysis.websiteQualityAssessment}
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <div className="font-semibold mb-1">Hechos verificados</div>
                              <ul className="list-disc pl-4 space-y-1 text-[#52605D] dark:text-[#93A39F]">
                                {analyzed.analysis.verifiedFacts.map((f, i) => (
                                  <li key={i}>{f}</li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <div className="font-semibold mb-1">Necesidades inferidas</div>
                              <ul className="list-disc pl-4 space-y-1 text-[#52605D] dark:text-[#93A39F]">
                                {analyzed.analysis.inferredNeeds.map((n, i) => (
                                  <li key={i}>{n}</li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <div className="text-xs">
                            <span className="font-semibold">Argumento comercial sugerido: </span>
                            <span className="text-[#52605D] dark:text-[#93A39F]">
                              {analyzed.analysis.salesArgument}
                            </span>
                          </div>

                          {analyzed.analysis.unknownOrUnverified.length > 0 && (
                            <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                              <span className="font-semibold">Datos no verificados: </span>
                              {analyzed.analysis.unknownOrUnverified.join(' · ')}
                            </div>
                          )}

                          {analyzed.analysis.sources.length > 0 && (
                            <div className="text-xs">
                              <span className="font-semibold">Fuentes consultadas: </span>
                              <span className="inline-flex flex-wrap gap-2">
                                {analyzed.analysis.sources.slice(0, 4).map((s, i) => (
                                  <a
                                    key={i}
                                    href={s.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline text-[#52605D] dark:text-[#B5F5D8]"
                                  >
                                    {s.title}
                                  </a>
                                ))}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Explainable Lead Score Breakdown */}
                        <div className="p-3.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E] space-y-2.5">
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs font-medium text-[#52605D] dark:text-[#93A39F]">
                              Lead Score (heurística)
                            </span>
                            <span className="font-mono tabular-nums text-lg font-bold">
                              {analyzed.scoreBreakdown.total}/100
                            </span>
                          </div>
                          <div className="text-xs font-medium capitalize text-emerald-700 dark:text-[#B5F5D8]">
                            {analyzed.scoreBreakdown.priorityTier}
                          </div>
                          <div className="space-y-1.5 text-xs">
                            {[
                              { label: 'Compatibilidad', item: analyzed.scoreBreakdown.productFit },
                              { label: 'Necesidad digital', item: analyzed.scoreBreakdown.digitalNeed },
                              { label: 'Actividad comercial', item: analyzed.scoreBreakdown.commercialActivity },
                              { label: 'Calidad info', item: analyzed.scoreBreakdown.infoQuality },
                              { label: 'Canal de contacto', item: analyzed.scoreBreakdown.contactChannel },
                            ].map((row) => (
                              <div key={row.label} className="flex items-center justify-between gap-2">
                                <span className="text-[#52605D] dark:text-[#93A39F]">{row.label}</span>
                                <span className="font-mono tabular-nums">
                                  {row.item.score}/{row.item.max}
                                </span>
                              </div>
                            ))}
                          </div>
                          <p className="text-[11px] text-[#52605D] dark:text-[#93A39F] pt-1 border-t border-[#E3EBE8] dark:border-[#1F2B28]">
                            {analyzed.scoreBreakdown.isHeuristicNote}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {searchSources.length > 0 && (
            <div className="p-4 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] text-xs space-y-1.5">
              <div className="font-semibold">Enlaces de Google Maps consultados</div>
              <div className="flex flex-wrap gap-3">
                {searchSources.map((src, idx) => (
                  <a
                    key={idx}
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#52605D] dark:text-[#B5F5D8]"
                  >
                    {src.title}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!searching && results.length === 0 && (
        <div className="p-8 rounded-xl border border-dashed border-[#E3EBE8] dark:border-[#1F2B28] text-center text-sm text-[#52605D] dark:text-[#93A39F]">
          <Compass className="w-6 h-6 mx-auto mb-2 opacity-60" />
          Configurá ciudad, rubro y producto arriba para relevar hasta 20 negocios reales en una
          sola llamada.
        </div>
      )}
    </div>
  );
};
