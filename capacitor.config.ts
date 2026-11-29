/**
 * Capacitor Native Packaging Configuration — RUN360X
 * Generates native Android (APK/AAB) and Apple iOS (Xcode/IPA) projects from Vite `dist/`.
 *
 * Usage:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
 *   npm run build
 *   npx cap add android && npx cap add ios
 *   npx cap sync
 */
const config = {
  appId: 'com.run360x.app',
  appName: 'RUN360X',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#020617',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: false,
  },
  android: {
    path: 'android',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#020617',
  },
  ios: {
    path: 'ios',
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    backgroundColor: '#020617',
    limitsNavigationsToAppBoundDomains: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#020617',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#020617',
    },
    Geolocation: {
      enableHighAccuracy: true,
    },
  },
};

export default config;
