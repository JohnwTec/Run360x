import capacitorConfigRaw from '../../capacitor.config.ts?raw';
import androidMobileManifestRaw from '../../installers/android/mobile/AndroidManifest.xml?raw';
import androidTwaManifestRaw from '../../installers/android/mobile/twa-manifest.json?raw';
import androidMobileGradleRaw from '../../installers/android/mobile/build.gradle.kts?raw';
import androidAssetLinksRaw from '../../installers/android/mobile/assetlinks.json?raw';
import wearOsManifestRaw from '../../installers/android/wearos/AndroidManifest.xml?raw';
import wearOsGradleRaw from '../../installers/android/wearos/build.gradle.kts?raw';
import wearOsCapabilitiesRaw from '../../installers/android/wearos/wear_capabilities.xml?raw';

import iosInfoPlistRaw from '../../installers/apple/ios/Info.plist?raw';
import iosExportOptionsRaw from '../../installers/apple/ios/ExportOptions.plist?raw';
import iosPodfileRaw from '../../installers/apple/ios/Podfile?raw';
import iosAasaRaw from '../../installers/apple/ios/apple-app-site-association?raw';
import watchOsInfoPlistRaw from '../../installers/apple/watchos/Info.plist?raw';
import watchOsEntitlementsRaw from '../../installers/apple/watchos/Run360xWatch.entitlements?raw';
import watchOsConnectivityRaw from '../../installers/apple/watchos/WatchConnectivityConfig.json?raw';

import hyperOsMobileManifestRaw from '../../installers/xiaomi-hyperos/mobile/manifest.json?raw';
import hyperOsBuildRaw from '../../installers/xiaomi-hyperos/mobile/hyperos-build.json?raw';
import hyperOsGetAppsRaw from '../../installers/xiaomi-hyperos/mobile/mi-getapps-metadata.json?raw';
import hyperOsVelaManifestRaw from '../../installers/xiaomi-hyperos/smartwatch-vela/manifest.json?raw';
import hyperOsVelaAppUxRaw from '../../installers/xiaomi-hyperos/smartwatch-vela/src/app.ux?raw';
import hyperOsVelaWorkoutUxRaw from '../../installers/xiaomi-hyperos/smartwatch-vela/src/pages/workout/workout.ux?raw';

export type EcosystemId = 'android' | 'apple' | 'xiaomi';
export type DeviceTarget = 'mobile' | 'watch';

export interface InstallerFileEntry {
  id: string;
  filename: string;
  repoPath: string;
  description: string;
  mimeType: string;
  content: string;
}

export interface PlatformPackageSpec {
  ecosystem: EcosystemId;
  device: DeviceTarget;
  title: string;
  subtitle: string;
  packageId: string;
  outputFormat: string;
  minOs: string;
  buildTool: string;
  buildCommand: string;
  steps: string[];
  files: InstallerFileEntry[];
}

export const PLATFORM_INSTALLER_SPECS: Record<
  EcosystemId,
  Record<DeviceTarget, PlatformPackageSpec>
> = {
  android: {
    mobile: {
      ecosystem: 'android',
      device: 'mobile',
      title: 'Android Celular',
      subtitle: 'APK / AAB (Google Play) via Bubblewrap TWA ou Capacitor',
      packageId: 'com.run360x.app',
      outputFormat: '.apk / .aab',
      minOs: 'Android 8.0+ (API 26)',
      buildTool: 'Android Studio / Bubblewrap CLI',
      buildCommand:
        'npm run build && npx cap sync android && bubblewrap build',
      steps: [
        'Para instalação imediata sem loja, use o botão Instalar PWA abaixo (Chrome ou Samsung Internet).',
        'Para gerar o pacote .apk ou .aab da Google Play, use twa-manifest.json com Bubblewrap CLI ou capacitor.config.ts no Android Studio.',
        'Publique assetlinks.json em /.well-known/assetlinks.json com o SHA-256 do seu keystore para abrir em tela cheia sem barra do navegador.',
      ],
      files: [
        {
          id: 'android-manifest',
          filename: 'AndroidManifest.xml',
          repoPath: 'installers/android/mobile/AndroidManifest.xml',
          description: 'Permissões de GPS em segundo plano, BLE e Health Connect',
          mimeType: 'application/xml',
          content: androidMobileManifestRaw,
        },
        {
          id: 'android-twa',
          filename: 'twa-manifest.json',
          repoPath: 'installers/android/mobile/twa-manifest.json',
          description: 'Descritor Bubblewrap para gerar APK/AAB direto do PWA',
          mimeType: 'application/json',
          content: androidTwaManifestRaw,
        },
        {
          id: 'android-gradle',
          filename: 'build.gradle.kts',
          repoPath: 'installers/android/mobile/build.gradle.kts',
          description: 'Script Gradle (SDK 35) com Wearable Data Layer e Location',
          mimeType: 'text/plain',
          content: androidMobileGradleRaw,
        },
        {
          id: 'android-assetlinks',
          filename: 'assetlinks.json',
          repoPath: 'installers/android/mobile/assetlinks.json',
          description: 'Digital Asset Links para verificação do domínio TWA',
          mimeType: 'application/json',
          content: androidAssetLinksRaw,
        },
        {
          id: 'capacitor-config-android',
          filename: 'capacitor.config.ts',
          repoPath: 'capacitor.config.ts',
          description: 'Configuração nativa compartilhada Capacitor (Android/iOS)',
          mimeType: 'text/plain',
          content: capacitorConfigRaw,
        },
      ],
    },
    watch: {
      ecosystem: 'android',
      device: 'watch',
      title: 'Android Smartwatch (Wear OS)',
      subtitle: 'Galaxy Watch 4–7, Pixel Watch e TicWatch com GPS + Health Services',
      packageId: 'com.run360x.app.wear',
      outputFormat: '.apk / .aab (Wear OS)',
      minOs: 'Wear OS 3.0+ (API 30)',
      buildTool: 'Android Studio (Compose for Wear OS)',
      buildCommand: './gradlew :wear:assembleRelease',
      steps: [
        'Importe os arquivos de installers/android/wearos/ como módulo :wear no projeto Android Studio.',
        'Compile o pacote Wear OS com ./gradlew :wear:assembleRelease para gerar o instalador do relógio.',
        'Instale via Google Play (mesmo applicationId do celular) ou sideload com adb install wear-release.apk.',
      ],
      files: [
        {
          id: 'wear-manifest',
          filename: 'AndroidManifest.xml',
          repoPath: 'installers/android/wearos/AndroidManifest.xml',
          description: 'Manifesto Wear OS standalone com GPS, sensores e Data Layer',
          mimeType: 'application/xml',
          content: wearOsManifestRaw,
        },
        {
          id: 'wear-gradle',
          filename: 'build.gradle.kts',
          repoPath: 'installers/android/wearos/build.gradle.kts',
          description: 'Dependências Compose for Wear OS, Health Services e Tiles',
          mimeType: 'text/plain',
          content: wearOsGradleRaw,
        },
        {
          id: 'wear-capabilities',
          filename: 'wear_capabilities.xml',
          repoPath: 'installers/android/wearos/wear_capabilities.xml',
          description: 'Capacidades de pareamento automático Celular ↔ Relógio',
          mimeType: 'application/xml',
          content: wearOsCapabilitiesRaw,
        },
      ],
    },
  },
  apple: {
    mobile: {
      ecosystem: 'apple',
      device: 'mobile',
      title: 'Apple iPhone / iPad (iOS)',
      subtitle: 'PWA Safari instantâneo ou IPA nativo (Xcode + HealthKit)',
      packageId: 'com.run360x.app',
      outputFormat: '.ipa (App Store / TestFlight)',
      minOs: 'iOS 16.0+',
      buildTool: 'Xcode 15+ & CocoaPods',
      buildCommand:
        'npm run build && npx cap sync ios && cd ios/App && pod install',
      steps: [
        'Para instalar agora sem App Store: abra no Safari, toque em Compartilhar e selecione "Adicionar à Tela de Início".',
        'Para compilar o instalador nativo .ipa, adicione a plataforma iOS com Capacitor, aplique Info.plist e Podfile de installers/apple/ios/.',
        'Exporte o pacote assinado usando ExportOptions.plist via Xcode Archive ou xcodebuild -exportArchive.',
      ],
      files: [
        {
          id: 'ios-info-plist',
          filename: 'Info.plist',
          repoPath: 'installers/apple/ios/Info.plist',
          description: 'Permissões de GPS em background, Apple HealthKit, Motion e BLE',
          mimeType: 'application/xml',
          content: iosInfoPlistRaw,
        },
        {
          id: 'ios-export-options',
          filename: 'ExportOptions.plist',
          repoPath: 'installers/apple/ios/ExportOptions.plist',
          description: 'Perfil de exportação Xcode para gerar .ipa (App Store/TestFlight)',
          mimeType: 'application/xml',
          content: iosExportOptionsRaw,
        },
        {
          id: 'ios-podfile',
          filename: 'Podfile',
          repoPath: 'installers/apple/ios/Podfile',
          description: 'Dependências CocoaPods do Capacitor iOS (GPS, Haptics, Notificações)',
          mimeType: 'text/plain',
          content: iosPodfileRaw,
        },
        {
          id: 'ios-aasa',
          filename: 'apple-app-site-association',
          repoPath: 'installers/apple/ios/apple-app-site-association',
          description: 'Universal Links para abrir rotas e desafios direto no app iOS',
          mimeType: 'application/json',
          content: iosAasaRaw,
        },
        {
          id: 'capacitor-config-ios',
          filename: 'capacitor.config.ts',
          repoPath: 'capacitor.config.ts',
          description: 'Configuração nativa compartilhada Capacitor (iOS/Android)',
          mimeType: 'text/plain',
          content: capacitorConfigRaw,
        },
      ],
    },
    watch: {
      ecosystem: 'apple',
      device: 'watch',
      title: 'Apple Watch (watchOS)',
      subtitle: 'App independente com HKWorkoutSession, Always-On e WatchConnectivity',
      packageId: 'com.run360x.app.watchkitapp',
      outputFormat: '.ipa Bundle (watchOS Target)',
      minOs: 'watchOS 10.0+ (Series 6 / SE 2 / Ultra)',
      buildTool: 'Xcode 15+ (WatchKit / SwiftUI)',
      buildCommand:
        'xcodebuild -scheme RUN360XWatch -destination generic/platform=watchOS archive',
      steps: [
        'No Xcode, adicione o target "Watch App for iOS App" com Bundle ID com.run360x.app.watchkitapp.',
        'Aplique Info.plist e Run360xWatch.entitlements para habilitar HKWorkoutSession em segundo plano e App Group compartilhado.',
        'Use WatchConnectivityConfig.json para sincronizar zonas Z1–Z5, pace, elevação e alertas táteis com o iPhone.',
      ],
      files: [
        {
          id: 'watchos-info-plist',
          filename: 'Info.plist',
          repoPath: 'installers/apple/watchos/Info.plist',
          description: 'Manifesto watchOS 10+ com workout-processing e Always-On Display',
          mimeType: 'application/xml',
          content: watchOsInfoPlistRaw,
        },
        {
          id: 'watchos-entitlements',
          filename: 'Run360xWatch.entitlements',
          repoPath: 'installers/apple/watchos/Run360xWatch.entitlements',
          description: 'Entitlements HealthKit Background Delivery e App Group compartilhado',
          mimeType: 'application/xml',
          content: watchOsEntitlementsRaw,
        },
        {
          id: 'watchos-connectivity',
          filename: 'WatchConnectivityConfig.json',
          repoPath: 'installers/apple/watchos/WatchConnectivityConfig.json',
          description: 'Mapa de telemetria 1 Hz para estrada, pista 400m/200m, esteira e trail',
          mimeType: 'application/json',
          content: watchOsConnectivityRaw,
        },
      ],
    },
  },
  xiaomi: {
    mobile: {
      ecosystem: 'xiaomi',
      device: 'mobile',
      title: 'Xiaomi HyperOS Celular',
      subtitle: 'Quick App (.rpk), APK GetApps, HyperConnect e Super Island',
      packageId: 'com.run360x.hyperos.quickapp',
      outputFormat: '.rpk (Quick App) / .apk (GetApps)',
      minOs: 'HyperOS 1.0 / 2.0 (MIUI 14+)',
      buildTool: 'Xiaomi QuickApp Toolkit (hap-toolkit) / Android Studio',
      buildCommand:
        'cd installers/xiaomi-hyperos/mobile && npx hap release',
      steps: [
        'Para instalação imediata no Mi Browser ou Chrome: clique em Instalar PWA abaixo e desative a restrição de bateria para o RUN360X nas configurações do HyperOS.',
        'Para empacotar como Xiaomi Quick App (.rpk), compile installers/xiaomi-hyperos/mobile/manifest.json usando hap-toolkit.',
        'Para publicar na Xiaomi GetApps, utilize o APK Android junto aos metadados de mi-getapps-metadata.json e hyperos-build.json.',
      ],
      files: [
        {
          id: 'hyperos-mobile-manifest',
          filename: 'manifest.json',
          repoPath: 'installers/xiaomi-hyperos/mobile/manifest.json',
          description: 'Manifesto Xiaomi Quick App (.rpk) com GPS e sensores em background',
          mimeType: 'application/json',
          content: hyperOsMobileManifestRaw,
        },
        {
          id: 'hyperos-build',
          filename: 'hyperos-build.json',
          repoPath: 'installers/xiaomi-hyperos/mobile/hyperos-build.json',
          description: 'Integração HyperConnect, Super Island ao vivo e guia de bateria',
          mimeType: 'application/json',
          content: hyperOsBuildRaw,
        },
        {
          id: 'hyperos-getapps',
          filename: 'mi-getapps-metadata.json',
          repoPath: 'installers/xiaomi-hyperos/mobile/mi-getapps-metadata.json',
          description: 'Ficha técnica e justificativas de privacidade para Xiaomi GetApps',
          mimeType: 'application/json',
          content: hyperOsGetAppsRaw,
        },
      ],
    },
    watch: {
      ecosystem: 'xiaomi',
      device: 'watch',
      title: 'Xiaomi Smartwatch (HyperOS Vela)',
      subtitle: 'Xiaomi Watch S3 / S4 e Smart Band 9 Pro em tela circular 466×466',
      packageId: 'com.run360x.vela.watch',
      outputFormat: '.rpk (HyperOS Vela OS)',
      minOs: 'Xiaomi HyperOS Vela (Platform 1000+)',
      buildTool: 'Xiaomi Vela QuickApp IDE (AIoT IDE)',
      buildCommand:
        'cd installers/xiaomi-hyperos/smartwatch-vela && npx aiot-toolkit release',
      steps: [
        'Abra a pasta installers/xiaomi-hyperos/smartwatch-vela/ na Xiaomi Vela QuickApp IDE (AIoT IDE).',
        'Execute Build -> Release para gerar o pacote instalável .rpk otimizado para tela circular 466×466.',
        'Transfira o .rpk para o Xiaomi Watch S3/S4 via Mi Fitness ou Xiaomi Watch Debug Bridge (para relógios Xiaomi Watch 2/2 Pro com Wear OS, use a aba Android -> Smartwatch).',
      ],
      files: [
        {
          id: 'vela-manifest',
          filename: 'manifest.json',
          repoPath: 'installers/xiaomi-hyperos/smartwatch-vela/manifest.json',
          description: 'Manifesto Vela OS (deviceTypeList: watch, 466px, GPS e HR)',
          mimeType: 'application/json',
          content: hyperOsVelaManifestRaw,
        },
        {
          id: 'vela-app-ux',
          filename: 'app.ux',
          repoPath: 'installers/xiaomi-hyperos/smartwatch-vela/src/app.ux',
          description: 'Canal @system.interconnect para sincronização com celular Xiaomi',
          mimeType: 'text/plain',
          content: hyperOsVelaAppUxRaw,
        },
        {
          id: 'vela-workout-ux',
          filename: 'workout.ux',
          repoPath:
            'installers/xiaomi-hyperos/smartwatch-vela/src/pages/workout/workout.ux',
          description: 'Tela nativa de corrida no pulso com GPS, BPM, zonas Z1–Z5 e vibração',
          mimeType: 'text/plain',
          content: hyperOsVelaWorkoutUxRaw,
        },
      ],
    },
  },
};
