import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import { buildWaMeUrl } from '../services/scoring';
import type { ChannelType, OutreachVariant } from '../types/domain';

export const ConversationsView: React.FC = () => {
  const {
    prospects,
    selectedProspectId,
    setSelectedProspectId,
    settings,
    integrations,
    setQuotaStatus,
    updateProspect,
    addActivity,
    logExecution,
    notify,
  } = useApp();

  const eligibleProspects = useMemo(
    () => prospects.filter((p) => !p.doNotContact),
    [prospects]
  );

  const activeProspect = useMemo(
    () =>
      eligibleProspects.find((p) => p.id === selectedProspectId) ||
      eligibleProspects[0] ||
      null,
    [eligibleProspects, selectedProspectId]
  );

  const [channel, setChannel] = useState<Exclude<ChannelType, 'interno'>>('whatsapp');
  const [productId, setProductId] = useState<string>(
    activeProspect?.recommendedProductId || ASTROFORM_PRODUCTS[0].id
  );
  const [tone, setTone] = useState<string>(settings.tone);
  const [identifiedNeed, setIdentifiedNeed] = useState<string>(
    activeProspect?.analysis?.inferredNeeds?.[0] ||
      activeProspect?.digitalPresence ||
      'Mejorar presencia digital y facilitar consultas de clientes'
  );
  const [callToAction, setCallToAction] = useState<string>(
    'Coordinar una charla breve de 15 minutos esta semana'
  );
  const [isFirstContact, setIsFirstContact] = useState<boolean>(true);

  const [generating, setGenerating] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<OutreachVariant>('cercana');
  const [variants, setVariants] = useState<{
    breve: string;
    cercana: string;
    profesional: string;
    subject?: string;
  }>({
    breve: '',
    cercana: '',
    profesional: '',
    subject: '',
  });
  const [editedMessage, setEditedMessage] = useState('');
  const [phoneInput, setPhoneInput] = useState(activeProspect?.phone || '');
  const [waOpened, setWaOpened] = useState(false);
  const generateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      generateAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (activeProspect) {
      setProductId(activeProspect.recommendedProductId || ASTROFORM_PRODUCTS[0].id);
      setPhoneInput(activeProspect.phone || '');
      setIdentifiedNeed(
        activeProspect.analysis?.inferredNeeds?.[0] ||
          activeProspect.digitalPresence ||
          'Ordenar consultas y presentar servicios de manera profesional'
      );
      setWaOpened(false);
    }
  }, [activeProspect?.id]);

  const whatsappCloudInt = integrations.find((i) => i.id === 'whatsapp_cloud');

  const handleGenerate = async () => {
    if (!activeProspect || generating) return;
    generateAbortRef.current?.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;
    setGenerating(true);
    try {
      const res = await fetch('/api/ai/generate-proposal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prospect: activeProspect,
          channel,
          tone,
          identifiedNeed,
          productId,
          callToAction,
          isFirstContact,
          model: settings.model,
        }),
      });
      const data = await res.json();
      if (data.quotaSnapshot) setQuotaStatus(data.quotaSnapshot);
      if (!res.ok) throw new Error(data.error || 'No se pudo generar la propuesta');

      setVariants(data.variants);
      setEditedMessage(data.variants[selectedVariant] || data.variants.cercana || '');
      if (data.execution) {
        logExecution({
          action: `Propuesta comercial (${channel}) para ${activeProspect.businessName}`,
          model: data.execution.model,
          promptTokens: data.execution.promptTokens,
          outputTokens: data.execution.outputTokens,
          estimatedCostUsd: data.execution.estimatedCostUsd,
          isEstimatedCost: true,
          status: 'ok',
          durationMs: data.execution.durationMs,
        });
      }
      notify('Tres variantes generadas. Revisalas antes de contactar.', 'ok');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Error generando propuesta', 'error');
    } finally {
      if (generateAbortRef.current === controller) {
        setGenerating(false);
      }
    }
  };

  const handleSwitchVariant = (variant: OutreachVariant) => {
    setSelectedVariant(variant);
    if (variants[variant]) {
      setEditedMessage(variants[variant]);
    }
  };

  const handleCopy = async () => {
    if (!editedMessage.trim()) return;
    await navigator.clipboard.writeText(editedMessage);
    notify('Mensaje copiado al portapapeles.', 'ok');
  };

  const handleSaveDraft = async () => {
    if (!activeProspect || !editedMessage.trim()) return;
    await addActivity({
      prospectId: activeProspect.id,
      type: 'borrador',
      channel,
      summary: `Borrador guardado (${selectedVariant}) para ${channel}.`,
      content: editedMessage,
    });
    notify('Borrador guardado en el historial del prospecto.', 'ok');
  };

  const handleOpenWhatsApp = async () => {
    if (!activeProspect) return;
    if (!activeProspect.contactAuthorized) {
      notify('Marcá primero la autorización comercial de contacto antes de abrir WhatsApp.', 'error');
      return;
    }
    const url = buildWaMeUrl(phoneInput, editedMessage);
    if (!url) {
      notify('Ingresá un número comercial válido con código de país (ej. +549341...).', 'error');
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
    setWaOpened(true);
    await addActivity({
      prospectId: activeProspect.id,
      type: 'whatsapp_abierto',
      channel: 'whatsapp',
      summary: 'Se abrió wa.me con mensaje precargado (pendiente de confirmación manual de envío).',
      content: editedMessage,
    });
    notify('WhatsApp abierto. Confirmá manualmente aquí solo si enviaste el mensaje.', 'info');
  };

  const handleConfirmManualSend = async () => {
    if (!activeProspect || !editedMessage.trim()) return;
    await addActivity({
      prospectId: activeProspect.id,
      type: 'envio_confirmado',
      channel: 'whatsapp',
      summary: 'Envío por WhatsApp confirmado manualmente por el usuario.',
      content: editedMessage,
    });
    if (['Nuevo', 'Por investigar', 'Calificado', 'Pendiente de autorización de contacto'].includes(activeProspect.status)) {
      await updateProspect(activeProspect.id, { status: 'Contactado', phone: phoneInput });
    }
    setWaOpened(false);
    notify('Envío confirmado y prospecto actualizado a "Contactado".', 'ok');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold">
          Propuestas comerciales y WhatsApp supervisado
        </h2>
        <p className="text-sm text-[#52605D] dark:text-[#93A39F] mt-0.5">
          Generá mensajes personalizados sin enlaces innecesarios en primer contacto y registrá los
          envíos únicamente tras confirmación manual.
        </p>
      </div>

      {eligibleProspects.length === 0 ? (
        <div className="p-10 rounded-xl border border-dashed border-[#E3EBE8] dark:border-[#1F2B28] text-center text-sm text-[#52605D] dark:text-[#93A39F]">
          No tenés prospectos activos habilitados para contacto. Guardá uno desde Prospección o CRM.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Panel: Parameters */}
          <div className="lg:col-span-5 p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                Prospecto seleccionado
              </label>
              <select
                value={activeProspect?.id || ''}
                onChange={(e) => setSelectedProspectId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              >
                {eligibleProspects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.businessName} ({p.city}) — {p.status}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                  Canal
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as Exclude<ChannelType, 'interno'>)}
                  className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="instagram">Instagram</option>
                  <option value="email">Correo electrónico</option>
                  <option value="linkedin">LinkedIn</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                  Producto Astroform
                </label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
                >
                  {ASTROFORM_PRODUCTS.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                Necesidad identificada verificada
              </label>
              <textarea
                rows={2}
                value={identifiedNeed}
                onChange={(e) => setIdentifiedNeed(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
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
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                Llamado a la acción
              </label>
              <input
                type="text"
                value={callToAction}
                onChange={(e) => setCallToAction(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isFirstContact}
                onChange={(e) => setIsFirstContact(e.target.checked)}
              />
              <span>Primer contacto (evita enlaces innecesarios)</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating || !activeProspect}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 disabled:opacity-60"
              >
                {generating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{generating ? 'Redactando variantes...' : 'Generar 3 variantes con Gemini'}</span>
              </button>
              {generating && (
                <button
                  type="button"
                  onClick={() => generateAbortRef.current?.abort()}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg text-xs font-medium border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Panel: Editor, Preview & Supervised WhatsApp */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold">Editor de mensaje</span>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F8FBFA] dark:bg-[#0B0F0E] border border-[#E3EBE8] dark:border-[#1F2B28]">
                  {(
                    [
                      { id: 'breve', label: 'Breve y directa' },
                      { id: 'cercana', label: 'Cercana' },
                      { id: 'profesional', label: 'Profesional' },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSwitchVariant(v.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                        selectedVariant === v.id
                          ? 'bg-[#B5F5D8] text-[#101514]'
                          : 'text-[#52605D] dark:text-[#93A39F]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {channel === 'email' && variants.subject && (
                <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                  <strong>Asunto sugerido:</strong> {variants.subject}
                </div>
              )}

              <textarea
                rows={6}
                placeholder="Generá una variante con Gemini o escribí manualmente tu mensaje..."
                value={editedMessage}
                onChange={(e) => setEditedMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!editedMessage.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] disabled:opacity-50"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar mensaje</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={!editedMessage.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] disabled:opacity-50"
                >
                  <span>Guardar borrador</span>
                </button>
              </div>
            </div>

            {/* Supervised WhatsApp Card */}
            {activeProspect && (
              <div className="p-5 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold">
                    Canal WhatsApp supervisado
                  </h3>
                  <span className="text-xs text-[#52605D] dark:text-[#93A39F]">
                    Cloud API:{' '}
                    {whatsappCloudInt?.status === 'configurado'
                      ? 'Configurada'
                      : 'Pendiente (usando wa.me supervisado)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[#52605D] dark:text-[#93A39F] mb-1">
                      Número comercial del destinatario
                    </label>
                    <input
                      type="text"
                      placeholder="+54 9 341 ..."
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg font-mono border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#0B0F0E]"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeProspect.contactAuthorized}
                        onChange={(e) =>
                          updateProspect(activeProspect.id, {
                            contactAuthorized: e.target.checked,
                          })
                        }
                      />
                      <span>Autorización de contacto confirmada</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    disabled={!editedMessage.trim() || !phoneInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514] disabled:opacity-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir WhatsApp con mensaje precargado</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleConfirmManualSend}
                    disabled={!editedMessage.trim()}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      waOpened
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#E5FAF2] dark:hover:bg-[#132821]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmar envío manualmente</span>
                  </button>
                </div>

                <p className="text-[11px] text-[#52605D] dark:text-[#93A39F]">
                  Abrir WhatsApp no marca el mensaje como enviado. Confirmá manualmente solo después
                  de enviarlo para mantener métricas reales en el CRM.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
