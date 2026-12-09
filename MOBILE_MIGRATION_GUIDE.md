# Vouchly Mobile Migration Guide (Capacitor — Android & iOS)

This guide documents how Vouchly's existing Next.js + Supabase + Vercel web application is packaged as native Android and iOS mobile apps using **Capacitor**, without modifying any core application logic, API routes, or Supabase database schema.

---

## 1. Existing Frontend Framework & Architecture

- **Framework**: Next.js `16.5.0` (App Router) + React `19.3.1` + Tailwind CSS `4.x`
- **Build Command**: `npm run build` (`next build`)
- **Web Build Output**: `.next` (hosted on Vercel at `https://vouchly-two.vercel.app`)
- **Why Capacitor uses `server.url`**:
  Vouchly uses Next.js Server Components, middleware (`src/middleware.ts`), and 12+ `/api/*` Route Handlers (`/api/content`, `/api/media/signed-url`, `/api/content/[contentId]/approvals`, etc.). Pointing Capacitor's WebView at the live HTTPS Vercel deployment preserves 100% of Vercel SSR, API routes, and Supabase SSR cookie sessions while keeping a dark-mode offline fallback page in `capacitor-web/index.html`.

---

## 2. Capacitor Configuration & Installed Dependencies

### Installed Packages (`package.json`)
- `@capacitor/core`
- `@capacitor/android`
- `@capacitor/ios`
- `@capacitor/cli` (devDependency)

### Configuration (`capacitor.config.json`)
- **App Name**: `Vouchly`
- **App ID / Bundle Identifier**: `com.vouchly.app`
- **Web Directory (Offline Fallback)**: `capacitor-web`
- **Live Server URL**: `https://vouchly-two.vercel.app` (`cleartext: false`, `androidScheme: "https"`)
- **Background Color**: `#000000` (dark mode)

*(Note: `capacitor.config.json` is used instead of `.ts` for native compatibility with TypeScript 7.x and Node 22.)*

### Useful Scripts
```bash
npm run build        # Build Next.js web app
npm run cap:sync     # Sync web fallback assets & config to android/ and ios/
npm run cap:android  # Open android/ project in Android Studio
npm run cap:ios      # Open ios/ project in Xcode (macOS only)
```

---

## 3. Android Build Process (Windows / Android Studio)

### Prerequisites
1. Install **Android Studio** (includes Android SDK and JDK 17/21).
2. Ensure Android SDK Platform (API 34/35) and Build-Tools are installed via **Android Studio → SDK Manager**.

### Permissions Configured (`android/app/src/main/AndroidManifest.xml`)
- `android.permission.INTERNET` — Required for Vercel & Supabase connectivity.
- `android.permission.RECORD_AUDIO` — Required for client voice-note feedback.
- `android:screenOrientation="portrait"` — Locks mobile layout to portrait orientation.

### Opening in Android Studio
```bash
npm run cap:sync
npm run cap:android
```
Wait for Gradle sync to finish in Android Studio.

### Generating a Debug APK (For Direct Testing on Your Phone)
- **Via Android Studio**:
  1. Go to **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
  2. Click **locate** in the notification, or open `android/app/build/outputs/apk/debug/app-debug.apk`.
- **Via Command Line (PowerShell)**:
  ```powershell
  cd android
  .\gradlew.bat assembleDebug
  ```
  Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Installing the APK on a Physical Android Phone
1. **Option A (USB / Android Studio)**: Enable **Developer Options → USB Debugging** on your Android phone, connect via USB, select your device in Android Studio, and click **Run ▶**.
2. **Option B (Direct APK Transfer)**: Copy `app-debug.apk` to your phone (USB, Google Drive, or messaging), tap the file on your phone, allow **"Install unknown apps"** if prompted, and install **Vouchly**.

### Generating a Release APK & Android App Bundle (AAB for Google Play)
> **Security Rule**: Never commit `.jks` / `.keystore` files or keystore passwords to GitHub. (`.gitignore` already excludes `*.jks` and `*.keystore`.)

1. In Android Studio, go to **Build → Generate Signed Bundle / APK**.
2. Choose **Android App Bundle** (for Google Play) or **APK** (for direct release distribution).
3. Click **Create new...** to generate a keystore stored **outside** the repository, and save your keystore password & alias securely in a password manager.
4. Select the **release** build variant and build:
   - **AAB output**: `android/app/build/outputs/bundle/release/app-release.aab`
   - **Release APK output**: `android/app/build/outputs/apk/release/app-release.apk`

---

## 4. iOS Readiness & Future App Store Builds (Without a Mac)

The `ios/` Capacitor project is already generated with:
- **Bundle Identifier**: `com.vouchly.app`
- **Display Name**: `Vouchly`
- **Safe-area handling**: `contentInset: "automatic"` + `viewport-fit=cover`
- **App Store Usage Descriptions** (`ios/App/App/Info.plist`):
  - `NSMicrophoneUsageDescription` (voice feedback)
  - `NSPhotoLibraryUsageDescription` (content uploads)

### Building iOS Without Owning a Mac
You cannot compile an iOS `.ipa` locally on Windows. When ready for TestFlight / App Store:
1. **Cloud macOS Build Services**:
   - **Codemagic** (connects directly to GitHub, supports Capacitor iOS builds & TestFlight upload).
   - **GitHub Actions (`macos-latest` runner)** with `xcodebuild` + Fastlane.
   - **Ionic Appflow** (managed Capacitor cloud builds).
2. **Requirements**: An **Apple Developer Program** account (\$99/year), App Store Connect app record for `com.vouchly.app`, and signing certificates/provisioning profiles.

---

## 5. Supabase Compatibility & Mobile Auth Considerations

### Do You Need to Change the Supabase Database?
**No.** Your existing tables, RLS policies, storage buckets, and edge/API logic require **zero database changes**.

### Supabase Auth Settings (Dashboard Only)
- Because Capacitor loads `https://vouchly-two.vercel.app`, your existing Vercel redirect URL (`https://vouchly-two.vercel.app/auth/callback`) continues to work for email/password login and standard web sessions.
- **Important Note for Google OAuth**: Google blocks OAuth sign-in inside embedded WebViews (`disallowed_useragent`) on some devices. If you encounter a Google OAuth WebView block on Android/iOS:
  1. Add a custom URL scheme (e.g. `com.vouchly.app://auth/callback`) in **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
  2. Install `@capacitor/browser` and `@capacitor/app` to open Google OAuth in Chrome Custom Tabs / SFSafariViewController and deep-link back into Vouchly.

### Environment Variables
Only public keys are used in the frontend (hosted on Vercel):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Never embed `SUPABASE_SERVICE_ROLE_KEY` in the mobile app.

---

## 6. Troubleshooting

- **Offline / Blank Screen**: Confirm `https://vouchly-two.vercel.app` is reachable from the phone's browser. If offline, Capacitor automatically displays `capacitor-web/index.html` with a **Retry** button.
- **Voice Recording Not Working on Android**: Ensure you granted the **Microphone** permission when prompted (or enable it under Android **Settings → Apps → Vouchly → Permissions**).
- **Changes on Vercel Not Showing**: Since Capacitor loads the live Vercel URL, pushing to GitHub and letting Vercel deploy updates the mobile app automatically—no APK rebuild needed for web UI changes.
- **After Changing `capacitor.config.json`**: Always run `npm run cap:sync` before rebuilding in Android Studio.
