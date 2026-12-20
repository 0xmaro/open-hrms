# Mawrid mobile (Flutter, Android)

Native Flutter app for employees and managers. Application ID `com.mawrid.hr`, app name
"Mawrid" / "مورد". Arabic (RTL) by default, English (LTR) switchable in the app.

Build, install and server setup are in the main [README](../README.md#android-app-flutter).

## Structure
```
lib/
├── main.dart                 # ProviderScope, MaterialApp.router, locales
├── router.dart               # go_router: auth redirect, bottom-nav shell, manager-only routes
├── core/
│   ├── api_client.dart       # Dio + bearer token + single-flight refresh on 401
│   ├── storage.dart          # tokens in flutter_secure_storage, prefs (locale, server)
│   ├── providers.dart        # Riverpod: session, locale, server URL, data providers
│   ├── config.dart           # API_URL dart-define, server address normalising
│   ├── location.dart         # optional geolocation for punches
│   └── models.dart           # JSON helpers + Me (permissions)
├── l10n/strings.dart         # Arabic + English strings
├── ui/                       # theme (brand colours), formatting, shared widgets
└── screens/                  # login, home, attendance, leave (+ form), payslips,
                              # notifications, profile, approvals, team today
test/                         # API refresh logic, RTL home screen, leave form validation
```

## Notes
- Material widgets come from `package:material_ui` (Flutter 3.47+ moved Material out of the SDK).
- Tokens: the access token is sent as `Bearer`. On a 401 the client calls `/auth/refresh` once
  (shared by concurrent requests, because the server rotates refresh tokens and treats reuse as
  theft), stores the new pair and retries. If refresh fails, the user is signed out.
- Punches send `source: MOBILE` and, when the user allows location, `lat`/`lng`. Without
  permission the punch is sent without location.
- `android/app/src/main/res/xml/network_security_config.xml` allows plain HTTP for local testing.
  In production serve the API over HTTPS and set `cleartextTrafficPermitted="false"`.
