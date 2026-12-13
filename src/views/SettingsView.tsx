import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Save, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import type { OperationMode } from '../types/domain';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    quotaStatus,
    updateQuotaConfig,
    integrations,
    refreshIntegrations,
    reopenOnboarding,
    notify,
  } = useApp();

  const [model, setModel] = useState(settings.model);
  const [tone, setTone] = useState(settings.tone);
  const [language, setLanguage] = useState(settings.language);
  const [targetCountry, setTargetCountry] = useState(settings.targetCountry);
  const [operationMode, setOperationMode] = useState<OperationMode>(settings.operationMode);
  const [searchLimit, setSearchLimit] = useState(settings.searchLimit);
  const [monthlyApiBudgetUsd, setMonthlyApiBudgetUsd] = useState(settings.monthlyApiBudgetUsd);
  const [priorityProducts, setPriorityProducts] = useState<string[]>(settings.priorityProducts);
  const [weights, setWeights] = useState(settings.scoringWeights);
  const [preventiveLimitMaps, setPreventiveLimitMaps] = useState<number>(
    quotaStatus?.preventiveLimitMaps ?? 90
  );
  const [enforcePreventiveLimit, setEnforcePreventiveLimit] = useState<boolean>(
    quotaStatus?.enforcePreventiveLimit ?? true
  );

  const [testingN8n, setTestingN8n] = useState(false);

  useEffect(() => {
    if (quotaStatus) {
      setPreventiveLimitMaps(quotaStatus.preventiveLimitMaps);
      setEnforcePreventiveLimit(quotaStatus.enforcePreventiveLimit);
    }
  }, [quotaStatus?.preventiveLimitMaps, quotaStatus?.enforcePreventiveLimit]);

  const weightsTotal =
    weights.productFit +
    weights.digitalNeed +
    weights.commercialActivity +
    weights.infoQuality +
    weights.contactChannel;

  const toggleProduct = (id: string) => {
    setPriorityProducts((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({
      model,
      tone,
      language,
      targetCountry,
      operationMode,
      searchLimit,
      monthlyApiBudgetUsd,
      priorityProducts,
      scoringWeights: weights,
    });
    await updateQuotaConfig({
      preventiveLimitMaps: Math.max(10, Math.min(100, Number(preventiveLimitMaps) || 90)),
      enforcePreventiveLimit,
    });
  };

  const handleTestN8n = async () => {
    setTestingN8n(true);
    try {
      const res = await fetch('/api/integrations/n8n/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'connection_test', payload: { source: 'astroform' } }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'n8n pendiente de configuración.', 'info');
      } else {
        notify('Webhook de n8n ejecutado correctamente.', 'ok');
      }
    } catch {
      notify('No se pudo conectar con el webhook de n8n.', 'error');
    } finally {
      setTestingN8n(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Configuración del agente e integraciones</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
            Ajustá modelo, modo de operación, pesos de scoring y revisá el estado real de cada
            conector.
          </p>
        </div>
        <button
          type="button"
          onClick={reopenOnboarding}
          className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28]"
        >
          Ver guía inicial
        </button>
      </div>

      {/* Agent & Scoring Form */}
      <form
        onSubmit={handleSave}
        className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Modelo Gemini
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value as typeof model)}
              className="w-full px-3 py-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Recomendado)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Ultra económico)</option>
              <option value="gemini-4-neon">Gemini 4 Neon (Razonamiento avanzado · clave paga)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Modo de operación
            </label>
            <select
              value={operationMode}
              onChange={(e) => setOperationMode(e.target.value as OperationMode)}
              className="w-full px-3 py-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            >
              <option value="manual">Manual (solo responde y sugiere)</option>
              <option value="asistido">Asistido (propone acciones con confirmación)</option>
              <option value="investigacion_automatica">
                Investigación automática (sin envíos externos)
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              País objetivo
            </label>
            <input
              type="text"
              value={targetCountry}
              onChange={(e) => setTargetCountry(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Tono comercial
            </label>
            <input
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Resultados por lote en Places (máx. 20 en 1 llamada)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={searchLimit}
              onChange={(e) => setSearchLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Límite preventivo diario Google Maps Demo Key
            </label>
            <input
              type="number"
              min={10}
              max={100}
              value={preventiveLimitMaps}
              onChange={(e) => setPreventiveLimitMaps(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            />
            <label className="mt-1.5 flex items-center gap-2 text-[11px] text-[#52605D] dark:text-[#93A39F] cursor-pointer">
              <input
                type="checkbox"
                checked={enforcePreventiveLimit}
                onChange={(e) => setEnforcePreventiveLimit(e.target.checked)}
              />
              <span>Detener solicitudes al llegar a {preventiveLimitMaps}/100</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
              Presupuesto mensual estimado de APIs (USD)
            </label>
            <input
              type="number"
              min={0}
              value={monthlyApiBudgetUsd}
              onChange={(e) => setMonthlyApiBudgetUsd(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
            />
          </div>
        </div>

        {/* Priority Products */}
        <div>
          <div className="text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-2">
            Productos prioritarios de Astroform
          </div>
          <div className="flex flex-wrap gap-2">
            {ASTROFORM_PRODUCTS.map((p) => {
              const active = priorityProducts.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleProduct(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-[#E5FAF2] dark:bg-[#132821] border-[#B5F5D8] text-[#101514] dark:text-[#B5F5D8]'
                      : 'border-[#E3EBE8] dark:border-[#1F2B28] text-[#52605D]'
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scoring Weights */}
        <div className="pt-4 border-t border-[#E3EBE8] dark:border-[#1F2B28] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">
              Criterios de Lead Scoring (ponderación)
            </h3>
            <span
              className={`text-xs font-mono ${
                weightsTotal === 100 ? 'text-emerald-600' : 'text-amber-600'
              }`}
            >
              Suma actual: {weightsTotal}/100
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {(
              [
                { key: 'productFit', label: 'Compatibilidad producto' },
                { key: 'digitalNeed', label: 'Necesidad digital' },
                { key: 'commercialActivity', label: 'Actividad comercial' },
                { key: 'infoQuality', label: 'Calidad info' },
                { key: 'contactChannel', label: 'Canal de contacto' },
              ] as const
            ).map((item) => (
              <div key={item.key}>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                  {item.label}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={weights[item.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
          >
            <Save className="w-4 h-4" />
            <span>Guardar configuración</span>
          </button>
        </div>
      </form>

      {/* Real Integration Status Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-semibold">
            Estado real de integraciones y adaptadores (P0 / P2)
          </h3>
          <button
            type="button"
            onClick={refreshIntegrations}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Actualizar estado</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {integrations.map((intItem) => (
            <div
              key={intItem.id}
              className="p-4 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-display text-sm font-semibold">{intItem.name}</div>
                <span
                  className={`text-xs font-medium ${
                    intItem.status === 'configurado'
                      ? 'text-emerald-600 dark:text-[#B5F5D8]'
                      : intItem.status === 'parcial'
                        ? 'text-amber-600'
                        : 'text-[#52605D] dark:text-[#93A39F]'
                  }`}
                >
                  {intItem.priorityTier} ·{' '}
                  {intItem.status === 'configurado' ? (
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Configurado
                    </span>
                  ) : intItem.status === 'parcial' ? (
                    'Respaldo activo'
                  ) : (
                    'Pendiente de configuración'
                  )}
                </span>
              </div>
              <p className="text-xs text-[#52605D] dark:text-[#93A39F]">{intItem.description}</p>
              {intItem.requiredEnvVars.length > 0 && (
                <div className="text-[11px] font-mono text-[#52605D] dark:text-[#93A39F]">
                  Variables: {intItem.requiredEnvVars.join(', ')}
                </div>
              )}
              <ul className="text-xs text-[#52605D] dark:text-[#93A39F] list-disc pl-4 space-y-0.5">
                {intItem.setupSteps.map((st, idx) => (
                  <li key={idx}>{st}</li>
                ))}
              </ul>
              {intItem.id === 'n8n' && (
                <button
                  type="button"
                  onClick={handleTestN8n}
                  disabled={testingN8n}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28] mt-1"
                >
                  {testingN8n ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Probar webhook de n8n</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
