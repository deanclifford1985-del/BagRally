import type { ExpoConfig } from 'expo/config';

/**
 * Native capabilities and identifiers are configured here (no hand-edited ios/ folder).
 * Values come from environment variables so EAS profiles can differ.
 */
const BUNDLE_ID = process.env.BAGRALLY_BUNDLE_ID ?? 'com.bagrally.app';
const GOOGLE_IOS_URL_SCHEME = process.env.GOOGLE_IOS_URL_SCHEME ?? 'com.googleusercontent.apps.REPLACE_ME';

const config: ExpoConfig = {
  name: 'BagRally',
  slug: 'bagrally',
  scheme: 'bagrally',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    buildNumber: '1',
    supportsTablet: false,
    usesAppleSignIn: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: { CFBundleAllowMixedLocalizations: true },
    privacyManifests: {
      NSPrivacyCollectedDataTypes: [],
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
      ],
    },
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-apple-authentication',
    ['@react-native-google-signin/google-signin', { iosUrlScheme: GOOGLE_IOS_URL_SCHEME }],
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID ?? '',
    googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID ?? '',
    eas: { projectId: process.env.EAS_PROJECT_ID ?? undefined },
  },
};

export default config;
