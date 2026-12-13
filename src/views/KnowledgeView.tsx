import React, { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { KnowledgeCategory, KnowledgeDocument } from '../types/domain';
import { KNOWLEDGE_CATEGORIES } from '../types/domain';

export const KnowledgeView: React.FC = () => {
  const { knowledgeDocs, addKnowledgeDoc, updateKnowledgeDoc, deleteKnowledgeDoc, notify } =
    useApp();

  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocument | null>(null);
  const [creating, setCreating] = useState(false);

  const [formCategory, setFormCategory] = useState<KnowledgeCategory>('Catálogo de productos');
  const [formTitle, setFormTitle] = useState('');
  const [formSummary, setFormSummary] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formDemoUrl, setFormDemoUrl] = useState('');
  const [formPricingNote, setFormPricingNote] = useState('');

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return knowledgeDocs.filter((doc) => {
      if (categoryFilter !== 'todas' && doc.category !== categoryFilter) return false;
      if (q) {
        const hay = `${doc.title} ${doc.category} ${doc.summary || ''} ${doc.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [knowledgeDocs, categoryFilter, searchQuery]);

  const startCreate = () => {
    setEditingDoc(null);
    setCreating(true);
    setFormCategory('Argumentos comerciales');
    setFormTitle('');
    setFormSummary('');
    setFormContent('');
    setFormDemoUrl('');
    setFormPricingNote('');
  };

  const startEdit = (doc: KnowledgeDocument) => {
    setCreating(false);
    setEditingDoc(doc);
    setFormCategory(doc.category);
    setFormTitle(doc.title);
    setFormSummary(doc.summary || '');
    setFormContent(doc.content);
    setFormDemoUrl(doc.demoUrl || '');
    setFormPricingNote(doc.pricingNote || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) return;

    if (editingDoc) {
      await updateKnowledgeDoc(editingDoc.id, {
        category: formCategory,
        title: formTitle.trim(),
        summary: formSummary.trim() || undefined,
        content: formContent.trim(),
        demoUrl: formDemoUrl.trim() || undefined,
        pricingNote: formPricingNote.trim() || undefined,
      });
      setEditingDoc(null);
      notify('Documento actualizado en la base de conocimiento.', 'ok');
    } else {
      await addKnowledgeDoc({
        category: formCategory,
        title: formTitle.trim(),
        summary: formSummary.trim() || undefined,
        content: formContent.trim(),
        demoUrl: formDemoUrl.trim() || undefined,
        pricingNote: formPricingNote.trim() || undefined,
      });
      setCreating(false);
      notify('Nuevo documento agregado a la base de conocimiento.', 'ok');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold">Base de conocimiento de Astroform</h2>
          <p className="text-sm text-[#52605D] dark:text-[#93A39F]">
            Catálogo estructurado de productos, precios editables, demos y objeciones que consulta
            Gemini.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuevo documento</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#52605D]" />
          <input
            type="text"
            placeholder="Buscar productos, precios, objeciones..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817]"
        >
          <option value="todas">Todas las categorías ({knowledgeDocs.length})</option>
          {KNOWLEDGE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Editor Modal/Inline Card */}
      {(creating || editingDoc) && (
        <form
          onSubmit={handleSave}
          className="p-5 rounded-xl border border-[#B5F5D8] dark:border-[#2A5344] bg-[#F8FBFA] dark:bg-[#121817] space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold">
              {editingDoc ? `Editando: ${editingDoc.title}` : 'Crear documento comercial'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingDoc(null);
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value as KnowledgeCategory)}
              className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            >
              {KNOWLEDGE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Título *"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
            <input
              type="text"
              placeholder="Resumen corto"
              value={formSummary}
              onChange={(e) => setFormSummary(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
            <input
              type="text"
              placeholder="Precio o rango confirmado (editable)"
              value={formPricingNote}
              onChange={(e) => setFormPricingNote(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
            <input
              type="url"
              placeholder="URL de demo (opcional)"
              value={formDemoUrl}
              onChange={(e) => setFormDemoUrl(e.target.value)}
              className="md:col-span-2 px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
            <textarea
              required
              rows={4}
              placeholder="Contenido detallado *"
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              className="md:col-span-2 px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
            >
              Guardar cambios
            </button>
          </div>
        </form>
      )}

      {/* Documents List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredDocs.map((doc) => (
          <article
            key={doc.id}
            className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] flex flex-col justify-between gap-3"
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                    {doc.category}
                  </div>
                  <h3 className="font-display text-base font-semibold mt-0.5">{doc.title}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(doc)}
                    aria-label={`Editar ${doc.title}`}
                    className="p-1.5 rounded-lg text-[#52605D] hover:bg-[#F8FBFA] dark:hover:bg-[#18211F]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteKnowledgeDoc(doc.id)}
                    aria-label={`Eliminar ${doc.title}`}
                    className="p-1.5 rounded-lg text-[#52605D] hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {doc.summary && (
                <p className="text-xs font-medium text-[#52605D] dark:text-[#93A39F]">
                  {doc.summary}
                </p>
              )}
              <p className="text-sm whitespace-pre-wrap text-[#101514] dark:text-[#F1F6F4]/90">
                {doc.content}
              </p>
            </div>

            <div className="pt-3 border-t border-[#E3EBE8] dark:border-[#1F2B28] flex flex-wrap items-center justify-between gap-2 text-xs text-[#52605D] dark:text-[#93A39F]">
              <span>{doc.pricingNote || 'Sin tarifa fija definida'}</span>
              {doc.demoUrl && (
                <a
                  href={doc.demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline text-[#101514] dark:text-[#B5F5D8]"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Abrir enlace</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
