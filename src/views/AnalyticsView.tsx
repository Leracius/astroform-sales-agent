import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calculator, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';

const SCENARIOS = [
  { id: 'deficiente', label: 'Deficiente', responseRate: 2, interestRate: 0.5, closeRate: 0.1 },
  { id: 'conservador', label: 'Conservador', responseRate: 5, interestRate: 1.5, closeRate: 0.5 },
  { id: 'moderado', label: 'Moderado', responseRate: 10, interestRate: 4, closeRate: 1 },
  { id: 'exitoso', label: 'Exitoso', responseRate: 18, interestRate: 8, closeRate: 2.5 },
  { id: 'excepcional', label: 'Excepcional', responseRate: 25, interestRate: 12, closeRate: 4 },
];

const ars = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  maximumFractionDigits: 0,
});

export const AnalyticsView: React.FC = () => {
  const { prospects, executions } = useApp();

  // Simulator state
  const [monthlyProspects, setMonthlyProspects] = useState(120);
  const [avgPrice, setAvgPrice] = useState(380000);
  const [responseRate, setResponseRate] = useState(10);
  const [interestRate, setInterestRate] = useState(4);
  const [closeRate, setCloseRate] = useState(1);
  const [infraCost, setInfraCost] = useState(35000);
  const [salesCost, setSalesCost] = useState(80000);
  const [deliveryCostPerSale, setDeliveryCostPerSale] = useState(60000);

  const applyScenario = (s: (typeof SCENARIOS)[number]) => {
    setResponseRate(s.responseRate);
    setInterestRate(s.interestRate);
    setCloseRate(s.closeRate);
  };

  const sim = useMemo(() => {
    const responses = (monthlyProspects * responseRate) / 100;
    const interested = (monthlyProspects * interestRate) / 100;
    const expectedSales = (monthlyProspects * closeRate) / 100;
    const projectedRevenue = expectedSales * avgPrice;
    const totalCosts = infraCost + salesCost + expectedSales * deliveryCostPerSale;
    const estimatedMargin = projectedRevenue - totalCosts;
    const cpa = expectedSales > 0 ? (infraCost + salesCost) / expectedSales : 0;

    return {
      responses,
      interested,
      expectedSales,
      projectedRevenue,
      totalCosts,
      estimatedMargin,
      cpa,
    };
  }, [
    monthlyProspects,
    avgPrice,
    responseRate,
    interestRate,
    closeRate,
    infraCost,
    salesCost,
    deliveryCostPerSale,
  ]);

  const scenarioComparison = useMemo(
    () =>
      SCENARIOS.map((sc) => {
        const sales = (monthlyProspects * sc.closeRate) / 100;
        const revenue = sales * avgPrice;
        const costs = infraCost + salesCost + sales * deliveryCostPerSale;
        return {
          escenario: sc.label,
          ventas: Number(sales.toFixed(2)),
          facturacion: Math.round(revenue),
          margen: Math.round(revenue - costs),
        };
      }),
    [monthlyProspects, avgPrice, infraCost, salesCost, deliveryCostPerSale]
  );

  const assigneeStats = useMemo(() => {
    const team: Array<'Axel' | 'Cintia' | 'Sin asignar'> = ['Axel', 'Cintia', 'Sin asignar'];
    return team.map((name) => {
      const list = prospects.filter((p) => p.assignee === name);
      const won = list.filter((p) => p.status === 'Ganado').length;
      const avgScore =
        list.length > 0
          ? Math.round(list.reduce((s, p) => s + p.leadScore, 0) / list.length)
          : 0;
      return { name, total: list.length, won, avgScore };
    });
  }, [prospects]);

  const totalEstimatedApiCost = useMemo(
    () => executions.reduce((s, e) => s + e.estimatedCostUsd, 0),
    [executions]
  );

  return (
    <div className="space-y-8">
      {/* Real CRM Performance & API Telemetry */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold">Analítica comercial y consumo</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
            Desempeño real por responsable y registro transparente de llamadas a Gemini.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {assigneeStats.map((st) => (
            <div
              key={st.name}
              className="p-4 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
            >
              <div className="text-xs text-[#52605D] dark:text-[#93A39F]">Responsable: {st.name}</div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-mono tabular-nums text-lg font-semibold">
                  {st.total} prospectos
                </span>
                <span className="text-xs font-mono text-[#52605D] dark:text-[#93A39F]">
                  {st.won} ganados · score prom. {st.avgScore}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Gemini Execution & Cost Log */}
        <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold">
              Registro de llamadas a Gemini y costo estimado
            </h3>
            <span className="text-xs font-mono tabular-nums text-[#52605D] dark:text-[#93A39F]">
              {executions.length} llamadas · Estimación acumulada: USD{' '}
              {totalEstimatedApiCost.toFixed(4)}
            </span>
          </div>
          {executions.length === 0 ? (
            <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
              Aún no se registraron llamadas a Gemini en esta sesión.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E3EBE8] dark:border-[#1F2B28] text-[#52605D]">
                    <th className="py-2 pr-3 font-medium">Acción</th>
                    <th className="py-2 px-3 font-medium">Modelo</th>
                    <th className="py-2 px-3 font-medium text-right">Tokens (In/Out)</th>
                    <th className="py-2 px-3 font-medium text-right">Costo est. (USD)</th>
                    <th className="py-2 pl-3 font-medium text-right">Duración</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EBE8] dark:divide-[#1F2B28]">
                  {executions.slice(0, 15).map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-2 pr-3">{ex.action}</td>
                      <td className="py-2 px-3 font-mono">{ex.model}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {ex.promptTokens} / {ex.outputTokens}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        ~${ex.estimatedCostUsd.toFixed(5)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums">
                        {ex.durationMs} ms
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Interactive Commercial Simulator */}
      <section className="space-y-4 pt-4 border-t border-[#E3EBE8] dark:border-[#1F2B28]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5" />
              <h2 className="font-display text-xl font-semibold">Simulador comercial interactivo</h2>
            </div>
            <p className="text-xs text-[#52605D] dark:text-[#93A39F] mt-1 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                Simulación hipotética calculada sobre prospectos contactados. No representa una
                predicción garantizada de ingresos ni cierre.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SCENARIOS.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => applyScenario(sc)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#E5FAF2] dark:hover:bg-[#132821]"
              >
                {sc.label} ({sc.closeRate}%)
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Editable Inputs */}
          <div className="lg:col-span-5 p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Prospectos mensuales contactados
              </label>
              <input
                type="number"
                min={1}
                value={monthlyProspects}
                onChange={(e) => setMonthlyProspects(Math.max(1, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Precio promedio de venta (ARS)
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={avgPrice}
                onChange={(e) => setAvgPrice(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Tasa de respuesta (% s/ contactados)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={responseRate}
                onChange={(e) => setResponseRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Tasa de interés (% s/ contactados)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Tasa de cierre (% s/ contactados)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={closeRate}
                onChange={(e) => setCloseRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Costos de infraestructura (ARS)
              </label>
              <input
                type="number"
                min={0}
                value={infraCost}
                onChange={(e) => setInfraCost(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Costos comerciales (ARS)
              </label>
              <input
                type="number"
                min={0}
                value={salesCost}
                onChange={(e) => setSalesCost(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div>
              <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                Costo de entrega por venta (ARS)
              </label>
              <input
                type="number"
                min={0}
                value={deliveryCostPerSale}
                onChange={(e) => setDeliveryCostPerSale(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
          </div>

          {/* Outputs & Chart */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
                <div className="text-[11px] text-[#52605D]">Ventas hipotéticas</div>
                <div className="font-mono tabular-nums text-lg font-semibold mt-1">
                  {sim.expectedSales.toFixed(1)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
                <div className="text-[11px] text-[#52605D]">Facturación proyectada</div>
                <div className="font-mono tabular-nums text-lg font-semibold mt-1">
                  {ars.format(sim.projectedRevenue)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
                <div className="text-[11px] text-[#52605D]">Margen estimado</div>
                <div className="font-mono tabular-nums text-lg font-semibold mt-1">
                  {ars.format(sim.estimatedMargin)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
                <div className="text-[11px] text-[#52605D]">CPA estimado</div>
                <div className="font-mono tabular-nums text-lg font-semibold mt-1">
                  {sim.expectedSales > 0 ? ars.format(sim.cpa) : '—'}
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]">
              <h3 className="font-display text-sm font-semibold mb-3">
                Comparación hipotética de los 5 escenarios (Facturación vs. Margen)
              </h3>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={scenarioComparison}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="escenario" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="facturacion" name="Facturación" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="margen" name="Margen" fill="#B5F5D8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
