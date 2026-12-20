import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'api_client.dart';
import 'config.dart';
import 'models.dart';
import 'storage.dart';

/// Overridden in `main()` (and in tests) with the loaded preferences and token store.
final prefsProvider = Provider<AppPrefs>((ref) => throw UnimplementedError('prefsProvider'));
final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

// ── Server address ──

class ServerUrlNotifier extends Notifier<String> {
  @override
  String build() => ref.read(prefsProvider).serverUrl ?? defaultApiUrl;

  Future<void> set(String? url) async {
    await ref.read(prefsProvider).setServerUrl(url);
    state = url ?? defaultApiUrl;
  }
}

final serverUrlProvider = NotifierProvider<ServerUrlNotifier, String>(ServerUrlNotifier.new);

// ── API client ──

final apiProvider = Provider<ApiClient>((ref) {
  final client = ApiClient(baseUrl: apiBase(ref.read(serverUrlProvider)), tokens: ref.read(tokenStoreProvider));
  ref.listen(serverUrlProvider, (_, url) => client.baseUrl = apiBase(url));
  client.onSessionExpired = () => ref.read(sessionProvider.notifier).expired();
  return client;
});

// ── Language ──

class LocaleNotifier extends Notifier<Locale> {
  @override
  Locale build() => Locale(ref.read(prefsProvider).locale ?? 'ar');

  /// Changes the app language, saves it on the device and, when signed in, on the account.
  Future<void> set(String code, {bool syncServer = true}) async {
    state = Locale(code);
    await ref.read(prefsProvider).setLocale(code);
    if (syncServer && ref.read(sessionProvider).value != null) {
      try {
        await ref.read(apiProvider).patch<dynamic>('/auth/me', {'preferredLocale': code});
      } catch (_) {
        // The local choice still applies; the server copy is only a convenience for the web app.
      }
    }
  }
}

final localeProvider = NotifierProvider<LocaleNotifier, Locale>(LocaleNotifier.new);

// ── Session ──

/// `null` = signed out. Loading while the stored tokens are checked at start-up.
class SessionNotifier extends AsyncNotifier<Me?> {
  @override
  Future<Me?> build() async {
    final pair = await ref.read(tokenStoreProvider).read();
    if (pair == null) return null;
    try {
      return Me(await ref.read(apiProvider).get<Json>('/auth/me'));
    } on ApiException catch (e) {
      if (e.kind == 'unauthorized') return null;
      rethrow; // network error: the splash shows retry
    }
  }

  Future<void> login(String email, String password) async {
    final api = ref.read(apiProvider);
    final res = await api.post<Json>('/auth/login', {'email': email, 'password': password});
    await ref.read(tokenStoreProvider).write(TokenPair(res['accessToken'] as String, res['refreshToken'] as String));
    final me = Me(asMap(res['user']));
    await ref.read(localeProvider.notifier).set(me.preferredLocale, syncServer: false);
    state = AsyncData(me);
  }

  Future<void> reload() async {
    state = await AsyncValue.guard(() async => Me(await ref.read(apiProvider).get<Json>('/auth/me')));
  }

  Future<void> logout() async {
    final store = ref.read(tokenStoreProvider);
    final pair = await store.read();
    if (pair != null) {
      try {
        await ref.read(apiProvider).post<dynamic>('/auth/logout', {'refreshToken': pair.refreshToken});
      } catch (_) {}
    }
    await store.clear();
    state = const AsyncData(null);
  }

  /// Called by the API client when the refresh token no longer works.
  void expired() => state = const AsyncData(null);
}

final sessionProvider = AsyncNotifierProvider<SessionNotifier, Me?>(SessionNotifier.new);

// ── Data used by several screens ──

final dashboardMeProvider = FutureProvider.autoDispose<Json>((ref) => ref.read(apiProvider).get<Json>('/dashboard/me'));
final todayProvider = FutureProvider.autoDispose<Json>((ref) => ref.read(apiProvider).get<Json>('/attendance/today'));
final myAttendanceProvider =
    FutureProvider.autoDispose<Json>((ref) => ref.read(apiProvider).get<Json>('/attendance/me'));
final balancesProvider = FutureProvider.autoDispose<List<Json>>(
    (ref) async => asList(await ref.read(apiProvider).get<dynamic>('/leave/balances/me')));
final myRequestsProvider = FutureProvider.autoDispose<List<Json>>((ref) async =>
    asList(asMap(await ref.read(apiProvider).get<dynamic>('/leave/requests', query: {'scope': 'mine', 'pageSize': 50}))['items']));
final leaveTypesProvider = FutureProvider.autoDispose<List<Json>>(
    (ref) async => asList(await ref.read(apiProvider).get<dynamic>('/leave/types')));
final payslipsProvider = FutureProvider.autoDispose<List<Json>>(
    (ref) async => asList(await ref.read(apiProvider).get<dynamic>('/payslips/me')));
final payslipProvider = FutureProvider.autoDispose.family<Json, String>(
    (ref, id) => ref.read(apiProvider).get<Json>('/payslips/$id'));
final notificationsProvider = FutureProvider.autoDispose<Json>(
    (ref) => ref.read(apiProvider).get<Json>('/notifications', query: {'pageSize': 50}));
final approvalsProvider = FutureProvider.autoDispose<List<Json>>((ref) async => asList(asMap(await ref
    .read(apiProvider)
    .get<dynamic>('/leave/requests', query: {'scope': 'approvals', 'status': 'PENDING', 'pageSize': 50}))['items']));
final managerDashProvider =
    FutureProvider.autoDispose<Json>((ref) => ref.read(apiProvider).get<Json>('/dashboard/manager'));
