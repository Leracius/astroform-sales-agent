import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Compass,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OnboardingPanel } from '../components/OnboardingPanel';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import type { ApiQuotaEntry, ApiQuotaId } from '../types/domain';

const currencyFormatter = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

export const DashboardView: React.FC = () => {
  const {
    metrics,
    prospects,
    activities,
    settings,
    quotaStatus,
    setQuotaStatus,
    refreshQuotaStatus,
    updateQuotaConfig,
    setActiveSection,
    setSelectedProspectId,
    logExecution,
    notify,
  } = useApp();

  const [aiRecs, setAiRecs] = useState<string[]>([]);
  const [priorityCategory, setPriorityCategory] = useState<string>('');
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [preventiveInput, setPreventiveInput] = useState<number>(
    quotaStatus?.preventiveLimitMaps ?? 90
  );
  const [enforcePreventive, setEnforcePreventive] = useState<boolean>(
    quotaStatus?.enforcePreventiveLimit ?? true
  );
  const [savingQuotaCfg, setSavingQuotaCfg] = useState(false);
  const recsAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (quotaStatus) {
      setPreventiveInput(quotaStatus.preventiveLimitMaps);
      setEnforcePreventive(quotaStatus.enforcePreventiveLimit);
    }
  }, [quotaStatus?.preventiveLimitMaps, quotaStatus?.enforcePreventiveLimit]);

  useEffect(() => {
    return () => {
      recsAbortRef.current?.abort();
    };
  }, []);

  const funnelData = useMemo(
    () => [
      { etapa: 'Investigados', cantidad: metrics.researchedCount },
      { etapa: 'Calificados', cantidad: metrics.qualifiedCount },
      { etapa: 'Contactados', cantidad: metrics.contactedCount },
      { etapa: 'Respondieron', cantidad: metrics.repliedCount },
      { etapa: 'Interesados', cantidad: metrics.interestedCount },
      { etapa: 'Reuniones', cantidad: metrics.meetingsCount },
      { etapa: 'Presupuestos', cantidad: metrics.quotesSentCount },
      { etapa: 'Ganados', cantidad: metrics.wonCount },
    ],
    [metrics]
  );

  const byCategoryData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of prospects) {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([rubro, cantidad]) => ({ rubro, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 7);
  }, [prospects]);

  const byProductData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of prospects) {
      const prod =
        ASTROFORM_PRODUCTS.find((pr) => pr.id === p.recommendedProductId)?.name || 'Sin asignar';
      counts.set(prod, (counts.get(prod) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([producto, cantidad]) => ({ producto, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [prospects]);

  const weeklyActivityData = useMemo(() => {
    const dayCounts = new Map<string, { dia: string; registros: number; interacciones: number }>();
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
      dayCounts.set(key, { dia: label, registros: 0, interacciones: 0 });
    }
    for (const p of prospects) {
      const key = (p.createdAt || '').slice(0, 10);
      const entry = dayCounts.get(key);
      if (entry) entry.registros += 1;
    }
    for (const a of activities) {
      const key = (a.createdAt || '').slice(0, 10);
      const entry = dayCounts.get(key);
      if (entry) entry.interacciones += 1;
    }
    return Array.from(dayCounts.values());
  }, [prospects, activities]);

  const topOpportunities = useMemo(
    () =>
      [...prospects]
        .filter((p) => !p.doNotContact && p.status !== 'Perdido' && p.status !== 'Ganado')
        .sort((a, b) => b.leadScore - a.leadScore)
        .slice(0, 5),
    [prospects]
  );

  const handleGenerateRecommendations = async () => {
    if (loadingRecs) return;
    recsAbortRef.current?.abort();
    const controller = new AbortController();
    recsAbortRef.current = controller;
    setLoadingRecs(true);
    try {
      const res = await fetch('/api/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ metrics, prospects, model: settings.model }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron generar recomendaciones');
      }
      setAiRecs(data.recommendations || []);
      setPriorityCategory(data.priorityCategory || '');
      if (data.execution) {
        logExecution({
          action: 'Recomendaciones estratégicas del Dashboard',
          model: data.execution.model,
          promptTokens: data.execution.promptTokens,
          outputTokens: data.execution.outputTokens,
          estimatedCostUsd: data.execution.estimatedCostUsd,
          isEstimatedCost: true,
          status: 'ok',
          durationMs: data.execution.durationMs,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error al consultar Gemini', 'error');
    } finally {
      if (recsAbortRef.current === controller) {
        setLoadingRecs(false);
      }
    }
  };

  const handleSavePreventiveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuotaCfg(true);
    try {
      await updateQuotaConfig({
        preventiveLimitMaps: Math.max(10, Math.min(100, Number(preventiveInput) || 90)),
        enforcePreventiveLimit: enforcePreventive,
      });
    } finally {
      setSavingQuotaCfg(false);
    }
  };

  const quotaEntries: ApiQuotaEntry[] = useMemo(() => {
    if (!quotaStatus) return [];
    const order: ApiQuotaId[] = [
      'places_text_search',
      'places_details',
      'gemini_maps_grounding',
      'gemini_api',
    ];
    return order.map((id) => quotaStatus.apis[id]).filter(Boolean);
  }, [quotaStatus]);

  const highestQuotaAlert = useMemo(() => {
    if (quotaEntries.length === 0) return null;
    const exhausted = quotaEntries.find((q) => q.alertLevel === 'exhausted_100' || q.resourceExhausted);
    if (exhausted) return { level: 'exhausted_100' as const, entry: exhausted };
    const warn90 = quotaEntries.find((q) => q.alertLevel === 'warning_90');
    if (warn90) return { level: 'warning_90' as const, entry: warn90 };
    const warn70 = quotaEntries.find((q) => q.alertLevel === 'warning_70');
    if (warn70) return { level: 'warning_70' as const, entry: warn70 };
    return null;
  }, [quotaEntries]);

  const kpiCards = [
    { label: 'Negocios investigados', value: metrics.researchedCount },
    { label: 'Prospectos calificados', value: metrics.qualifiedCount },
    { label: 'Prospectos contactados', value: metrics.contactedCount },
    { label: 'Respuestas recibidas', value: metrics.repliedCount },
    { label: 'Interesados', value: metrics.interestedCount },
    { label: 'Reuniones coordinadas', value: metrics.meetingsCount },
    { label: 'Presupuestos enviados', value: metrics.quotesSentCount },
    { label: 'Ventas cerradas', value: metrics.wonCount },
    { label: 'Facturación registrada', value: currencyFormatter.format(metrics.totalRevenue) },
    { label: 'Tasa de respuesta', value: `${metrics.responseRate}%` },
    { label: 'Tasa de conversión', value: `${metrics.conversionRate}%` },
    { label: 'Pipeline abierto estimado', value: currencyFormatter.format(metrics.openPipelineValue) },
  ];

  return (
    <div className="space-y-6">
      <OnboardingPanel />

      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#101514] dark:text-[#F1F6F4]">
            Resumen comercial en tiempo real
          </h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F] mt-0.5">
            Métricas calculadas exclusivamente sobre los registros reales guardados en tu CRM.
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerateRecommendations}
          disabled={loadingRecs}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] transition-colors disabled:opacity-60"
        >
          {loadingRecs ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>Analizar recomendaciones con Gemini</span>
        </button>
      </div>

      {/* 12 KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
          >
            <div className="text-xs text-[#52605D] dark:text-[#93A39F] truncate">{kpi.label}</div>
            <div className="mt-1.5 font-mono tabular-nums text-xl font-semibold text-[#101514] dark:text-[#F1F6F4]">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Gemini Strategic Recommendations */}
      {aiRecs.length > 0 && (
        <section className="p-5 rounded-xl border border-[#B5F5D8] dark:border-[#2A5344] bg-[#E5FAF2]/60 dark:bg-[#132821]/60 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#101514] dark:text-[#F1F6F4]">
              Recomendaciones estratégicas de Gemini
            </h3>
            {priorityCategory && (
              <span className="text-xs text-[#52605D] dark:text-[#B5F5D8]">
                Rubro sugerido a priorizar · {priorityCategory}
              </span>
            )}
          </div>
          <ul className="space-y-1.5 text-sm text-[#101514] dark:text-[#F1F6F4]">
            {aiRecs.map((rec, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-mono text-xs text-[#52605D] dark:text-[#B5F5D8] mt-0.5">
                  0{idx + 1}.
                </span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Demo Key & API Quota Consumption Monitoring */}
      {quotaStatus && (
        <section className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#101514] dark:text-[#F1F6F4]">
                Monitoreo de cuota y consumo diario por API
              </h3>
              <p className="text-xs text-[#52605D] dark:text-[#93A39F] mt-0.5">
                Contadores diarios independientes ({quotaStatus.dateKey}) optimizados para Google
                Maps Demo Key (100 llamadas/día) con caché temporal de sesión y detención
                preventiva.
              </p>
            </div>
            <button
              type="button"
              onClick={refreshQuotaStatus}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#F8FBFA] dark:hover:bg-[#18211F]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Actualizar contadores</span>
            </button>
          </div>

          {highestQuotaAlert && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                highestQuotaAlert.level === 'exhausted_100'
                  ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-900 text-red-900 dark:text-red-200'
                  : highestQuotaAlert.level === 'warning_90'
                    ? 'bg-orange-50 dark:bg-orange-950/35 border-orange-200 dark:border-orange-900 text-orange-900 dark:text-orange-200'
                    : 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
              }`}
            >
              {highestQuotaAlert.level === 'exhausted_100' ? (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <strong>
                  {highestQuotaAlert.level === 'exhausted_100'
                    ? '100% Cuota agotada o límite preventivo alcanzado'
                    : highestQuotaAlert.level === 'warning_90'
                      ? 'Alerta 90%: Cerca del límite preventivo diario'
                      : 'Alerta 70%: Consumo diario elevado'}
                </strong>{' '}
                — {highestQuotaAlert.entry.label} ({highestQuotaAlert.entry.used}/
                {highestQuotaAlert.entry.dailyLimit} llamadas).
                {highestQuotaAlert.entry.resourceExhausted &&
                  ' Se recibió RESOURCE_EXHAUSTED (429): solicitudes detenidas sin reintentos ni datos inventados.'}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {quotaEntries.map((entry) => {
              const barColor =
                entry.alertLevel === 'exhausted_100' || entry.resourceExhausted
                  ? 'bg-red-500'
                  : entry.alertLevel === 'warning_90'
                    ? 'bg-orange-500'
                    : entry.alertLevel === 'warning_70'
                      ? 'bg-amber-500'
                      : 'bg-[#10B981]';
              const statusLabel = entry.resourceExhausted
                ? 'RESOURCE_EXHAUSTED'
                : entry.alertLevel === 'exhausted_100'
                  ? 'Límite alcanzado (100%)'
                  : entry.alertLevel === 'warning_90'
                    ? 'Alerta preventiva (90%+)'
                    : entry.alertLevel === 'warning_70'
                      ? 'Alerta consumo (70%+)'
                      : 'Operativo';
              const preventivePct = Math.min(
                100,
                Math.round((entry.preventiveLimit / entry.dailyLimit) * 100)
              );

              return (
                <div
                  key={entry.id}
                  className="p-3.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#101514] dark:text-[#F1F6F4]">
                        {entry.label}
                      </div>
                      <div className="text-[11px] text-[#52605D] dark:text-[#93A39F]">
                        {entry.provider}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#101514] dark:text-[#B5F5D8]">
                      {entry.used}/{entry.dailyLimit}
                    </span>
                  </div>

                  <div className="relative h-2 rounded-full bg-[#E3EBE8] dark:bg-[#1F2B28] overflow-hidden">
                    <div
                      className={`h-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, entry.percentUsed)}%` }}
                    />
                    {entry.id !== 'gemini_api' && (
                      <div
                        title={`Límite preventivo: ${entry.preventiveLimit}`}
                        className="absolute top-0 bottom-0 w-0.5 bg-[#101514]/50 dark:bg-white/60"
                        style={{ left: `${preventivePct}%` }}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className={
                        entry.alertLevel === 'exhausted_100' || entry.resourceExhausted
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : entry.alertLevel === 'warning_90'
                            ? 'text-orange-600 dark:text-orange-400 font-medium'
                            : entry.alertLevel === 'warning_70'
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : 'text-[#52605D] dark:text-[#93A39F]'
                      }
                    >
                      {statusLabel}
                    </span>
                    <span className="font-mono tabular-nums text-[#52605D] dark:text-[#93A39F]">
                      {entry.percentUsed}%
                    </span>
                  </div>

                  <div className="pt-1 border-t border-[#E3EBE8] dark:border-[#1F2B28] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#52605D] dark:text-[#93A39F]">
                    <span>Caché: {entry.cacheHitsToday}</span>
                    <span>Bloq.: {entry.blockedToday}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSavePreventiveLimit}
            className="pt-3 border-t border-[#E3EBE8] dark:border-[#1F2B28] flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2">
                <span className="text-[#52605D] dark:text-[#93A39F]">
                  Límite preventivo Maps (llamadas/día):
                </span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={preventiveInput}
                  onChange={(e) => setPreventiveInput(Number(e.target.value))}
                  className="w-20 px-2.5 py-1 rounded-md font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforcePreventive}
                  onChange={(e) => setEnforcePreventive(e.target.checked)}
                />
                <span>Detener solicitudes al alcanzar el límite preventivo</span>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[11px] text-[#52605D] dark:text-[#93A39F] font-mono">
                Sesión caché: {quotaStatus.cacheStats.searchCacheEntries} búsquedas ·{' '}
                {quotaStatus.cacheStats.detailsCacheEntries} detalles
              </span>
              <button
                type="submit"
                disabled={savingQuotaCfg}
                className="px-3.5 py-1.5 rounded-lg font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 disabled:opacity-60"
              >
                {savingQuotaCfg ? 'Guardando...' : 'Aplicar límite'}
              </button>
            </div>
          </form>
        </section>
      )}

      {prospects.length === 0 ? (
        <div className="p-10 rounded-xl border border-dashed border-[#E3EBE8] dark:border-[#1F2B28] text-center space-y-3">
          <h3 className="font-display text-base font-semibold text-[#101514] dark:text-[#F1F6F4]">
            Todavía no hay prospectos registrados
          </h3>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F] max-w-md mx-auto">
            Iniciá una búsqueda real de negocios en Google Places / Maps o consultá al agente de
            Gemini para comenzar a poblar el embudo comercial.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveSection('prospeccion')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#B5F5D8] text-[#101514]"
            >
              <Compass className="w-4 h-4" />
              <span>Buscar comercios</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Row 1 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-4">Embudo comercial</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnelData} layout="vertical" margin={{ left: 20, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis dataKey="etapa" type="category" width={92} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="cantidad" fill="#34D399" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-4">
                Actividad semanal (últimos 7 días)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyActivityData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="dia" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="registros" name="Prospectos sumados" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="interacciones"
                      name="Interacciones"
                      fill="#B5F5D8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Charts Row 2 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-4">
                Distribución por rubro
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byCategoryData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="rubro" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="cantidad" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-4">
                Oportunidades por producto de Astroform
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byProductData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="producto" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="cantidad" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom Split: Ranking & Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-sm font-semibold">
                  Ranking de mejores oportunidades
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('crm')}
                  className="text-xs font-medium text-[#52605D] dark:text-[#B5F5D8] hover:underline"
                >
                  Ver todo en CRM
                </button>
              </div>
              {topOpportunities.length === 0 ? (
                <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
                  No hay oportunidades abiertas activas.
                </p>
              ) : (
                <div className="divide-y divide-[#E3EBE8] dark:divide-[#1F2B28]">
                  {topOpportunities.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProspectId(p.id);
                        setActiveSection('crm');
                      }}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FBFA] dark:hover:bg-[#18211F] px-2 -mx-2 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{p.businessName}</div>
                        <div className="text-xs text-[#52605D] dark:text-[#93A39F] truncate">
                          {p.category} · {p.city} · {p.status}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums text-sm font-semibold">
                          {p.leadScore}/100
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-[#52605D]" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-3">Actividad reciente</h3>
              {activities.length === 0 ? (
                <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
                  Las notas, análisis y confirmaciones de WhatsApp registradas sobre tus prospectos
                  aparecerán aquí.
                </p>
              ) : (
                <div className="divide-y divide-[#E3EBE8] dark:divide-[#1F2B28]">
                  {activities.slice(0, 6).map((act) => (
                    <div key={act.id} className="py-2.5">
                      <div className="text-sm text-[#101514] dark:text-[#F1F6F4]">{act.summary}</div>
                      <div className="text-xs text-[#52605D] dark:text-[#93A39F] mt-0.5 font-mono">
                        {act.channel} · {new Date(act.createdAt).toLocaleString('es-AR')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
