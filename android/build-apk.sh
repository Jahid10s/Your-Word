#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "[1/2] Building and syncing Your Word web bundle into android/app/src/main/assets/www..."
npm run android:sync

echo "[2/2] Building Android APK with Gradle..."
cd "$ROOT_DIR/android"
if [ -x "./gradlew" ]; then
  ./gradlew assembleDebug assembleRelease
elif command -v gradle >/dev/null 2>&1; then
  gradle assembleDebug assembleRelease
else
  echo "Error: Neither ./gradlew nor system 'gradle' was found. Install Gradle 8.11.1 or open /android in Android Studio."
  exit 1
fi

echo "Done! APKs generated under android/app/build/outputs/apk/"
