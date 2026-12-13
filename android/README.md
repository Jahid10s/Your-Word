# Your Word — Native Android App (`com.NenoVex.yourword`)

- **Application Name**: `Your Word`
- **Package Name (`applicationId` / `namespace`)**: `com.NenoVex.yourword`
- **Minimum SDK**: `28` (Android 9)
- **Compile & Target SDK**: `36` (Android 16)
- **Bundled Web Assets**: `android/app/src/main/assets/www/` (loaded locally via `WebViewAssetLoader` at `https://appassets.androidplatform.net/index.html`, so the app UI boots instantly even offline)

## Prerequisites (Local Machine, Android Studio, or CI)
1. Node.js 20+ (only needed when rebuilding `dist/` via `npm run android:sync`)
2. JDK 17 (`JAVA_HOME`)
3. Android SDK (`ANDROID_HOME`) with:
   - `platforms;android-36`
   - `build-tools;36.0.0`
4. Gradle 8.11.1 or Android Studio (or push this repository to GitHub to run `.github/workflows/android-apk.yml` and download built Debug & Release APKs automatically).

## 1. Sync Web App Bundle Into Android Assets
Run from the project root whenever you change `src/`:
```bash
npm run android:sync
```

## 2. Configure Release Keystore Signing
Generate a release keystore on your build machine (keep keystore and passwords private):
```bash
keytool -genkey -v -keystore android/release-keystore.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias yourword-release
```
Copy `android/keystore.properties.example` to `android/keystore.properties` (excluded from VCS) and fill in your passwords, or export `YOURWORD_KEYSTORE_PATH`, `YOURWORD_KEYSTORE_PASSWORD`, `YOURWORD_KEY_ALIAS`, and `YOURWORD_KEY_PASSWORD`.

## 3. Register `com.NenoVex.yourword` in Firebase Console
1. Open **Firebase Console → Project Settings** for project `single-xerocopy-67jcg`.
2. Add an Android app with package name `com.NenoVex.yourword`.
3. Add both your debug and release SHA-1 certificate fingerprints (`keytool -list -v -keystore ...`) so Android Credential Manager ID tokens (`144309968286-j4ut48bkv7uvhembevnpvek1b28d6tr2.apps.googleusercontent.com`) are trusted by Firebase Auth.

## 4. Build & Install APK
From the project root:
```bash
bash android/build-apk.sh
```
Or from `/android`:
```bash
gradle assembleDebug assembleRelease
```
Then install and launch:
```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb shell am start -n com.NenoVex.yourword/.MainActivity
```
