import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mawrid_hr/core/api_client.dart';
import 'package:mawrid_hr/core/storage.dart';

/// Fake server: `/me` accepts only the current access token, `/auth/refresh` rotates the pair.
class FakeServer implements HttpClientAdapter {
  FakeServer({this.validAccess = 'access-2', this.refreshWorks = true});
  String validAccess;
  bool refreshWorks;
  int refreshCalls = 0;
  final requests = <String>[];

  ResponseBody _json(Object body, int status) => ResponseBody.fromString(
        jsonEncode(body),
        status,
        headers: {
          Headers.contentTypeHeader: [Headers.jsonContentType],
        },
      );

  @override
  Future<ResponseBody> fetch(RequestOptions o, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    requests.add('${o.method} ${o.path} ${o.headers['Authorization'] ?? '-'}');
    await Future<void>.delayed(const Duration(milliseconds: 5));
    if (o.path == '/auth/refresh') {
      refreshCalls++;
      final sent = (o.data as Map)['refreshToken'];
      if (!refreshWorks || sent != 'refresh-1-long-enough-token') {
        return _json({
          'error': {'code': 'UNAUTHORIZED', 'message': 'Invalid refresh token'}
        }, 401);
      }
      return _json({'accessToken': validAccess, 'refreshToken': 'refresh-2-long-enough-token'}, 200);
    }
    if (o.headers['Authorization'] != 'Bearer $validAccess') {
      return _json({
        'error': {'code': 'UNAUTHORIZED', 'message': 'Token expired'}
      }, 401);
    }
    return _json({'ok': true, 'path': o.path}, 200);
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late MemoryTokenStore store;
  setUp(() => store = MemoryTokenStore(const TokenPair('access-1', 'refresh-1-long-enough-token')));

  test('sends the stored access token', () async {
    final server = FakeServer(validAccess: 'access-1');
    final api = ApiClient(baseUrl: 'http://x/api/v1', tokens: store, adapter: server);
    final res = await api.get<Map<String, dynamic>>('/auth/me');
    expect(res['ok'], true);
    expect(server.refreshCalls, 0);
    expect(server.requests.single, 'GET /auth/me Bearer access-1');
  });

  test('on 401 refreshes once, stores the rotated pair and retries', () async {
    final server = FakeServer();
    final api = ApiClient(baseUrl: 'http://x/api/v1', tokens: store, adapter: server);
    final res = await api.get<Map<String, dynamic>>('/dashboard/me');
    expect(res['path'], '/dashboard/me');
    expect(server.refreshCalls, 1);
    expect(store.pair!.accessToken, 'access-2');
    expect(store.pair!.refreshToken, 'refresh-2-long-enough-token');
    expect(server.requests.last, 'GET /dashboard/me Bearer access-2');
  });

  test('concurrent 401s share a single refresh (rotating tokens must not be reused)', () async {
    final server = FakeServer();
    final api = ApiClient(baseUrl: 'http://x/api/v1', tokens: store, adapter: server);
    final results = await Future.wait([
      api.get<Map<String, dynamic>>('/a'),
      api.get<Map<String, dynamic>>('/b'),
      api.get<Map<String, dynamic>>('/c'),
    ]);
    expect(results.map((r) => r['path']), ['/a', '/b', '/c']);
    expect(server.refreshCalls, 1);
  });

  test('when refresh fails: clears tokens, signals expiry, surfaces 401', () async {
    final server = FakeServer(refreshWorks: false);
    var expired = 0;
    final api = ApiClient(
      baseUrl: 'http://x/api/v1',
      tokens: store,
      adapter: server,
      onSessionExpired: () => expired++,
    );
    await expectLater(
      api.get<Map<String, dynamic>>('/dashboard/me'),
      throwsA(isA<ApiException>().having((e) => e.kind, 'kind', 'unauthorized')),
    );
    expect(server.refreshCalls, 1);
    expect(expired, 1);
    expect(store.pair, isNull);
  });

  test('a failed login is not treated as an expired session', () async {
    final server = FakeServer(validAccess: 'nope');
    var expired = 0;
    final api = ApiClient(
      baseUrl: 'http://x/api/v1',
      tokens: MemoryTokenStore(),
      adapter: server,
      onSessionExpired: () => expired++,
    );
    await expectLater(api.post<dynamic>('/auth/login', {'email': 'a@b.c', 'password': 'x'}), throwsA(isA<ApiException>()));
    expect(server.refreshCalls, 0);
    expect(expired, 0);
    expect(server.requests.single, 'POST /auth/login -');
  });

  test('network failure maps to a network error', () async {
    final api = ApiClient(baseUrl: 'http://127.0.0.1:1/api/v1', tokens: store);
    api.dio.options.connectTimeout = const Duration(seconds: 2);
    await expectLater(
      api.get<dynamic>('/health'),
      throwsA(isA<ApiException>().having((e) => e.isNetwork, 'isNetwork', true)),
    );
  });
}
