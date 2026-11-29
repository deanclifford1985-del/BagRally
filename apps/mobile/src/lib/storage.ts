import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { MatchDraft } from '@bagrally/shared';
import type { SkinId } from '@/theme/skins';

/** Session token lives in the iOS Keychain; everything else is non-secret local data. */
const TOKEN_KEY = 'bagrally.session';
export const secure = {
  getToken: () => SecureStore.getItemAsync(TOKEN_KEY),
  setToken: (t: string) => SecureStore.setItemAsync(TOKEN_KEY, t, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
  clearToken: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};

export interface LocalMatch {
  draft: MatchDraft;
  /** Which participant slot is "me" on this device (null for pure guest scoring). */
  myParticipantId: string | null;
  sync: 'local' | 'queued' | 'synced' | 'error';
  serverStatus?: 'pending' | 'confirmed' | 'voided';
  code?: string;
  lastError?: string;
}

export interface Settings {
  haptics: boolean;
  onboarded: boolean;
  flipView: boolean;
  /** Equipped skin. Pro Tour on first launch. */
  skin: SkinId;
  /** Cached StoreKit entitlements so owned skins work offline; refreshed from the store. */
  ownedSkins: SkinId[];
}

export const DEFAULT_SETTINGS: Settings = { haptics: true, onboarded: false, flipView: false, skin: 'pro-tour', ownedSkins: ['pro-tour'] };

const K = {
  matches: 'bagrally.matches.v1',
  settings: 'bagrally.settings.v1',
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const local = {
  loadMatches: () => readJson<Record<string, LocalMatch>>(K.matches, {}),
  saveMatches: (m: Record<string, LocalMatch>) => AsyncStorage.setItem(K.matches, JSON.stringify(m)),
  loadSettings: async () => ({ ...DEFAULT_SETTINGS, ...(await readJson<Partial<Settings>>(K.settings, {})) }),
  saveSettings: (s: Settings) => AsyncStorage.setItem(K.settings, JSON.stringify(s)),
};
