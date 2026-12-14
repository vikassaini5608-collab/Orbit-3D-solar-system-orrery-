# Helios Orrery — 3D Solar System & Exoplanet Orbital Observatory

Interactive 3D solar system and exoplanet orbital Orrery built with Three.js, React, TypeScript, and Tailwind CSS, packaged with Capacitor for Android Debug APK releases via GitHub Actions.

## Viewing Commit Status Checks & Debug Logs on GitHub

Every push to `main` automatically triggers the **Android Debug Build & Release** workflow (`.github/workflows/android-debug-release.yml`).

1. Open your repository on GitHub and look next to the latest commit hash in the file header bar:
   - **Yellow dot**: Workflow is currently running type-check, tests, and Android Gradle build.
   - **Green checkmark**: Build succeeded and the APK was published to **Releases**.
   - **Red cross**: A step failed.
2. Click the status icon next to the commit hash (or open the **Actions** tab) and click **Details** to inspect live build and debug logs for every step (`npm run lint`, unit tests, `vite build`, `cap sync android`, and `./gradlew assembleDebug`).
3. You can also trigger a manual build anytime under **Actions → Android Debug Build & Release → Run workflow**.

## Downloading & Installing the Android APK from GitHub Releases

1. Open the **Releases** section on the right sidebar of your GitHub repository.
2. Open the **Helios Orrery Debug APK (`debug-latest`)** release.
3. Under **Assets**, download **`Helios-Orrery-debug.apk`** onto your Android device.
4. Tap the downloaded APK file to install (allow **Install unknown apps** if prompted by Android).

## Local Development & Verification

```bash
npm install
npm run dev        # Start local Vite dev server on http://localhost:3000
npm run lint       # Run TypeScript checks
npm test           # Run orbital physics, trails & discovery catalog tests
npm run build      # Build production web assets into dist/
```
