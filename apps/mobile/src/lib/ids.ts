import * as Crypto from 'expo-crypto';
/** Stable ids for matches, rounds, throws and actions (safe for offline sync). */
export const newId = () => Crypto.randomUUID();
