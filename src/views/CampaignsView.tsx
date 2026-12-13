import React, { useMemo, useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import { INITIAL_CATEGORIES } from '../types/domain';

export const CampaignsView: React.FC = () => {
  const { campaigns, prospects, addCampaign, updateCampaign, notify } = useApp();
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(INITIAL_CATEGORIES[0]);
  const [location, setLocation] = useState('Rosario, Argentina');
  const [productId, setProductId] = useState(ASTROFORM_PRODUCTS[0].id);
  const [goalCount, setGoalCount] = useState(30);
  const [goalDescription, setGoalDescription] = useState('');
  const [estimatedBudget, setEstimatedBudget] = useState(15);

  const enrichedCampaigns = useMemo(() => {
    return campaigns.map((c) => {
      const associated = prospects.filter((p) => p.campaignId === c.id);
      const qualified = associated.filter((p) => p.leadScore >= 60).length;
      const contacted = associated.filter((p) =>
        ['Contactado', 'Respondió', 'Interesado', 'Reunión coordinada', 'Presupuesto enviado', 'Negociación', 'Ganado'].includes(p.status)
      ).length;
      const replied = associated.filter((p) =>
        ['Respondió', 'Interesado', 'Reunión coordinada', 'Presupuesto enviado', 'Negociación', 'Ganado'].includes(p.status)
      ).length;
      const responseRate = contacted > 0 ? Number(((replied / contacted) * 100).toFixed(1)) : 0;
      return {
        ...c,
        totalProspects: associated.length,
        qualified,
        contacted,
        replied,
        responseRate,
      };
    });
  }, [campaigns, prospects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await addCampaign({
      name: name.trim(),
      category,
      location: location.trim(),
      productId,
      goalCount,
      goalDescription: goalDescription.trim() || undefined,
      startDate: new Date().toISOString().slice(0, 10),
      estimatedBudget,
      status: 'Activa',
    });
    setName('');
    setGoalDescription('');
    setShowCreate(false);
    notify('Campaña de investigación creada (sin envíos automáticos).', 'ok');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Campañas comerciales</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
            Organizá búsquedas por rubro, ciudad y producto para comparar resultados reales.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nueva campaña</span>
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Ej. Centros de estética Rosario"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          >
            {INITIAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Ubicación (ej. Rosario, Argentina)"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          >
            {ASTROFORM_PRODUCTS.map((p) => (
              <option key={p.id} value={p.id}>
                Producto: {p.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            max={500}
            value={goalCount}
            onChange={(e) => setGoalCount(Number(e.target.value))}
            placeholder="Objetivo de prospectos"
            className="px-3 py-2 rounded-lg text-sm font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <input
            type="number"
            min={0}
            value={estimatedBudget}
            onChange={(e) => setEstimatedBudget(Number(e.target.value))}
            placeholder="Presupuesto estimado (USD)"
            className="px-3 py-2 rounded-lg text-sm font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <input
            type="text"
            placeholder="Objetivo de investigación (sin envíos automáticos)"
            value={goalDescription}
            onChange={(e) => setGoalDescription(e.target.value)}
            className="md:col-span-2 px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
            >
              Crear campaña
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-3 py-2 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28]"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {enrichedCampaigns.length === 0 ? (
        <div className="p-10 rounded-xl border border-dashed border-[#E3EBE8] dark:border-[#1F2B28] text-center text-sm text-[#52605D] dark:text-[#93A39F]">
          <Megaphone className="w-6 h-6 mx-auto mb-2 opacity-60" />
          Creá una campaña interna para agrupar y comparar prospectos por ciudad, rubro y producto.
        </div>
      ) : (
        <div className="rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E3EBE8] dark:border-[#1F2B28] text-xs text-[#52605D] dark:text-[#93A39F]">
                <th className="py-3 px-4 font-medium">Campaña</th>
                <th className="py-3 px-3 font-medium">Rubro / Ubicación</th>
                <th className="py-3 px-3 font-medium">Producto</th>
                <th className="py-3 px-3 font-medium text-right">Avance</th>
                <th className="py-3 px-3 font-medium text-right">Calificados</th>
                <th className="py-3 px-3 font-medium text-right">Resp. %</th>
                <th className="py-3 px-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EBE8] dark:divide-[#1F2B28]">
              {enrichedCampaigns.map((c) => {
                const prod = ASTROFORM_PRODUCTS.find((p) => p.id === c.productId);
                return (
                  <tr key={c.id} className="hover:bg-[#F8FBFA] dark:hover:bg-[#18211F]">
                    <td className="py-3 px-4">
                      <div className="font-medium">{c.name}</div>
                      {c.goalDescription && (
                        <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                          {c.goalDescription}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#52605D] dark:text-[#93A39F]">
                      {c.category} · {c.location}
                    </td>
                    <td className="py-3 px-3 text-xs">{prod?.name || c.productId}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {c.totalProspects}/{c.goalCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {c.qualified}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {c.responseRate}%
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <select
                        value={c.status}
                        onChange={(e) =>
                          updateCampaign(c.id, {
                            status: e.target.value as typeof c.status,
                          })
                        }
                        className="px-2 py-1 rounded border border-[#E3EBE8] dark:border-[#1F2B28] bg-transparent text-xs"
                      >
                        <option value="Planificada">Planificada</option>
                        <option value="Activa">Activa</option>
                        <option value="Pausada">Pausada</option>
                        <option value="Completada">Completada</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
