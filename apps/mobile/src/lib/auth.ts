import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';

export interface ProviderToken {
  provider: 'apple' | 'google';
  idToken: string;
  nonce?: string;
  authorizationCode?: string;
  displayName?: string;
}

/** Apple: send SHA-256(rawNonce) to Apple, rawNonce to our server, which re-hashes and compares. */
export async function appleToken(): Promise<ProviderToken | null> {
  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const cred = await AppleAuthentication.signInAsync({
      nonce: hashed,
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
    if (!cred.identityToken) return null;
    const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ') || undefined;
    return { provider: 'apple', idToken: cred.identityToken, nonce: rawNonce, authorizationCode: cred.authorizationCode ?? undefined, displayName: name };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
}

let googleConfigured = false;
export async function googleToken(): Promise<ProviderToken | null> {
  if (!googleConfigured) {
    GoogleSignin.configure({
      iosClientId: Constants.expoConfig?.extra?.googleIosClientId || undefined,
      webClientId: Constants.expoConfig?.extra?.googleWebClientId || undefined,
    });
    googleConfigured = true;
  }
  const res = await GoogleSignin.signIn();
  if (!isSuccessResponse(res) || !res.data.idToken) return null;
  // The native Google SDK does not accept a caller nonce; the server validates
  // signature, issuer, audience and expiry, and checks a nonce when one is present.
  return { provider: 'google', idToken: res.data.idToken, displayName: res.data.user.name ?? undefined };
}

export const appleAvailable = () => AppleAuthentication.isAvailableAsync();
