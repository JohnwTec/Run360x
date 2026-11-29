# RUN360X — Pacotes e Arquivos de Instalação Multiplataforma

Este diretório reúne os arquivos de configuração, manifestos e descritores de empacotamento para **Celular** e **Smartwatch** nos ecossistemas **Android**, **Apple** e **Xiaomi HyperOS**.

---

## 1. Android

### Celular (`installers/android/mobile/` + `capacitor.config.ts`)
- `AndroidManifest.xml`: Permissões nativas de GPS em primeiro/segundo plano, sensores cardíacos BLE, Health Connect e serviço contínuo de telemetria.
- `twa-manifest.json`: Descritor Bubblewrap para gerar `.apk` e `.aab` (Google Play) a partir do PWA.
- `build.gradle.kts`: Configuração Gradle (SDK 26–35) com Play Services Location, Wearable Data Layer e Health Connect.
- `assetlinks.json`: Digital Asset Links para hospedar em `/.well-known/assetlinks.json` e remover a barra do navegador no TWA.

**Como compilar `.apk` / `.aab`:**
```bash
# Opção A — TWA (Bubblewrap)
npm i -g @bubblewrap/cli
cd installers/android/mobile
bubblewrap build

# Opção B — Capacitor Nativo
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android && npx cap sync android
npx cap open android
```

### Smartwatch — Wear OS (`installers/android/wearos/`)
- `AndroidManifest.xml`: Declaração `android.hardware.type.watch`, modo independente (`standalone=true`), GPS e Health Services.
- `build.gradle.kts`: Projeto Wear OS 3.0+ (`minSdk 30`) com Compose for Wear OS e `health-services-client`.
- `wear_capabilities.xml`: Capacidades do `CapabilityClient` para parear com o app celular.

**Como compilar para Wear OS:**
Importe o módulo Wear no Android Studio junto ao app Android (`com.run360x.app`), gere o `.aab` / `.apk` do relógio e instale via Google Play ou `adb install wear-release.apk`.

---

## 2. Apple

### Celular — iOS (`installers/apple/ios/` + `capacitor.config.ts`)
- `Info.plist`: Permissões obrigatórias de GPS (`NSLocationAlwaysAndWhenInUseUsageDescription`), Apple HealthKit, CoreMotion e Bluetooth BLE, além de `UIBackgroundModes`.
- `ExportOptions.plist`: Descritor do `xcodebuild -exportArchive` para gerar `.ipa` assinado (App Store / TestFlight).
- `Podfile`: Dependências CocoaPods do Capacitor iOS.
- `apple-app-site-association`: Universal Links para hospedar em `/.well-known/apple-app-site-association`.

**Como compilar `.ipa` (macOS + Xcode 15+):**
```bash
npm install @capacitor/core @capacitor/cli @capacitor/ios
npm run build
npx cap add ios && npx cap sync ios
cd ios/App && pod install
xcodebuild -workspace App.xcworkspace -scheme App -configuration Release archive -archivePath build/RUN360X.xcarchive
xcodebuild -exportArchive -archivePath build/RUN360X.xcarchive -exportPath build/ipa -exportOptionsPlist ../../installers/apple/ios/ExportOptions.plist
```

### Smartwatch — watchOS (`installers/apple/watchos/`)
- `Info.plist`: App watchOS 10+ independente (`WKRunsIndependentlyOfCompanionApp`) com `WKBackgroundModes: workout-processing` e Always-On Display.
- `Run360xWatch.entitlements`: Entitlements de HealthKit em segundo plano e App Group compartilhado (`group.com.run360x.shared`).
- `WatchConnectivityConfig.json`: Mapa de sincronização em 1 Hz entre Apple Watch e iPhone para os 5 modos de corrida.

**Como compilar para Apple Watch:**
No Xcode, adicione um target **Watch App for iOS App** (`com.run360x.app.watchkitapp`), associe o `Info.plist` e `Run360xWatch.entitlements` de `installers/apple/watchos/` e publique junto ao bundle iOS.

---

## 3. Xiaomi HyperOS

### Celular — HyperOS (`installers/xiaomi-hyperos/mobile/`)
- `manifest.json`: Manifesto oficial de **Xiaomi Quick App (`.rpk`)** com GPS e sensores em segundo plano.
- `hyperos-build.json`: Configuração de empacotamento HyperOS 1.0/2.0, integração **HyperConnect**, notificações **Super Island** e política de bateria para GPS contínuo.
- `mi-getapps-metadata.json`: Metadados de publicação na **Xiaomi GetApps**.

**Como gerar `.rpk` (Quick App) ou `.apk` HyperOS:**
```bash
# Quick App (.rpk)
npm i -g hap-toolkit
cd installers/xiaomi-hyperos/mobile
hap release

# APK HyperOS / GetApps
# Utilize o mesmo pipeline Android APK/AAB de installers/android/mobile/
```

### Smartwatch — HyperOS Vela OS (`installers/xiaomi-hyperos/smartwatch-vela/`)
- `manifest.json`: Manifesto Vela OS (`deviceTypeList: ["watch"]`, tela circular `466×466`, `minPlatformVersion: 1000`).
- `src/app.ux`: Entrada do app wearable com canal `@system.interconnect` para sincronização com o celular Xiaomi.
- `src/pages/workout/workout.ux`: Tela nativa de corrida no pulso com GPS (`@system.geolocation`), frequência cardíaca + zonas Z1–Z5 (`@system.sensor`) e alerta tátil (`@system.vibrator`).

**Como compilar `.rpk` para Xiaomi Watch (S3/S4/Band 9 Pro):**
Abra a pasta `installers/xiaomi-hyperos/smartwatch-vela/` no **Xiaomi Vela QuickApp IDE (AIoT IDE)**, execute **Build -> Release `.rpk`** e instale no relógio via Mi Fitness / Debug Bridge.
