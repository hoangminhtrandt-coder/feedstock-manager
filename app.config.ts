import fs from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const GOOGLE_SERVICES_JSON = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
const GOOGLE_SERVICE_INFO_PLIST =
  process.env.GOOGLE_SERVICE_INFO_PLIST ?? './GoogleService-Info.plist';

const hasAndroidGoogleFile = fs.existsSync(path.resolve(__dirname, GOOGLE_SERVICES_JSON));
const hasIosGoogleFile = fs.existsSync(path.resolve(__dirname, GOOGLE_SERVICE_INFO_PLIST));
const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;

function buildGoogleSignInPlugin(): string | [string, { iosUrlScheme: string }] | null {
  if (hasAndroidGoogleFile || hasIosGoogleFile) {
    return '@react-native-google-signin/google-signin';
  }
  if (iosUrlScheme && iosUrlScheme.startsWith('com.googleusercontent.apps.')) {
    return [
      '@react-native-google-signin/google-signin',
      {
        iosUrlScheme,
      },
    ];
  }
  return null;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const googlePlugin = buildGoogleSignInPlugin();
  const basePlugins = (config.plugins ?? []).filter((plugin) => {
    const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
    return pluginName !== '@react-native-google-signin/google-signin';
  });

  if (googlePlugin) {
    basePlugins.push(googlePlugin);
  }

  const existingUrlTypes = Array.isArray(config.ios?.infoPlist?.CFBundleURLTypes)
    ? config.ios.infoPlist.CFBundleURLTypes
    : [];

  const needsManualIosUrlScheme =
    !hasIosGoogleFile &&
    Boolean(iosUrlScheme && iosUrlScheme.startsWith('com.googleusercontent.apps.'));

  const extraUrlTypes = needsManualIosUrlScheme && iosUrlScheme
    ? [
        ...existingUrlTypes,
        {
          CFBundleURLSchemes: [iosUrlScheme],
        },
      ]
    : existingUrlTypes;

  return {
    ...config,
    name: 'FeedStock Manager',
    slug: 'feedstock-manager',
    version: '1.0.0',
    orientation: 'default',
    icon: './assets/images/icon.png',
    scheme: 'feedstockmanager',
    userInterfaceStyle: 'automatic',
    ios: {
      ...config.ios,
      supportsTablet: true,
      bundleIdentifier: process.env.EXPO_PUBLIC_IOS_BUNDLE_ID ?? 'com.feedstockmanager.app',
      icon: './assets/images/icon.png',
      ...(hasIosGoogleFile ? { googleServicesFile: GOOGLE_SERVICE_INFO_PLIST } : {}),
      infoPlist: {
        ...config.ios?.infoPlist,
        ITSAppUsesNonExemptEncryption: false,
        UIDesignRequiresCompatibility: true,
        ...(extraUrlTypes.length > 0 ? { CFBundleURLTypes: extraUrlTypes } : {}),
      },
    },
    android: {
      ...config.android,
      package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE ?? 'com.feedstockmanager.app',
      ...(hasAndroidGoogleFile ? { googleServicesFile: GOOGLE_SERVICES_JSON } : {}),
      softwareKeyboardLayoutMode: 'resize',
      adaptiveIcon: {
        backgroundColor: '#14532D',
        foregroundImage: './assets/images/android-icon-foreground.png',
        backgroundImage: './assets/images/android-icon-background.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    web: {
      output: 'single',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      ...basePlugins.filter((plugin) => {
        const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;
        return pluginName !== 'expo-splash-screen';
      }),
      [
        'expo-splash-screen',
        {
          backgroundColor: '#14532D',
          image: './assets/images/splash-icon.png',
          imageWidth: 96,
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: false,
    },
    extra: {
      appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
      eas: {
        projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID ?? '',
      },
    },
  };
};
