# Mawrid HR · مورد

An open HR management platform: employee records, attendance, leave, payroll, and
self-service. It has a web dashboard for HR/admins and an Android app (Flutter) for
employees and managers. Both use one REST API and one PostgreSQL database.

> Status: **all 7 milestones done** (backend, web dashboard, Android app). See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md)
> for the architecture, database design, API list and roadmap.

| Part | Folder | Status |
|---|---|---|
| REST API (Node.js, TypeScript, Express, Prisma) | `backend/` | ✅ Auth, RBAC, employees, attendance, leave, payroll, notifications, dashboards |
| Web dashboard (React) | `web/` | ✅ All HR / manager / employee screens, Arabic + English |
| Android app (Flutter) | `mobile/` | ✅ Punch, attendance, leave, payslips, notifications, profile, manager approvals, Arabic + English. Tested on an Android 16 emulator |

## Run the backend locally

Requirements: **Node.js 20+** and **Docker Desktop** (for PostgreSQL), or your own PostgreSQL 16.

```bash
# 1. Start PostgreSQL on port 5433
docker compose up -d

# 2. Install and configure
cd backend
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env`:
- Set `JWT_ACCESS_SECRET` to a long random value. Generate one with
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
- Set `SEED_DEFAULT_PASSWORD` (the password for the demo users).

```bash
# 3. Create tables, load demo data, start the API
npx prisma migrate deploy
npm run db:seed
npm run dev                 # → http://localhost:4000/api/v1/health
```

Demo logins (password = your `SEED_DEFAULT_PASSWORD`):

| Role | Email |
|---|---|
| Admin | admin@mawrid.local |
| HR | hr@mawrid.local |
| Manager | manager@mawrid.local |
| Employee | employee@mawrid.local |

## Run the web dashboard

```bash
cd web
npm install
npm run dev                 # → http://localhost:5173 (proxies /api to localhost:4000)
```

For a production build: `npm run build`, then serve `web/dist/`. Set `VITE_API_URL` to the
API origin, and add that web origin to the API's `CORS_ORIGINS`.

### Tests

```bash
cd backend
npm test
```

The tests use the separate database in `TEST_DATABASE_URL`. Its name must end in `_test`,
because the suite empties every table in it.

### Try the API

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"hr@mawrid.local","password":"<SEED_DEFAULT_PASSWORD>"}'
# then: curl http://localhost:4000/api/v1/employees -H "Authorization: Bearer <accessToken>"
```

## Android app (Flutter)

Native Flutter app in `mobile/` (application ID `com.mawrid.hr`, name "Mawrid" / "مورد").
Arabic (RTL) is the default; English can be chosen in the app.

### 1. Install the tools (once)
- **Flutter SDK** 3.50 or newer: <https://docs.flutter.dev/get-started/install>
- **Android SDK**: install Android Studio, or only the command-line tools, then install
  `platform-tools`, `platforms;android-36`, `build-tools;36.0.0` and accept the licenses.
- **Java 17** (bundled with Android Studio).
- Check with `flutter doctor`.

Linux:
```bash
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$HOME/development/flutter/bin:$ANDROID_HOME/platform-tools:$PATH
flutter doctor
```

Windows (PowerShell):
```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "C:\src\flutter\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
flutter doctor
```

### 2. Build the APKs
The same commands work in PowerShell and in a Linux shell:
```bash
cd mobile
flutter pub get
flutter test                       # unit + widget tests
flutter build apk --debug          # → build/app/outputs/flutter-apk/app-debug.apk
flutter build apk --release        # → build/app/outputs/flutter-apk/app-release.apk
```
Reference sizes (Flutter 3.50.3): debug ≈ 175 MB, release ≈ 57 MB (all CPU types in one file).
The first build downloads Gradle and SDK parts and can take 20–30 minutes.

**Smaller APKs (one per CPU type):**
```bash
flutter build apk --release --split-per-abi
```
| File (in `build/app/outputs/flutter-apk/`) | Size | Use it for |
|---|---|---|
| `app-arm64-v8a-release.apk` | ≈ 20 MB | almost every phone from the last ~8 years |
| `app-armeabi-v7a-release.apk` | ≈ 18 MB | old 32-bit phones |
| `app-x86_64-release.apk` | ≈ 21 MB | the Android emulator on a PC |

If you are not sure which one a phone needs, use the universal `app-release.apk`, or check with
`adb shell getprop ro.product.cpu.abi`. Split APKs get version codes 1001/2001/4001 (Flutter adds
1000 × ABI number), so a split APK can replace a universal one but not the other way round.
For Google Play, build an App Bundle instead: `flutter build appbundle --release`.

Optional: bake in a default server address, so testers do not need to type it:
```bash
flutter build apk --release --dart-define=API_URL=http://192.168.1.20:4000
```
Without it, the default is `http://10.0.2.2:4000` (the PC, as seen from the Android emulator).
The address can always be changed in the app: **Server address** on the login screen or in Profile.

### Test on the Android emulator (no phone needed)
Install the emulator and a system image once (≈ 2.5 GB download). The app inside the emulator
reaches the API on your PC at `http://10.0.2.2:4000`, which is the app's default server address.

Linux:
```bash
SDK=$HOME/Android/Sdk
$SDK/cmdline-tools/latest/bin/sdkmanager "emulator" "system-images;android-36;google_apis;x86_64"
echo no | $SDK/cmdline-tools/latest/bin/avdmanager create avd -n mawrid_api36 \
  -k "system-images;android-36;google_apis;x86_64" -d pixel_6
$SDK/emulator/emulator -avd mawrid_api36 -gpu host &      # opens the emulator window
adb wait-for-device
adb install -r mobile/build/app/outputs/flutter-apk/app-x86_64-release.apk
```
Linux needs KVM (`ls -l /dev/kvm`; your user must be allowed to use it).

Windows (PowerShell):
```powershell
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& "$sdk\cmdline-tools\latest\bin\sdkmanager.bat" "emulator" "system-images;android-36;google_apis;x86_64"
"no" | & "$sdk\cmdline-tools\latest\bin\avdmanager.bat" create avd -n mawrid_api36 `
  -k "system-images;android-36;google_apis;x86_64" -d pixel_6
Start-Process "$sdk\emulator\emulator.exe" -ArgumentList "-avd", "mawrid_api36", "-gpu", "host"
& "$sdk\platform-tools\adb.exe" wait-for-device
& "$sdk\platform-tools\adb.exe" install -r mobile\build\app\outputs\flutter-apk\app-x86_64-release.apk
```
Windows needs hardware virtualisation: turn on **Windows Hypervisor Platform** in
"Turn Windows features on or off" (or install the Android Emulator hypervisor driver), then restart.
Android Studio's **Device Manager** can do the same steps with a UI.

Then start the API on the PC (`npm run dev` in `backend/`) and open **Mawrid** in the emulator.
You can also run the debug build straight from the source with `flutter run` (in `mobile/`).

Notes from testing:
- Use the emulator window with the real GPU (`-gpu host`). On the Linux test machine the headless
  modes (`-no-window`, and `-gpu swiftshader_indirect` / `guest`) crashed the emulator
  (`libgfxstream_backend.so`) as soon as the Flutter app drew its first frame.
- Location for a check-in: send a test position with `adb emu geo fix 46.6753 24.7136`
  (longitude first), or use the emulator's Extended controls → Location.
- Screenshots for a bug report: `adb exec-out screencap -p > screen.png`
  (in PowerShell use `adb shell screencap -p /sdcard/s.png` then `adb pull /sdcard/s.png`,
  because PowerShell corrupts binary output in a `>` redirect).

### 3. Point the app at your PC (physical phone)
The phone and the PC must be on the same Wi-Fi network.

1. Start the API on the PC (`npm run dev` in `backend/`). It listens on `0.0.0.0:4000`, so other
   devices on the network can reach it.
2. Find the PC's LAN IP:
   - Windows: `ipconfig` → "IPv4 Address" of your Wi-Fi adapter (for example `192.168.1.20`).
   - Linux: `ip -4 addr` or `hostname -I`.
3. Open port 4000 in the firewall.
   - Windows (PowerShell **as Administrator**):
     ```powershell
     New-NetFirewallRule -DisplayName "Mawrid API 4000" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -Profile Private
     ```
     (Your Wi-Fi network should be set to "Private". Remove the rule later with
     `Remove-NetFirewallRule -DisplayName "Mawrid API 4000"`.)
   - Linux with firewalld: `sudo firewall-cmd --add-port=4000/tcp` (add `--permanent` to keep it).
4. Check from the phone's browser: `http://192.168.1.20:4000/api/v1/health` should show `{"status":"ok",...}`.
5. In the app tap **Server address**, enter `192.168.1.20:4000`, tap **Test connection**, then **Save**.

### 4. Install on a phone
**Option A — USB (adb):**
1. On the phone: Settings → About phone → tap "Build number" 7 times → Developer options →
   enable **USB debugging**. Connect the cable and allow the computer on the phone.
2. Install:
   ```bash
   adb devices                                                      # the phone should be listed
   adb install -r build/app/outputs/flutter-apk/app-release.apk     # Linux
   ```
   ```powershell
   adb devices
   adb install -r build\app\outputs\flutter-apk\app-release.apk     # Windows
   ```
   `-r` replaces an installed version and keeps its data. Or run `flutter install` / `flutter run`.

**Option B — copy the file:** copy `app-release.apk` to the phone (USB, Drive, e-mail), open it,
and allow **Install unknown apps** for the app you opened it with when Android asks.

### Release signing
`flutter build apk --release` signs with your own key when `mobile/android/key.properties` exists.
Without it, the release APK is signed with the **debug key** (fine for testing, not for the Play Store).
`key.properties` and `*.jks` files are git-ignored. Never commit them.

Create a key once (keep the file and passwords safe; you need the same key for every update):
```bash
cd mobile/android
keytool -genkeypair -v -keystore mawrid-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias mawrid
cp key.properties.example key.properties      # Windows: Copy-Item key.properties.example key.properties
```
Then edit `key.properties` (`storePassword`, `keyPassword`, `keyAlias=mawrid`,
`storeFile=../mawrid-release.jks`) and build again. `keytool` comes with Java 17
(on Windows: `"$env:JAVA_HOME\bin\keytool.exe"` or the one in Android Studio's `jbr\bin`).

### Production: HTTPS
For local testing the app allows plain HTTP (`android/app/src/main/res/xml/network_security_config.xml`
and `usesCleartextTraffic` in the manifest). For production, serve the API over **HTTPS**
(for example behind a reverse proxy with a real certificate), set `cleartextTrafficPermitted="false"`,
remove `android:usesCleartextTraffic="true"`, and build with `--dart-define=API_URL=https://your-domain`.

## Security notes
- Secrets come only from environment variables. `.env` is git-ignored.
- Passwords are hashed with bcrypt. Refresh tokens are stored hashed and rotate on each use,
  and a reused token revokes the whole session.
- Role-based permissions live in `backend/src/auth/rbac.ts`. Managers only see their direct
  reports, and employees only see themselves.
- The Android app stores tokens in the Android Keystore-backed `flutter_secure_storage`.

## Disclaimer
This is an independent project. Its feature set was inspired by public descriptions of HR
platforms used in Saudi Arabia. It is not affiliated with any vendor and contains no
third-party code or branding.
