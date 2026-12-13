import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  DEFAULT_AGENT_SETTINGS,
  createDefaultKnowledgeDocuments,
  createDemoCampaigns,
  createDemoProspects,
} from '../data/astroformKnowledge';
import { auth, googleProvider, testFirestoreConnection } from '../lib/firebase';
import {
  computeCommercialMetrics,
  computeLeadScoreClient,
  findDuplicateProspect,
} from '../services/scoring';
import { firestoreStore, localStore, makeSafeId } from '../services/storageService';
import type {
  Activity,
  AgentExecution,
  AgentSettings,
  Campaign,
  CommercialMetrics,
  Conversation,
  Integration,
  KnowledgeDocument,
  Prospect,
  QuotaConfigUpdate,
  QuotaStatusSnapshot,
} from '../types/domain';

export type NavSection =
  | 'dashboard'
  | 'agent'
  | 'prospeccion'
  | 'crm'
  | 'conversaciones'
  | 'conocimiento'
  | 'campanas'
  | 'analitica'
  | 'configuracion';

interface AppContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  selectedProspectId: string | null;
  setSelectedProspectId: (id: string | null) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;

  // Auth & persistence mode
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  storageMode: 'firestore' | 'local';
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  firestoreOnline: boolean;

  // Onboarding & Demo Mode
  showOnboarding: boolean;
  completeOnboarding: () => void;
  reopenOnboarding: () => void;
  demoMode: boolean;
  enableDemoMode: () => void;
  disableDemoMode: () => void;

  // Commercial entities
  prospects: Prospect[];
  activities: Activity[];
  knowledgeDocs: KnowledgeDocument[];
  campaigns: Campaign[];
  conversations: Conversation[];
  settings: AgentSettings;
  executions: AgentExecution[];
  integrations: Integration[];
  metrics: CommercialMetrics;
  gmpQuotaExceeded: boolean;
  quotaStatus: QuotaStatusSnapshot | null;
  setQuotaStatus: (snapshot: QuotaStatusSnapshot | null) => void;
  refreshQuotaStatus: () => Promise<void>;
  updateQuotaConfig: (patch: QuotaConfigUpdate) => Promise<void>;

  // CRUD actions
  addProspect: (p: Omit<Prospect, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<{
    prospect: Prospect;
    duplicateWarning?: Prospect;
  }>;
  updateProspect: (id: string, patch: Partial<Prospect>) => Promise<void>;
  deleteProspect: (id: string) => Promise<void>;
  addActivity: (a: Omit<Activity, 'id' | 'ownerId' | 'createdAt'>) => Promise<void>;
  loadProspectActivities: (prospectId: string) => Promise<void>;

  addKnowledgeDoc: (d: Omit<KnowledgeDocument, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateKnowledgeDoc: (id: string, patch: Partial<KnowledgeDocument>) => Promise<void>;
  deleteKnowledgeDoc: (id: string) => Promise<void>;

  addCampaign: (c: Omit<Campaign, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateCampaign: (id: string, patch: Partial<Campaign>) => Promise<void>;

  saveConversation: (conv: Conversation, isNew: boolean) => Promise<void>;
  updateSettings: (patch: Partial<AgentSettings>) => Promise<void>;
  logExecution: (exec: Omit<AgentExecution, 'id' | 'createdAt'>) => void;
  refreshIntegrations: () => Promise<void>;
  toast: { message: string; type: 'ok' | 'error' | 'info' } | null;
  notify: (message: string, type?: 'ok' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [selectedProspectId, setSelectedProspectId] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('astroform_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreOnline, setFirestoreOnline] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !localStore.isOnboardingDone());
  const [demoMode, setDemoMode] = useState<boolean>(() => localStore.isDemoActive());

  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDocument[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [settings, setSettings] = useState<AgentSettings>(() => localStore.getSettings('local_user'));
  const [executions, setExecutions] = useState<AgentExecution[]>(() => localStore.getExecutions());
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [quotaStatus, setQuotaStatusState] = useState<QuotaStatusSnapshot | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'ok' | 'error' | 'info' } | null>(
    null
  );

  const storageMode: 'firestore' | 'local' = firebaseUser ? 'firestore' : 'local';
  const ownerId = firebaseUser?.uid ?? 'local_user';

  const notify = (message: string, type: 'ok' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('astroform_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('astroform_theme', 'light');
    }
  }, [darkMode]);

  // Listen to Maps quota events
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const setQuotaStatus = (snapshot: QuotaStatusSnapshot | null) => {
    setQuotaStatusState(snapshot);
    if (
      snapshot &&
      (snapshot.apis.places_text_search.resourceExhausted ||
        snapshot.apis.places_details.resourceExhausted ||
        snapshot.apis.places_text_search.used >= snapshot.apis.places_text_search.dailyLimit)
    ) {
      setGmpQuotaExceeded(true);
    }
  };

  const refreshQuotaStatus = async () => {
    try {
      const res = await fetch('/api/quota/status');
      if (res.ok) {
        const data = (await res.json()) as { quota: QuotaStatusSnapshot };
        if (data.quota) setQuotaStatus(data.quota);
      }
    } catch {
      // Ignore initial network hiccup
    }
  };

  const updateQuotaConfig = async (patch: QuotaConfigUpdate) => {
    try {
      const res = await fetch('/api/quota/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { quota?: QuotaStatusSnapshot; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el límite preventivo.');
      }
      if (data.quota) setQuotaStatus(data.quota);
      notify('Límite preventivo de cuota actualizado.', 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error actualizando cuota', 'error');
    }
  };

  const refreshIntegrations = async () => {
    try {
      const res = await fetch('/api/integrations/status');
      if (res.ok) {
        const data = (await res.json()) as { integrations: Integration[] };
        setIntegrations(data.integrations || []);
      }
    } catch {
      // Ignore network hiccup on initial check
    }
  };

  useEffect(() => {
    refreshIntegrations();
    refreshQuotaStatus();
    testFirestoreConnection().then((r) => setFirestoreOnline(r.online));
  }, []);

  // Auth listener & initial load
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        try {
          await firestoreStore.ensureUserProfile(
            user.uid,
            user.displayName || 'Equipo Astroform',
            user.email || ''
          );
          const [p, k, c, conv, s] = await Promise.all([
            firestoreStore.loadProspects(user.uid),
            firestoreStore.loadKnowledge(user.uid),
            firestoreStore.loadCampaigns(user.uid),
            firestoreStore.loadConversations(user.uid),
            firestoreStore.loadSettings(user.uid),
          ]);

          setProspects(p);
          if (k.length === 0) {
            const defaults = createDefaultKnowledgeDocuments(user.uid);
            setKnowledgeDocs(defaults);
            // Seed default knowledge once for newly signed-in user
            for (const docItem of defaults) {
              await firestoreStore.saveKnowledgeDoc(user.uid, docItem, true);
            }
          } else {
            setKnowledgeDocs(k);
          }
          setCampaigns(c);
          setConversations(conv);
          if (s) {
            setSettings(s);
          } else {
            const initSettings: AgentSettings = {
              ...DEFAULT_AGENT_SETTINGS,
              ownerId: user.uid,
              updatedAt: new Date().toISOString(),
            };
            setSettings(initSettings);
            await firestoreStore.saveSettings(user.uid, initSettings);
          }
        } catch (err) {
          notify(
            err instanceof Error ? err.message : 'Error cargando datos de Firestore',
            'error'
          );
        }
      } else {
        // Load local mode state
        setProspects(localStore.getProspects());
        setActivities(localStore.getActivities());
        setKnowledgeDocs(localStore.getKnowledge('local_user'));
        setCampaigns(localStore.getCampaigns());
        setConversations(localStore.getConversations());
        setSettings(localStore.getSettings('local_user'));
      }
    });
    return unsub;
  }, []);

  const signInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Sesión iniciada con Google y sincronizada con Firestore.', 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.', 'error');
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
    notify('Sesión cerrada. Modo local activo.', 'info');
  };

  const completeOnboarding = () => {
    localStore.setOnboardingDone(true);
    setShowOnboarding(false);
  };

  const reopenOnboarding = () => setShowOnboarding(true);

  const enableDemoMode = () => {
    const demoP = createDemoProspects(ownerId);
    const demoC = createDemoCampaigns(ownerId);
    setProspects((prev) => {
      const nonDemo = prev.filter((item) => !item.isDemo);
      const next = [...demoP, ...nonDemo];
      if (!firebaseUser) localStore.setProspects(next);
      return next;
    });
    setCampaigns((prev) => {
      const nonDemo = prev.filter((item) => !item.isDemo);
      const next = [...demoC, ...nonDemo];
      if (!firebaseUser) localStore.setCampaigns(next);
      return next;
    });
    setDemoMode(true);
    localStore.setDemoActive(true);
    notify('Modo demostración activado con datos ficticios claramente etiquetados.', 'info');
  };

  const disableDemoMode = () => {
    setProspects((prev) => {
      const next = prev.filter((item) => !item.isDemo);
      if (!firebaseUser) localStore.setProspects(next);
      return next;
    });
    setCampaigns((prev) => {
      const next = prev.filter((item) => !item.isDemo);
      if (!firebaseUser) localStore.setCampaigns(next);
      return next;
    });
    setDemoMode(false);
    localStore.setDemoActive(false);
    notify('Datos de demostración ocultados. Trabajando solo con datos reales.', 'ok');
  };

  const addProspect = async (
    input: Omit<Prospect, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    const duplicate = findDuplicateProspect(prospects, {
      businessName: input.businessName,
      city: input.city,
      phone: input.phone,
    });
    const now = new Date().toISOString();
    const scoreBreakdown =
      input.scoreBreakdown ?? computeLeadScoreClient(input, settings.scoringWeights);

    const newProspect: Prospect = {
      ...input,
      id: makeSafeId('pros'),
      ownerId,
      leadScore: input.leadScore ?? scoreBreakdown.total,
      scoreBreakdown,
      createdAt: now,
      updatedAt: now,
    };

    if (firebaseUser) {
      await firestoreStore.saveProspect(firebaseUser.uid, newProspect, true);
    }
    setProspects((prev) => {
      const next = [newProspect, ...prev];
      if (!firebaseUser) localStore.setProspects(next);
      return next;
    });

    return { prospect: newProspect, duplicateWarning: duplicate };
  };

  const updateProspect = async (id: string, patch: Partial<Prospect>) => {
    const existing = prospects.find((p) => p.id === id);
    if (!existing) return;
    if (existing.doNotContact && patch.doNotContact !== false && patch.status && patch.status !== 'No contactar') {
      notify('Contacto excluido ("No contactar"): no se permiten acciones comerciales.', 'error');
      return;
    }

    const updated: Prospect = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (updated.status === 'No contactar') {
      updated.doNotContact = true;
      updated.contactAuthorized = false;
    }

    if (firebaseUser && !existing.isDemo) {
      await firestoreStore.saveProspect(firebaseUser.uid, updated, false);
    }
    setProspects((prev) => {
      const next = prev.map((p) => (p.id === id ? updated : p));
      if (!firebaseUser) localStore.setProspects(next);
      return next;
    });
  };

  const deleteProspect = async (id: string) => {
    const existing = prospects.find((p) => p.id === id);
    if (firebaseUser && existing && !existing.isDemo) {
      await firestoreStore.deleteProspect(id);
    }
    setProspects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (!firebaseUser) localStore.setProspects(next);
      return next;
    });
    if (selectedProspectId === id) setSelectedProspectId(null);
  };

  const loadProspectActivities = async (prospectId: string) => {
    if (!firebaseUser) return;
    const loaded = await firestoreStore.loadActivities(firebaseUser.uid, prospectId);
    setActivities((prev) => {
      const others = prev.filter((a) => a.prospectId !== prospectId);
      return [...loaded, ...others].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  };

  const addActivity = async (a: Omit<Activity, 'id' | 'ownerId' | 'createdAt'>) => {
    const newAct: Activity = {
      ...a,
      id: makeSafeId('act'),
      ownerId,
      createdAt: new Date().toISOString(),
    };
    const parent = prospects.find((p) => p.id === a.prospectId);
    if (firebaseUser && parent && !parent.isDemo) {
      await firestoreStore.addActivity(firebaseUser.uid, newAct);
    }
    setActivities((prev) => {
      const next = [newAct, ...prev];
      if (!firebaseUser) localStore.setActivities(next);
      return next;
    });
  };

  const addKnowledgeDoc = async (
    d: Omit<KnowledgeDocument, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const newDoc: KnowledgeDocument = {
      ...d,
      id: makeSafeId('kb'),
      ownerId,
      createdAt: now,
      updatedAt: now,
    };
    if (firebaseUser) {
      await firestoreStore.saveKnowledgeDoc(firebaseUser.uid, newDoc, true);
    }
    setKnowledgeDocs((prev) => {
      const next = [newDoc, ...prev];
      if (!firebaseUser) localStore.setKnowledge(next);
      return next;
    });
  };

  const updateKnowledgeDoc = async (id: string, patch: Partial<KnowledgeDocument>) => {
    const existing = knowledgeDocs.find((k) => k.id === id);
    if (!existing) return;
    const updated: KnowledgeDocument = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (firebaseUser) {
      await firestoreStore.saveKnowledgeDoc(firebaseUser.uid, updated, false);
    }
    setKnowledgeDocs((prev) => {
      const next = prev.map((k) => (k.id === id ? updated : k));
      if (!firebaseUser) localStore.setKnowledge(next);
      return next;
    });
  };

  const deleteKnowledgeDoc = async (id: string) => {
    if (firebaseUser) {
      await firestoreStore.deleteKnowledgeDoc(id);
    }
    setKnowledgeDocs((prev) => {
      const next = prev.filter((k) => k.id !== id);
      if (!firebaseUser) localStore.setKnowledge(next);
      return next;
    });
  };

  const addCampaign = async (
    c: Omit<Campaign, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = new Date().toISOString();
    const newCamp: Campaign = {
      ...c,
      id: makeSafeId('camp'),
      ownerId,
      createdAt: now,
      updatedAt: now,
    };
    if (firebaseUser) {
      await firestoreStore.saveCampaign(firebaseUser.uid, newCamp, true);
    }
    setCampaigns((prev) => {
      const next = [newCamp, ...prev];
      if (!firebaseUser) localStore.setCampaigns(next);
      return next;
    });
  };

  const updateCampaign = async (id: string, patch: Partial<Campaign>) => {
    const existing = campaigns.find((c) => c.id === id);
    if (!existing) return;
    const updated: Campaign = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    if (firebaseUser && !existing.isDemo) {
      await firestoreStore.saveCampaign(firebaseUser.uid, updated, false);
    }
    setCampaigns((prev) => {
      const next = prev.map((c) => (c.id === id ? updated : c));
      if (!firebaseUser) localStore.setCampaigns(next);
      return next;
    });
  };

  const saveConversation = async (conv: Conversation, isNew: boolean) => {
    if (firebaseUser) {
      await firestoreStore.saveConversation(firebaseUser.uid, conv, isNew);
    }
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === conv.id);
      const next = exists ? prev.map((c) => (c.id === conv.id ? conv : c)) : [conv, ...prev];
      if (!firebaseUser) localStore.setConversations(next);
      return next;
    });
  };

  const updateSettings = async (patch: Partial<AgentSettings>) => {
    const updated: AgentSettings = {
      ...settings,
      ...patch,
      ownerId,
      updatedAt: new Date().toISOString(),
    };
    if (firebaseUser) {
      await firestoreStore.saveSettings(firebaseUser.uid, updated);
    }
    setSettings(updated);
    if (!firebaseUser) localStore.setSettings(updated);
    notify('Configuración guardada.', 'ok');
  };

  const logExecution = (exec: Omit<AgentExecution, 'id' | 'createdAt'>) => {
    const entry: AgentExecution = {
      ...exec,
      id: makeSafeId('exec'),
      createdAt: new Date().toISOString(),
    };
    setExecutions((prev) => {
      const next = [entry, ...prev].slice(0, 100);
      localStore.setExecutions(next);
      return next;
    });
  };

  const metrics = useMemo(() => computeCommercialMetrics(prospects), [prospects]);

  return (
    <AppContext.Provider
      value={{
        activeSection,
        setActiveSection,
        selectedProspectId,
        setSelectedProspectId,
        darkMode,
        toggleDarkMode: () => setDarkMode((d) => !d),
        firebaseUser,
        authReady,
        storageMode,
        signInWithGoogle,
        signOutUser,
        firestoreOnline,
        showOnboarding,
        completeOnboarding,
        reopenOnboarding,
        demoMode,
        enableDemoMode,
        disableDemoMode,
        prospects,
        activities,
        knowledgeDocs,
        campaigns,
        conversations,
        settings,
        executions,
        integrations,
        metrics,
        gmpQuotaExceeded,
        quotaStatus,
        setQuotaStatus,
        refreshQuotaStatus,
        updateQuotaConfig,
        addProspect,
        updateProspect,
        deleteProspect,
        addActivity,
        loadProspectActivities,
        addKnowledgeDoc,
        updateKnowledgeDoc,
        deleteKnowledgeDoc,
        addCampaign,
        updateCampaign,
        saveConversation,
        updateSettings,
        logExecution,
        refreshIntegrations,
        toast,
        notify,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de AppProvider');
  return ctx;
}
