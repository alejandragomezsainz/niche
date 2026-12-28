// The app's native settings. Name and bundle ID come from niche.config.ts.
import type { ExpoConfig } from 'expo/config';

// Expo loads this file without TypeScript support for the files it imports, so register it first.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('tsx/cjs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { app } = require('./niche.config') as typeof import('./niche.config');

const LOCATION_TEXT =
  `${app.APP_NAME} uses your location only when you tap Check in, to confirm you are at the place. ` +
  'Your exact position is never stored or shown to anyone.';

const config: ExpoConfig = {
  name: app.APP_NAME,
  slug: 'niche',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'niche',
  userInterfaceStyle: 'automatic',
  runtimeVersion: { policy: 'appVersion' },
  ios: {
    bundleIdentifier: app.BUNDLE_ID,
    supportsTablet: false,
    icon: './assets/expo.icon',
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      NSLocationWhenInUseUsageDescription: LOCATION_TEXT,
      NSLocationTemporaryUsageDescriptionDictionary: {
        checkin: 'Check-ins need your precise location for a moment to confirm you are at the place.',
      },
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
      ],
    },
  },
  android: {
    package: app.BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#0B1630',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    blockedPermissions: ['android.permission.ACCESS_BACKGROUND_LOCATION'],
    predictiveBackGestureEnabled: false,
  },
  web: { output: 'single', favicon: './assets/images/favicon.png' },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: '#0B1630', image: './assets/images/splash-icon.png', imageWidth: 76 }],
    'expo-font',
    'expo-video',
    'expo-localization',
    'expo-sqlite',
    'react-native-compressor',
    ['expo-location', {
      locationWhenInUsePermission: LOCATION_TEXT,
      isIosBackgroundLocationEnabled: false,
      isAndroidBackgroundLocationEnabled: false,
      isAndroidForegroundServiceEnabled: false,
    }],
    ['expo-image-picker', {
      photosPermission: 'Choose photos and videos to post, and your profile photo.',
      cameraPermission: 'Take a photo or video to post.',
      microphonePermission: 'Record sound with videos you post.',
    }],
    ['expo-notifications', { color: '#0B1630' }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID || app.EAS_PROJECT_ID || undefined },
  },
};

export default config;
