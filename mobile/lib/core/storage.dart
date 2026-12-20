import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Access + refresh token pair returned by `/auth/login` and `/auth/refresh`.
class TokenPair {
  const TokenPair(this.accessToken, this.refreshToken);
  final String accessToken;
  final String refreshToken;
}

/// Where tokens live. The app uses [SecureTokenStore]; tests use [MemoryTokenStore].
abstract class TokenStore {
  Future<TokenPair?> read();
  Future<void> write(TokenPair pair);
  Future<void> clear();
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage]) : _s = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _s;
  static const _a = 'mawrid.accessToken';
  static const _r = 'mawrid.refreshToken';

  @override
  Future<TokenPair?> read() async {
    final a = await _s.read(key: _a);
    final r = await _s.read(key: _r);
    if (a == null || r == null) return null;
    return TokenPair(a, r);
  }

  @override
  Future<void> write(TokenPair pair) async {
    await _s.write(key: _a, value: pair.accessToken);
    await _s.write(key: _r, value: pair.refreshToken);
  }

  @override
  Future<void> clear() async {
    await _s.delete(key: _a);
    await _s.delete(key: _r);
  }
}

class MemoryTokenStore implements TokenStore {
  MemoryTokenStore([this.pair]);
  TokenPair? pair;
  @override
  Future<TokenPair?> read() async => pair;
  @override
  Future<void> write(TokenPair p) async => pair = p;
  @override
  Future<void> clear() async => pair = null;
}

/// Non-secret app preferences: language and server address.
class AppPrefs {
  AppPrefs(this._p);
  final SharedPreferences _p;

  static const _locale = 'mawrid.locale';
  static const _server = 'mawrid.serverUrl';

  String? get locale => _p.getString(_locale);
  Future<void> setLocale(String code) => _p.setString(_locale, code);

  String? get serverUrl => _p.getString(_server);
  Future<void> setServerUrl(String? url) =>
      url == null || url.isEmpty ? _p.remove(_server) : _p.setString(_server, url);
}
