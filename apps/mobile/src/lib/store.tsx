import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { snapshot, type MatchDraft } from '@bagrally/shared';
import { api, isOffline, ApiError } from './api';
import { DEFAULT_SETTINGS, local, secure, type LocalMatch, type Settings } from './storage';
import { applySkin } from '@/theme/tokens';
import type { ProviderToken } from './auth';
import { setHapticsEnabled } from './haptics';

export interface Me {
  account_id: string;
  profile_id: string;
  handle: string | null;
  display_name: string | null;
  public_ranking: boolean;
  email: string | null;
  email_is_relay: boolean;
  identities: Array<{ provider: 'apple' | 'google'; email: string | null }>;
}

interface Ctx {
  ready: boolean;
  token: string | null;
  me: Me | null;
  settings: Settings;
  matches: Record<string, LocalMatch>;
  updateSettings: (p: Partial<Settings>) => void;
  saveMatch: (m: LocalMatch) => void;
  updateDraft: (id: string, draft: MatchDraft) => void;
  removeMatch: (id: string) => void;
  signIn: (t: ProviderToken) => Promise<{ isNew: boolean }>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setMe: (m: Me) => void;
  syncNow: () => Promise<void>;
  clearLocal: () => Promise<void>;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [matches, setMatches] = useState<Record<string, LocalMatch>>({});
  const matchesRef = useRef(matches);
  matchesRef.current = matches;

  useEffect(() => {
    (async () => {
      const [t, s, m] = await Promise.all([secure.getToken(), local.loadSettings(), local.loadMatches()]);
      applySkin(s.ownedSkins.includes(s.skin) ? s.skin : 'pro-tour');
      setSettings(s);
      setHapticsEnabled(s.haptics);
      setMatches(m);
      if (t) {
        setToken(t);
        try {
          setMe(await api<Me>('/me', { token: t }));
        } catch (e) {
          if (e instanceof ApiError && e.status === 401) {
            await secure.clearToken();
            setToken(null);
          }
        }
      }
      setReady(true);
    })();
  }, []);

  const persist = useCallback((next: Record<string, LocalMatch>) => {
    matchesRef.current = next;
    setMatches(next);
    void local.saveMatches(next); // every tap is persisted → drafts survive restarts
  }, []);

  const saveMatch = useCallback((m: LocalMatch) => persist({ ...matchesRef.current, [m.draft.config.id]: m }), [persist]);

  const updateDraft = useCallback(
    (id: string, draft: MatchDraft) => {
      const cur = matchesRef.current[id];
      if (!cur) return;
      const finished = snapshot(draft).finished;
      const sync = finished && cur.myParticipantId && cur.sync === 'local' ? 'queued' : cur.sync;
      persist({ ...matchesRef.current, [id]: { ...cur, draft, sync } });
    },
    [persist],
  );

  const removeMatch = useCallback(
    (id: string) => {
      const next = { ...matchesRef.current };
      delete next[id];
      persist(next);
    },
    [persist],
  );

  const updateSettings = useCallback((p: Partial<Settings>) => {
    setSettings((s) => {
      const n = { ...s, ...p };
      if (!n.ownedSkins.includes(n.skin)) n.skin = 'pro-tour'; // never equip an unowned skin
      applySkin(n.skin);
      setHapticsEnabled(n.haptics);
      void local.saveSettings(n);
      return n;
    });
  }, []);

  /** Resumable sync: each finished match is submitted with a stable idempotency key. */
  const syncNow = useCallback(async () => {
    if (!token) return;
    for (const m of Object.values(matchesRef.current)) {
      if (m.sync !== 'queued' && m.sync !== 'error') continue;
      if (!m.myParticipantId || !snapshot(m.draft).finished) continue;
      try {
        const res = await api<{ code: string; status: LocalMatch['serverStatus'] }>('/matches', {
          token,
          idempotencyKey: `submit:${m.draft.config.id}`,
          body: { config: m.draft.config, rounds: m.draft.rounds, myParticipantId: m.myParticipantId },
        });
        persist({ ...matchesRef.current, [m.draft.config.id]: { ...m, draft: { ...m.draft, locked: true }, sync: 'synced', code: res.code, serverStatus: res.status } });
      } catch (e) {
        if (isOffline(e)) return; // try again later
        persist({ ...matchesRef.current, [m.draft.config.id]: { ...m, sync: 'error', lastError: (e as Error).message } });
      }
    }
  }, [token, persist]);

  useEffect(() => {
    if (!ready || !token) return;
    void syncNow();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void syncNow());
    return () => sub.remove();
  }, [ready, token, syncNow]);

  const signIn = useCallback(async (t: ProviderToken) => {
    const res = await api<{ token: string; isNew: boolean; me: Me }>('/auth/signin', { body: t });
    await secure.setToken(res.token);
    setToken(res.token);
    setMe(res.me);
    // Local matches scored as "me" before signing in can now sync.
    const next = { ...matchesRef.current };
    for (const [k, m] of Object.entries(next)) if (m.myParticipantId && m.sync === 'local' && snapshot(m.draft).finished) next[k] = { ...m, sync: 'queued' };
    persist(next);
    return { isNew: res.isNew };
  }, [persist]);

  const signOut = useCallback(async () => {
    if (token) await api('/auth/signout', { method: 'POST', token }).catch(() => undefined);
    await secure.clearToken();
    setToken(null);
    setMe(null);
  }, [token]);

  const refreshMe = useCallback(async () => {
    if (token) setMe(await api<Me>('/me', { token }));
  }, [token]);

  const clearLocal = useCallback(async () => {
    persist({});
  }, [persist]);

  const value = useMemo(
    () => ({ ready, token, me, settings, matches, updateSettings, saveMatch, updateDraft, removeMatch, signIn, signOut, refreshMe, setMe, syncNow, clearLocal }),
    [ready, token, me, settings, matches, updateSettings, saveMatch, updateDraft, removeMatch, signIn, signOut, refreshMe, syncNow, clearLocal],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppProvider');
  return c;
}
