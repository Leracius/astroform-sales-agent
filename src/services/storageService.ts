import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_AGENT_SETTINGS,
  createDefaultKnowledgeDocuments,
} from '../data/astroformKnowledge';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import type {
  Activity,
  AgentExecution,
  AgentSettings,
  Campaign,
  Conversation,
  KnowledgeDocument,
  Prospect,
} from '../types/domain';

export function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      out[k] = v;
    }
  }
  return out;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

// Local non-sensitive storage fallback (never stores credentials or secrets)
const LOCAL_KEYS = {
  prospects: 'astroform_local_prospects_v1',
  activities: 'astroform_local_activities_v1',
  knowledge: 'astroform_local_knowledge_v1',
  campaigns: 'astroform_local_campaigns_v1',
  conversations: 'astroform_local_conversations_v1',
  settings: 'astroform_local_settings_v1',
  executions: 'astroform_local_executions_v1',
  onboardingDone: 'astroform_onboarding_done_v1',
  demoActive: 'astroform_demo_active_v1',
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, data: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in local mode
  }
}

export const localStore = {
  getProspects: () => readLocal<Prospect[]>(LOCAL_KEYS.prospects, []),
  setProspects: (items: Prospect[]) => writeLocal(LOCAL_KEYS.prospects, items),
  getActivities: () => readLocal<Activity[]>(LOCAL_KEYS.activities, []),
  setActivities: (items: Activity[]) => writeLocal(LOCAL_KEYS.activities, items),
  getKnowledge: (ownerId: string) =>
    readLocal<KnowledgeDocument[]>(LOCAL_KEYS.knowledge, createDefaultKnowledgeDocuments(ownerId)),
  setKnowledge: (items: KnowledgeDocument[]) => writeLocal(LOCAL_KEYS.knowledge, items),
  getCampaigns: () => readLocal<Campaign[]>(LOCAL_KEYS.campaigns, []),
  setCampaigns: (items: Campaign[]) => writeLocal(LOCAL_KEYS.campaigns, items),
  getConversations: () => readLocal<Conversation[]>(LOCAL_KEYS.conversations, []),
  setConversations: (items: Conversation[]) => writeLocal(LOCAL_KEYS.conversations, items),
  getSettings: (ownerId: string): AgentSettings =>
    readLocal<AgentSettings>(LOCAL_KEYS.settings, {
      ...DEFAULT_AGENT_SETTINGS,
      ownerId,
      updatedAt: new Date().toISOString(),
    }),
  setSettings: (s: AgentSettings) => writeLocal(LOCAL_KEYS.settings, s),
  getExecutions: () => readLocal<AgentExecution[]>(LOCAL_KEYS.executions, []),
  setExecutions: (items: AgentExecution[]) => writeLocal(LOCAL_KEYS.executions, items),
  isOnboardingDone: () => readLocal<boolean>(LOCAL_KEYS.onboardingDone, false),
  setOnboardingDone: (done: boolean) => writeLocal(LOCAL_KEYS.onboardingDone, done),
  isDemoActive: () => readLocal<boolean>(LOCAL_KEYS.demoActive, false),
  setDemoActive: (active: boolean) => writeLocal(LOCAL_KEYS.demoActive, active),
};

export const firestoreStore = {
  async ensureUserProfile(uid: string, displayName: string, email: string) {
    const path = `users/${uid}`;
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          displayName: displayName.slice(0, 120) || 'Equipo Astroform',
          email: email.slice(0, 200),
          assigneeName: email.toLowerCase().includes('cintia') ? 'Cintia' : 'Axel',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },

  async loadProspects(uid: string): Promise<Prospect[]> {
    const path = 'prospects';
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          id: d.id,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } as Prospect;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  async saveProspect(uid: string, prospect: Prospect, isNew: boolean): Promise<void> {
    const path = `prospects/${prospect.id}`;
    try {
      const payload = stripUndefined({
        ownerId: uid,
        placeId: prospect.placeId?.slice(0, 180),
        businessName: prospect.businessName.slice(0, 180),
        category: prospect.category.slice(0, 100),
        city: prospect.city.slice(0, 100),
        country: prospect.country.slice(0, 80),
        province: prospect.province?.slice(0, 100),
        neighborhood: prospect.neighborhood?.slice(0, 100),
        address: prospect.address?.slice(0, 250),
        website: prospect.website?.slice(0, 300),
        phone: prospect.phone?.slice(0, 40),
        rating: typeof prospect.rating === 'number' ? prospect.rating : undefined,
        reviewCount:
          typeof prospect.reviewCount === 'number' ? Math.round(prospect.reviewCount) : undefined,
        googleMapsUrl: prospect.googleMapsUrl?.slice(0, 400),
        digitalPresence: prospect.digitalPresence?.slice(0, 500),
        source: prospect.source.slice(0, 120),
        queriedAt: prospect.queriedAt?.slice(0, 64),
        status: prospect.status,
        recommendedProductId: prospect.recommendedProductId?.slice(0, 80),
        leadScore: Math.round(Math.min(100, Math.max(0, prospect.leadScore))),
        confidence: prospect.confidence,
        scoreBreakdown: prospect.scoreBreakdown,
        analysis: prospect.analysis,
        assignee: prospect.assignee,
        estimatedValue:
          typeof prospect.estimatedValue === 'number' ? prospect.estimatedValue : undefined,
        lossReason: prospect.lossReason?.slice(0, 300),
        contactAuthorized: Boolean(prospect.contactAuthorized),
        doNotContact: Boolean(prospect.doNotContact),
        nextFollowUp: prospect.nextFollowUp?.slice(0, 64),
        notes: prospect.notes?.slice(0, 4000),
        campaignId: prospect.campaignId?.slice(0, 128),
      });

      if (isNew) {
        await setDoc(doc(db, 'prospects', prospect.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const updatePayload = { ...payload };
        delete updatePayload.ownerId;
        delete updatePayload.source;
        delete updatePayload.queriedAt;
        await updateDoc(doc(db, 'prospects', prospect.id), {
          ...updatePayload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteProspect(prospectId: string): Promise<void> {
    const path = `prospects/${prospectId}`;
    try {
      await deleteDoc(doc(db, 'prospects', prospectId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async loadActivities(uid: string, prospectId: string): Promise<Activity[]> {
    const path = `prospects/${prospectId}/activities`;
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          id: d.id,
          createdAt: toIso(data.createdAt),
        } as Activity;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  async addActivity(uid: string, activity: Activity): Promise<void> {
    const path = `prospects/${activity.prospectId}/activities/${activity.id}`;
    try {
      const payload = stripUndefined({
        ownerId: uid,
        prospectId: activity.prospectId,
        type: activity.type,
        channel: activity.channel,
        summary: activity.summary.slice(0, 300),
        content: activity.content?.slice(0, 5000),
        status: activity.status?.slice(0, 60),
      });
      await setDoc(doc(db, `prospects/${activity.prospectId}/activities`, activity.id), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  },

  async loadKnowledge(uid: string): Promise<KnowledgeDocument[]> {
    const path = 'knowledge';
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          id: d.id,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } as KnowledgeDocument;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  async saveKnowledgeDoc(uid: string, item: KnowledgeDocument, isNew: boolean): Promise<void> {
    const path = `knowledge/${item.id}`;
    try {
      const payload = stripUndefined({
        ownerId: uid,
        category: item.category.slice(0, 80),
        title: item.title.slice(0, 180),
        summary: item.summary?.slice(0, 600),
        content: item.content.slice(0, 8000),
        demoUrl: item.demoUrl?.slice(0, 300),
        pricingNote: item.pricingNote?.slice(0, 400),
      });
      if (isNew) {
        await setDoc(doc(db, 'knowledge', item.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        delete payload.ownerId;
        await updateDoc(doc(db, 'knowledge', item.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async deleteKnowledgeDoc(docId: string): Promise<void> {
    const path = `knowledge/${docId}`;
    try {
      await deleteDoc(doc(db, 'knowledge', docId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  },

  async loadCampaigns(uid: string): Promise<Campaign[]> {
    const path = 'campaigns';
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          id: d.id,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } as Campaign;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  async saveCampaign(uid: string, camp: Campaign, isNew: boolean): Promise<void> {
    const path = `campaigns/${camp.id}`;
    try {
      const payload = stripUndefined({
        ownerId: uid,
        name: camp.name.slice(0, 180),
        category: camp.category.slice(0, 100),
        location: camp.location.slice(0, 120),
        productId: camp.productId.slice(0, 80),
        goalCount: Math.round(Math.max(1, camp.goalCount)),
        goalDescription: camp.goalDescription?.slice(0, 500),
        startDate: camp.startDate?.slice(0, 40),
        estimatedBudget: typeof camp.estimatedBudget === 'number' ? camp.estimatedBudget : undefined,
        status: camp.status,
      });
      if (isNew) {
        await setDoc(doc(db, 'campaigns', camp.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        delete payload.ownerId;
        await updateDoc(doc(db, 'campaigns', camp.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async loadConversations(uid: string): Promise<Conversation[]> {
    const path = 'conversations';
    try {
      const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          ...data,
          id: d.id,
          messages: Array.isArray(data.messages) ? data.messages : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } as Conversation;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  },

  async saveConversation(uid: string, conv: Conversation, isNew: boolean): Promise<void> {
    const path = `conversations/${conv.id}`;
    try {
      const payload = stripUndefined({
        ownerId: uid,
        title: conv.title.slice(0, 200),
        lastMessagePreview: conv.lastMessagePreview?.slice(0, 400),
        messages: conv.messages.slice(-100),
      });
      if (isNew) {
        await setDoc(doc(db, 'conversations', conv.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        delete payload.ownerId;
        await updateDoc(doc(db, 'conversations', conv.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
    }
  },

  async loadSettings(uid: string): Promise<AgentSettings | null> {
    const path = `settings/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'settings', uid));
      if (!snap.exists()) return null;
      const data = snap.data();
      return {
        ...DEFAULT_AGENT_SETTINGS,
        ...data,
        ownerId: uid,
        updatedAt: toIso(data.updatedAt),
      } as AgentSettings;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  },

  async saveSettings(uid: string, settings: AgentSettings): Promise<void> {
    const path = `settings/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'settings', uid));
      const payload = stripUndefined({
        ownerId: uid,
        model: settings.model,
        tone: settings.tone.slice(0, 80),
        language: settings.language.slice(0, 60),
        targetCountry: settings.targetCountry.slice(0, 80),
        priorityProducts: settings.priorityProducts.slice(0, 20),
        operationMode: settings.operationMode,
        searchLimit: Math.round(Math.min(100, Math.max(1, settings.searchLimit))),
        monthlyApiBudgetUsd: Math.max(0, settings.monthlyApiBudgetUsd),
        scoringWeights: settings.scoringWeights,
      });
      if (!snap.exists()) {
        await setDoc(doc(db, 'settings', uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'settings', uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  },
};
