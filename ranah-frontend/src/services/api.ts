const API_BASE = '/api/v1';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers || {});
  if (!headers.has('Authorization')) {
    try {
      const token = localStorage.getItem('ranah_auth_token');
      if (token) headers.set('Authorization', `Bearer ${token}`);
    } catch {
      // abaikan
    }
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json();
  if (!res.ok || json.success === false) {
    throw new Error(json?.detail || json?.error?.message || `HTTP ${res.status}`);
  }
  return json.data as T;
}

export const api = {
  getOverview: () => request<any>('/overview'),
  getHealth: () => request<any>('/health'),

  listConversations: () => request<any[]>('/conversations'),
  createConversation: (title = 'Diskusi Lingkungan Baru') =>
    request<any>('/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    }),
  deleteConversation: (convId: string) =>
    request<any>(`/conversations/${convId}`, { method: 'DELETE' }),
  getMessages: (convId: string) => request<any[]>(`/conversations/${convId}/messages`),
  sendMessage: (convId: string, content: string, datasetId?: string) => {
    let persona: any = null;
    try {
      const raw = localStorage.getItem('ranah_persona_prefs');
      if (raw) persona = JSON.parse(raw);
    } catch {}
    return request<any>(`/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, dataset_id: datasetId || null, persona }),
    });
  },

  listDocuments: () => request<any[]>('/knowledge/documents'),
  uploadDocument: async (file: File, topic = 'user_document') => {
    const form = new FormData();
    form.append('file', file);
    form.append('topic', topic);
    return request<any>('/knowledge/documents', { method: 'POST', body: form });
  },
  deleteDocument: (docId: string) =>
    request<any>(`/knowledge/documents/${docId}`, { method: 'DELETE' }),
  searchKnowledge: (query: string, top_k = 4) =>
    request<any>('/knowledge/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k }),
    }),
  scrapeUrl: (url: string, topic = 'scraped_web', source_org = 'Artikel Web') =>
    request<any>('/knowledge/scrape-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, topic, source_org }),
    }),

  listDatasets: () => request<any[]>('/datasets'),
  analyzeDataset: (datasetId: string) => request<any>(`/datasets/${datasetId}/analyze`),

  listSystemMaps: () => request<any[]>('/systems/maps'),
  generateSystemMap: (domain: string, map_type: string, title?: string) =>
    request<any>('/systems/maps/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, map_type, title: title || null }),
    }),
  updateSystemMap: (mapId: string, nodes: any[], edges: any[], title?: string) =>
    request<any>(`/systems/maps/${mapId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodes, edges, title }),
    }),

  simulateScenario: (payload: {
    domain: string;
    profile_type: string;
    horizon_years: number;
    intervention_strength: number;
    deltas: Record<string, number>;
  }) =>
    request<any>('/scenarios/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listPrograms: () => request<any[]>('/programs'),
  generateProgram: (domain: string, location: string, goal_hint = '') =>
    request<any>('/programs/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, location, goal_hint }),
    }),

  getMLModels: () => request<any>('/ml/models'),
  retrainModels: (target: 'both' | 'intent' | 'risk', extra_intent_samples: any[] = []) =>
    request<any>('/ml/retrain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target, extra_intent_samples }),
    }),

  switchProvider: (provider: string) =>
    request<any>('/settings/provider', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    }),

  getAdminOverview: () => request<any>('/admin/overview'),

  listProjects: () => request<any[]>('/projects'),
  getProject: (id: string) => request<any>(`/projects/${id}`),
  createProjectFromConversation: (conversation_id: string, title?: string) =>
    request<any>('/projects/from-conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversation_id, title: title || null }),
    }),
  updateProject: (id: string, patch: { title?: string; status?: string }) =>
    request<any>(`/projects/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  deleteProject: (id: string) => request<any>(`/projects/${id}`, { method: 'DELETE' }),
  getProjectDocument: (id: string, docType: 'tor' | 'proposal' | 'laporan') =>
    request<any>(`/projects/${id}/document?doc_type=${docType}`),
  updateAdminConfig: (payload: {
    provider?: string;
    routing_strategy?: string;
    demo_mode?: string;
    fallback_enabled?: boolean;
  }) =>
    request<any>('/admin/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  runUasEval: () => request<any>('/admin/run-uas-eval', { method: 'POST' }),

  // Auth, Terms Consent & Public Guest Mode
  getAuthConfig: () =>
    request<{ google_client_id: string; google_oauth_configured: boolean; guest_chat_limit: number }>('/auth/config'),
  getAuthMe: (token: string) =>
    request<{ authenticated: boolean; user: any }>('/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    }),
  googleSignIn: (payload: {
    credential?: string;
    demo_email?: string;
    demo_name?: string;
    terms_accepted: boolean;
  }) =>
    request<{ token: string; user: any }>('/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getGuestStatus: (guestId: string) =>
    request<{ guest_id: string; terms_accepted: boolean; used: number; limit: number; remaining: number }>(
      `/auth/guest/status?guest_id=${encodeURIComponent(guestId)}`
    ),
  acceptGuestConsent: (guest_id: string, accepted = true) =>
    request<{ guest_id: string; terms_accepted: boolean; used: number; limit: number; remaining: number }>(
      '/auth/guest/consent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guest_id, accepted }),
      }
    ),
  publicGuestChat: (payload: { guest_id: string; content: string; history: { role: string; content: string }[] }) =>
    request<{
      reply: string;
      citations: any[];
      follow_up_suggestions: string[];
      has_locked_visual: boolean;
      guest_quota: { used: number; limit: number; remaining: number };
    }>('/public/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
