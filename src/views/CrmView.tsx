import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Kanban,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Table as TableIcon,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import { computeLeadScoreClient, exportProspectsToCsv } from '../services/scoring';
import type { AssigneeName, PlaceDetailsResult, Prospect, ProspectStatus } from '../types/domain';
import { INITIAL_CATEGORIES, PROSPECT_STATUSES } from '../types/domain';

const QUALIFIED_STATUSES = new Set<ProspectStatus>([
  'Calificado',
  'Interesado',
  'Reunión coordinada',
  'Presupuesto enviado',
  'Negociación',
  'Ganado',
]);

export const CrmView: React.FC = () => {
  const {
    prospects,
    activities,
    knowledgeDocs,
    settings,
    quotaStatus,
    setQuotaStatus,
    selectedProspectId,
    setSelectedProspectId,
    setActiveSection,
    addProspect,
    updateProspect,
    deleteProspect,
    addActivity,
    loadProspectActivities,
    logExecution,
    notify,
  } = useApp();

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('todos');
  const [sortBy, setSortBy] = useState<'score' | 'updated' | 'value'>('score');

  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState(INITIAL_CATEGORIES[0]);
  const [newCity, setNewCity] = useState('Rosario');
  const [newCountry, setNewCountry] = useState('Argentina');
  const [newPhone, setNewPhone] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newAssignee, setNewAssignee] = useState<AssigneeName>('Axel');

  const [noteText, setNoteText] = useState('');
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);
  const [placeDetailsMap, setPlaceDetailsMap] = useState<Record<string, PlaceDetailsResult>>({});

  const analyzeAbortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const inFlightAnalyzeRef = useRef<string | null>(null);
  const inFlightDetailsRef = useRef<string | null>(null);

  const selectedProspect = useMemo(
    () => prospects.find((p) => p.id === selectedProspectId) || null,
    [prospects, selectedProspectId]
  );

  useEffect(() => {
    if (selectedProspectId) {
      loadProspectActivities(selectedProspectId);
    }
  }, [selectedProspectId]);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
      detailsAbortRef.current?.abort();
    };
  }, []);

  const filteredProspects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return prospects
      .filter((p) => {
        if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
        if (assigneeFilter !== 'todos' && p.assignee !== assigneeFilter) return false;
        if (q) {
          const hay = `${p.businessName} ${p.category} ${p.city} ${p.phone || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'score') return b.leadScore - a.leadScore;
        if (sortBy === 'value') return (b.estimatedValue || 0) - (a.estimatedValue || 0);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [prospects, searchQuery, statusFilter, assigneeFilter, sortBy]);

  const selectedActivities = useMemo(
    () => activities.filter((a) => a.prospectId === selectedProspectId),
    [activities, selectedProspectId]
  );

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const scoreBreakdown = computeLeadScoreClient(
      {
        category: newCategory,
        website: newWebsite.trim() || undefined,
        phone: newPhone.trim() || undefined,
      },
      settings.scoringWeights
    );
    const { prospect, duplicateWarning } = await addProspect({
      businessName: newName.trim(),
      category: newCategory,
      city: newCity.trim(),
      country: newCountry.trim(),
      phone: newPhone.trim() || undefined,
      website: newWebsite.trim() || undefined,
      source: 'Carga manual CRM',
      status: 'Nuevo',
      leadScore: scoreBreakdown.total,
      confidence: 'media',
      scoreBreakdown,
      assignee: newAssignee,
      contactAuthorized: false,
      doNotContact: false,
    });
    await addActivity({
      prospectId: prospect.id,
      type: 'nota',
      channel: 'interno',
      summary: 'Prospecto creado manualmente en el CRM.',
    });
    setShowNewForm(false);
    setNewName('');
    setNewPhone('');
    setNewWebsite('');
    setSelectedProspectId(prospect.id);
    if (duplicateWarning) {
      notify(`Creado con aviso de posible duplicado: ${duplicateWarning.businessName}`, 'info');
    } else {
      notify('Prospecto agregado al CRM.', 'ok');
    }
  };

  const handleExportCsv = () => {
    if (filteredProspects.length === 0) {
      notify('No hay prospectos filtrados para exportar.', 'info');
      return;
    }
    const csv = exportProspectsToCsv(filteredProspects);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astroform-prospectos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Archivo CSV descargado.', 'ok');
  };

  const handleAddNote = async (p: Prospect) => {
    if (!noteText.trim()) return;
    await addActivity({
      prospectId: p.id,
      type: 'nota',
      channel: 'interno',
      summary: noteText.trim(),
    });
    setNoteText('');
    notify('Nota registrada en el historial.', 'ok');
  };

  const detailsQuota = quotaStatus?.apis.places_details;
  const isDetailsBlocked =
    Boolean(detailsQuota?.resourceExhausted) ||
    Boolean(detailsQuota && detailsQuota.used >= detailsQuota.dailyLimit) ||
    Boolean(
      quotaStatus?.enforcePreventiveLimit &&
        detailsQuota &&
        detailsQuota.used >= detailsQuota.preventiveLimit
    );

  const isQualifiedForDetails = (p: Prospect) =>
    QUALIFIED_STATUSES.has(p.status) || p.leadScore >= 60;

  const handleAnalyzeWithGemini = async (p: Prospect) => {
    if (inFlightAnalyzeRef.current === p.id) return;
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    inFlightAnalyzeRef.current = p.id;
    setAnalyzingId(p.id);

    try {
      const res = await fetch('/api/ai/analyze-business', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          business: {
            businessName: p.businessName,
            category: p.category,
            city: p.city,
            country: p.country,
            address: p.address,
            website: p.website,
            phone: p.phone,
            rating: p.rating,
            reviewCount: p.reviewCount,
            digitalPresence: p.digitalPresence,
          },
          knowledgeDocs: knowledgeDocs.slice(0, 20),
          scoringWeights: settings.scoringWeights,
          model: settings.model,
        }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo analizar el prospecto con Gemini');
      }

      await updateProspect(p.id, {
        analysis: data.analysis,
        scoreBreakdown: data.scoreBreakdown,
        leadScore: data.scoreBreakdown?.total ?? p.leadScore,
        recommendedProductId: data.analysis?.recommendedProductId || p.recommendedProductId,
        confidence: data.analysis?.confidence || p.confidence,
      });

      await addActivity({
        prospectId: p.id,
        type: 'analisis',
        channel: 'interno',
        summary: `Análisis Gemini ejecutado (sin consultas a Google Maps). Score: ${data.scoreBreakdown?.total ?? p.leadScore}/100.`,
      });

      if (data.execution) {
        logExecution({
          action: `Análisis CRM (sin Maps): ${p.businessName}`,
          model: data.execution.model,
          promptTokens: data.execution.promptTokens,
          outputTokens: data.execution.outputTokens,
          estimatedCostUsd: data.execution.estimatedCostUsd,
          isEstimatedCost: true,
          status: 'ok',
          durationMs: data.execution.durationMs,
        });
      }
      notify('Análisis comercial actualizado sin consumir cuota de Google Maps.', 'ok');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error analizando prospecto', 'error');
    } finally {
      if (analyzeAbortRef.current === controller) {
        inFlightAnalyzeRef.current = null;
        setAnalyzingId(null);
      }
    }
  };

  const handleFetchPlaceDetails = async (p: Prospect) => {
    if (!p.placeId) {
      notify('Este prospecto no tiene un Place ID de Google Maps asociado.', 'info');
      return;
    }
    if (!isQualifiedForDetails(p)) {
      notify(
        'Para cuidar la cuota diaria, Place Details solo se habilita en prospectos calificados (estado Calificado+ o Lead Score ≥ 60).',
        'info'
      );
      return;
    }
    if (isDetailsBlocked) {
      notify('Cuota de Place Details agotada o límite preventivo alcanzado.', 'error');
      return;
    }
    if (inFlightDetailsRef.current === p.id) return;

    detailsAbortRef.current?.abort();
    const controller = new AbortController();
    detailsAbortRef.current = controller;
    inFlightDetailsRef.current = p.id;
    setLoadingDetailsId(p.id);

    try {
      const res = await fetch('/api/prospecting/place-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          placeId: p.placeId,
          prospectStatus: p.status,
          leadScore: p.leadScore,
        }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (res.status === 429 || data.quotaBlocked || data.resourceExhausted) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        throw new Error(data.warning || data.error || 'Cuota diaria de Place Details alcanzada.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron obtener detalles individuales.');
      }

      if (data.details) {
        const det: PlaceDetailsResult = data.details;
        setPlaceDetailsMap((prev) => ({ ...prev, [p.id]: det }));

        const extraNotes: string[] = [];
        if (det.editorialSummary) extraNotes.push(`Resumen Maps: ${det.editorialSummary}`);
        if (det.regularOpeningHours?.length) {
          extraNotes.push(`Horarios: ${det.regularOpeningHours.slice(0, 3).join(' | ')}`);
        }
        const mergedNotes = extraNotes.length
          ? [p.notes, extraNotes.join(' · ')].filter(Boolean).join('\n')
          : p.notes;

        await updateProspect(p.id, {
          website: det.websiteUri || p.website,
          phone: det.internationalPhoneNumber || det.nationalPhoneNumber || p.phone,
          address: det.formattedAddress || p.address,
          rating: det.rating ?? p.rating,
          reviewCount: det.userRatingCount ?? p.reviewCount,
          googleMapsUrl: det.googleMapsUri || p.googleMapsUrl,
          notes: mergedNotes,
        });

        await addActivity({
          prospectId: p.id,
          type: 'nota',
          channel: 'interno',
          summary: det.fromCache
            ? 'Place Details consultado desde caché temporal de sesión (0 llamadas).'
            : 'Place Details individual consultado para prospecto calificado.',
        });

        notify(
          det.fromCache
            ? 'Detalles cargados desde caché temporal de sesión (0 llamadas).'
            : 'Ficha enriquecida con Google Place Details.',
          'ok'
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error consultando Place Details', 'error');
    } finally {
      if (detailsAbortRef.current === controller) {
        inFlightDetailsRef.current = null;
        setLoadingDetailsId(null);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">CRM comercial</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
            Gestioná oportunidades de Axel y Cintia con trazabilidad, autorización y exportación.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-[#F8FBFA] dark:bg-[#121817] border border-[#E3EBE8] dark:border-[#1F2B28]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#182923] shadow-xs text-[#101514] dark:text-[#B5F5D8]'
                  : 'text-[#52605D] dark:text-[#93A39F]'
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Tabla</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-[#182923] shadow-xs text-[#101514] dark:text-[#B5F5D8]'
                  : 'text-[#52605D] dark:text-[#93A39F]'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Kanban</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#F8FBFA] dark:hover:bg-[#121817]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nuevo prospecto</span>
          </button>
        </div>
      </div>

      {/* New Manual Prospect Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreateManual}
          className="p-4 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Nombre del comercio *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          >
            {INITIAL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Ciudad *"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <input
            type="text"
            placeholder="País"
            value={newCountry}
            onChange={(e) => setNewCountry(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <input
            type="text"
            placeholder="Teléfono comercial"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <input
            type="url"
            placeholder="Sitio web (https://...)"
            value={newWebsite}
            onChange={(e) => setNewWebsite(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          />
          <select
            value={newAssignee}
            onChange={(e) => setNewAssignee(e.target.value as AssigneeName)}
            className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
          >
            <option value="Axel">Responsable: Axel</option>
            <option value="Cintia">Responsable: Cintia</option>
            <option value="Sin asignar">Sin asignar</option>
          </select>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-2 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28]"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#52605D]" />
          <input
            type="text"
            placeholder="Buscar por nombre, rubro, ciudad o teléfono..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
        >
          <option value="todos">Todos los estados</option>
          {PROSPECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
        >
          <option value="todos">Todos los responsables</option>
          <option value="Axel">Axel</option>
          <option value="Cintia">Cintia</option>
          <option value="Sin asignar">Sin asignar</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'score' | 'updated' | 'value')}
          className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
        >
          <option value="score">Ordenar por Lead Score</option>
          <option value="updated">Más recientes</option>
          <option value="value">Mayor valor estimado</option>
        </select>
      </div>

      {/* Main Content + Detail Drawer Split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
        <div className={selectedProspect ? 'xl:col-span-2' : 'xl:col-span-3'}>
          {filteredProspects.length === 0 ? (
            <div className="p-10 rounded-xl border border-dashed border-[#E3EBE8] dark:border-[#1F2B28] text-center text-sm text-[#52605D] dark:text-[#93A39F]">
              No hay prospectos que coincidan con los filtros actuales.
            </div>
          ) : viewMode === 'table' ? (
            <div className="rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E3EBE8] dark:border-[#1F2B28] text-xs text-[#52605D] dark:text-[#93A39F]">
                    <th className="py-3 px-4 font-medium">Comercio</th>
                    <th className="py-3 px-3 font-medium">Ciudad</th>
                    <th className="py-3 px-3 font-medium">Estado</th>
                    <th className="py-3 px-3 font-medium">Producto</th>
                    <th className="py-3 px-3 font-medium text-right">Score</th>
                    <th className="py-3 px-3 font-medium">Resp.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EBE8] dark:divide-[#1F2B28]">
                  {filteredProspects.map((p) => {
                    const prod = ASTROFORM_PRODUCTS.find((pr) => pr.id === p.recommendedProductId);
                    const isSelected = p.id === selectedProspectId;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedProspectId(p.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#E5FAF2]/70 dark:bg-[#132821]/70'
                            : 'hover:bg-[#F8FBFA] dark:hover:bg-[#18211F]'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#101514] dark:text-[#F1F6F4]">
                            {p.businessName}
                          </div>
                          <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                            {p.category}
                            {p.doNotContact && ' · NO CONTACTAR'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-[#52605D] dark:text-[#93A39F]">
                          {p.city}
                        </td>
                        <td className="py-3 px-3 text-xs">{p.status}</td>
                        <td className="py-3 px-3 text-xs text-[#52605D] dark:text-[#93A39F]">
                          {prod?.name || '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                          {p.leadScore}
                        </td>
                        <td className="py-3 px-3 text-xs">{p.assignee}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Kanban Board */
            <div className="flex gap-3 overflow-x-auto pb-3">
              {PROSPECT_STATUSES.map((status) => {
                const items = filteredProspects.filter((p) => p.status === status);
                return (
                  <div
                    key={status}
                    className="w-64 shrink-0 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] p-3 flex flex-col max-h-[680px]"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold pb-2 mb-2 border-b border-[#E3EBE8] dark:border-[#1F2B28]">
                      <span className="truncate">{status}</span>
                      <span className="font-mono text-[#52605D] dark:text-[#93A39F]">
                        {items.length}
                      </span>
                    </div>
                    <div className="space-y-2 overflow-y-auto flex-1">
                      {items.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => setSelectedProspectId(p.id)}
                          className={`p-3 rounded-lg border cursor-pointer transition-colors bg-white dark:bg-[#0B0F0E] ${
                            p.id === selectedProspectId
                              ? 'border-[#101514] dark:border-[#B5F5D8]'
                              : 'border-[#E3EBE8] dark:border-[#1F2B28]'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{p.businessName}</div>
                          <div className="text-[11px] text-[#52605D] dark:text-[#93A39F] mt-0.5 truncate">
                            {p.city} · {p.assignee}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] font-mono">
                            <span>Score {p.leadScore}</span>
                            <select
                              value={p.status}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                updateProspect(p.id, { status: e.target.value as ProspectStatus })
                              }
                              className="text-[11px] bg-transparent border border-[#E3EBE8] dark:border-[#1F2B28] rounded px-1 py-0.5 max-w-[110px]"
                            >
                              {PROSPECT_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Individual Prospect Detail Ficha */}
        {selectedProspect && (
          <aside className="xl:col-span-1 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E3EBE8] dark:border-[#1F2B28]">
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold truncate">
                  {selectedProspect.businessName}
                </h3>
                <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
                  {selectedProspect.category} · {selectedProspect.city} · Confianza{' '}
                  {selectedProspect.confidence}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProspectId(null)}
                className="p-1 text-[#52605D] hover:text-[#101514]"
                aria-label="Cerrar ficha"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedProspect.doNotContact && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
                <Ban className="w-4 h-4 shrink-0" />
                <span>Contacto excluido permanentemente ("No contactar").</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">Estado</label>
                <select
                  value={selectedProspect.status}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, {
                      status: e.target.value as ProspectStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                >
                  {PROSPECT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">Responsable</label>
                <select
                  value={selectedProspect.assignee}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, {
                      assignee: e.target.value as AssigneeName,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                >
                  <option value="Axel">Axel</option>
                  <option value="Cintia">Cintia</option>
                  <option value="Sin asignar">Sin asignar</option>
                </select>
              </div>

              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                  Producto sugerido
                </label>
                <select
                  value={selectedProspect.recommendedProductId || ''}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, { recommendedProductId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                >
                  <option value="">Sin definir</option>
                  {ASTROFORM_PRODUCTS.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                  Valor estimado (ARS)
                </label>
                <input
                  type="number"
                  min={0}
                  value={selectedProspect.estimatedValue ?? ''}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, {
                      estimatedValue: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </div>

              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">Teléfono</label>
                <input
                  type="text"
                  value={selectedProspect.phone || ''}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, { phone: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </div>

              <div>
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                  Próximo seguimiento
                </label>
                <input
                  type="date"
                  value={(selectedProspect.nextFollowUp || '').slice(0, 10)}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, { nextFollowUp: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </div>
            </div>

            {selectedProspect.status === 'Perdido' && (
              <div className="text-xs">
                <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                  Motivo de pérdida
                </label>
                <input
                  type="text"
                  placeholder="Ej. Presupuesto, ya contrató otro estudio..."
                  value={selectedProspect.lossReason || ''}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, { lossReason: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
              </div>
            )}

            {/* Contact Authorization & Opt-out */}
            <div className="space-y-2 text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedProspect.contactAuthorized}
                  disabled={selectedProspect.doNotContact}
                  onChange={(e) =>
                    updateProspect(selectedProspect.id, {
                      contactAuthorized: e.target.checked,
                    })
                  }
                />
                <span>Autorización comercial de contacto verificada</span>
              </label>
            </div>

            {/* AI & Qualified Place Details Enrichment */}
            <div className="p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E] space-y-2 text-xs">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAnalyzeWithGemini(selectedProspect)}
                  disabled={analyzingId === selectedProspect.id}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] disabled:opacity-60"
                >
                  {analyzingId === selectedProspect.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Analizar con Gemini (sin Maps)</span>
                </button>

                {analyzingId === selectedProspect.id && (
                  <button
                    type="button"
                    onClick={() => analyzeAbortRef.current?.abort()}
                    className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
                  >
                    Cancelar
                  </button>
                )}
              </div>

              {selectedProspect.placeId && (
                <div className="space-y-1.5 pt-1 border-t border-[#E3EBE8] dark:border-[#1F2B28]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleFetchPlaceDetails(selectedProspect)}
                      disabled={
                        loadingDetailsId === selectedProspect.id ||
                        !isQualifiedForDetails(selectedProspect) ||
                        isDetailsBlocked
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] disabled:opacity-50"
                    >
                      {loadingDetailsId === selectedProspect.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isDetailsBlocked
                          ? 'Cuota Details agotada'
                          : isQualifiedForDetails(selectedProspect)
                            ? 'Consultar Place Details (calificado)'
                            : 'Place Details (requiere Calificado o Score ≥ 60)'}
                      </span>
                    </button>

                    {loadingDetailsId === selectedProspect.id && (
                      <button
                        type="button"
                        onClick={() => detailsAbortRef.current?.abort()}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  {placeDetailsMap[selectedProspect.id] && (
                    <div className="p-2 rounded bg-white dark:bg-[#121817] border border-[#E3EBE8] dark:border-[#1F2B28] space-y-1 text-[11px] text-[#52605D] dark:text-[#93A39F]">
                      {placeDetailsMap[selectedProspect.id].editorialSummary && (
                        <div>{placeDetailsMap[selectedProspect.id].editorialSummary}</div>
                      )}
                      {placeDetailsMap[selectedProspect.id].regularOpeningHours?.length ? (
                        <div className="flex items-start gap-1">
                          <Clock className="w-3 h-3 mt-0.5 shrink-0" />
                          <span>
                            {placeDetailsMap[selectedProspect.id].regularOpeningHours!
                              .slice(0, 3)
                              .join(' · ')}
                          </span>
                        </div>
                      ) : null}
                      {placeDetailsMap[selectedProspect.id].googleMapsUri && (
                        <a
                          href={placeDetailsMap[selectedProspect.id].googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#101514] dark:text-[#B5F5D8] underline"
                        >
                          <span>Abrir ficha en Google Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {!selectedProspect.doNotContact && (
                <button
                  type="button"
                  onClick={() => setActiveSection('conversaciones')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Preparar propuesta / WhatsApp</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  updateProspect(selectedProspect.id, {
                    status: 'No contactar',
                    doNotContact: true,
                    contactAuthorized: false,
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28] text-[#52605D] hover:text-red-600"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>No contactar</span>
              </button>
              <button
                type="button"
                onClick={() => deleteProspect(selectedProspect.id)}
                aria-label="Eliminar prospecto"
                className="p-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Notes & Activity Timeline */}
            <div className="pt-3 border-t border-[#E3EBE8] dark:border-[#1F2B28] space-y-2.5">
              <div className="text-xs font-semibold">Historial de actividades y notas</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Registrar nota o seguimiento..."
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                />
                <button
                  type="button"
                  onClick={() => handleAddNote(selectedProspect)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28]"
                >
                  Agregar
                </button>
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto text-xs">
                {selectedActivities.length === 0 ? (
                  <p className="text-[#52605D] dark:text-[#93A39F]">Sin actividades aún.</p>
                ) : (
                  selectedActivities.map((act) => (
                    <div
                      key={act.id}
                      className="p-2.5 rounded-lg bg-[#F8FBFA] dark:bg-[#0B0F0E] border border-[#E3EBE8] dark:border-[#1F2B28]"
                    >
                      <div className="font-medium flex items-center gap-1.5">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{act.summary}</span>
                      </div>
                      {act.content && (
                        <p className="mt-1 text-[#52605D] dark:text-[#93A39F] whitespace-pre-wrap">
                          {act.content}
                        </p>
                      )}
                      <div className="mt-1 text-[10px] font-mono text-[#52605D]">
                        {act.channel} · {new Date(act.createdAt).toLocaleString('es-AR')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
