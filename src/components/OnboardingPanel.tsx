import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Layers, Sparkles, X } from 'lucide-react';
import { ASTROFORM_PRODUCTS } from '../data/astroformKnowledge';
import { useApp } from '../context/AppContext';

const STEPS = [
  { id: 1, title: 'Bienvenida' },
  { id: 2, title: 'Perfil comercial' },
  { id: 3, title: 'Productos' },
  { id: 4, title: 'Motor Gemini' },
  { id: 5, title: 'Maps y Search' },
  { id: 6, title: 'Primera búsqueda' },
];

export const OnboardingPanel: React.FC = () => {
  const {
    showOnboarding,
    completeOnboarding,
    settings,
    updateSettings,
    integrations,
    firebaseUser,
    signInWithGoogle,
    demoMode,
    enableDemoMode,
    setActiveSection,
  } = useApp();

  const [step, setStep] = useState(1);
  const [targetCountry, setTargetCountry] = useState(settings.targetCountry);
  const [tone, setTone] = useState(settings.tone);

  if (!showOnboarding) return null;

  const geminiInt = integrations.find((i) => i.id === 'gemini');
  const placesInt = integrations.find((i) => i.id === 'google_places');
  const searchInt = integrations.find((i) => i.id === 'google_search');

  const handleSaveProfile = async () => {
    await updateSettings({ targetCountry, tone });
    setStep(3);
  };

  return (
    <section
      aria-label="Configuración inicial"
      className="mb-6 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#121817] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E3EBE8] dark:border-[#1F2B28]">
        <div>
          <h2 className="font-display font-semibold text-base text-[#101514] dark:text-[#F1F6F4]">
            Configuración inicial de Astroform Sales Agent
          </h2>
          <p className="text-xs text-[#52605D] dark:text-[#93A39F] mt-0.5">
            Paso {step} de {STEPS.length} · {STEPS[step - 1]?.title}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!demoMode && (
            <button
              type="button"
              onClick={enableDemoMode}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] transition-colors"
            >
              Activar modo demostración (ficticio)
            </button>
          )}
          <button
            type="button"
            onClick={completeOnboarding}
            aria-label="Cerrar guía inicial"
            className="p-1.5 rounded-lg text-[#52605D] dark:text-[#93A39F] hover:bg-white dark:hover:bg-[#18211F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Step tabs */}
      <div className="flex flex-wrap gap-1.5 py-3">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              step === s.id
                ? 'bg-[#B5F5D8] text-[#101514]'
                : step > s.id
                  ? 'bg-[#E5FAF2] dark:bg-[#132821] text-[#101514] dark:text-[#B5F5D8]'
                  : 'text-[#52605D] dark:text-[#93A39F] hover:bg-white dark:hover:bg-[#18211F]'
            }`}
          >
            {s.id}. {s.title}
          </button>
        ))}
      </div>

      <div className="mt-2">
        {step === 1 && (
          <div className="space-y-3">
            <p className="text-sm text-[#101514] dark:text-[#F1F6F4]">
              Bienvenido a <strong>Astroform Sales Agent</strong>. Esta herramienta ayuda a Axel y
              Cintia a investigar comercios reales, detectar necesidades digitales observables,
              calificar oportunidades y preparar propuestas consultivas sin hacer spam.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {!firebaseUser && (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="px-4 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E] hover:bg-[#E5FAF2] dark:hover:bg-[#132821] transition-colors"
                >
                  Conectar Google para persistir en Firestore
                </button>
              )}
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90"
              >
                <span>Comenzar configuración</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                País objetivo principal
              </label>
              <select
                value={targetCountry}
                onChange={(e) => setTargetCountry(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              >
                <option value="Argentina">Argentina</option>
                <option value="España">España</option>
                <option value="México">México</option>
                <option value="Uruguay">Uruguay</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#52605D] dark:text-[#93A39F] mb-1">
                Tono comercial predeterminado
              </label>
              <input
                type="text"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={handleSaveProfile}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
              >
                <span>Guardar perfil y continuar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
              Catálogo precargado de Astroform (puedes editar precios, demos y condiciones en Base
              de conocimiento):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {ASTROFORM_PRODUCTS.map((prod) => (
                <div
                  key={prod.id}
                  className="p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
                >
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <Layers className="w-3.5 h-3.5 text-[#52605D]" />
                    <span>{prod.name}</span>
                  </div>
                  <p className="text-xs text-[#52605D] dark:text-[#93A39F] mt-1">{prod.summary}</p>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-4 p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="w-4 h-4" />
                  <span>Gemini API ({settings.model})</span>
                </div>
                <p className="text-xs text-[#52605D] dark:text-[#93A39F]">
                  Estado en servidor:{' '}
                  <strong>
                    {geminiInt?.status === 'configurado' ? 'Configurado y listo' : 'Pendiente de secreto GEMINI_API_KEY'}
                  </strong>
                  . Modo operativo actual: <strong>{settings.operationMode}</strong>.
                </p>
              </div>
              <CheckCircle2
                className={`w-5 h-5 shrink-0 ${
                  geminiInt?.status === 'configurado' ? 'text-emerald-600' : 'text-amber-500'
                }`}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(5)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]">
                <div className="text-sm font-medium">Google Places API (New)</div>
                <div className="text-xs text-[#52605D] dark:text-[#93A39F] mt-1">
                  Estado:{' '}
                  <strong>
                    {placesInt?.status === 'configurado'
                      ? 'Configurado'
                      : placesInt?.status === 'parcial'
                        ? 'Respaldo activo con Gemini Maps Grounding'
                        : 'Pendiente de configuración'}
                  </strong>
                </div>
              </div>
              <div className="p-3 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]">
                <div className="text-sm font-medium">Google Search Grounding</div>
                <div className="text-xs text-[#52605D] dark:text-[#93A39F] mt-1">
                  Estado:{' '}
                  <strong>
                    {searchInt?.status === 'configurado' ? 'Configurado' : 'Pendiente'}
                  </strong>
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(6)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
              >
                <span>Ir al paso final</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#101514] dark:text-[#F1F6F4]">
              Todo listo para realizar tu primera búsqueda real de prospectos o explorar en modo
              demostración.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={completeOnboarding}
                className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E]"
              >
                Finalizar guía
              </button>
              <button
                type="button"
                onClick={() => {
                  completeOnboarding();
                  setActiveSection('prospeccion');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514]"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Hacer primera búsqueda</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
