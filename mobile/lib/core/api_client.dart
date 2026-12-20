import 'dart:async';

import 'package:dio/dio.dart';

import 'storage.dart';

/// An API error with the server's `{ error: { code, message } }` body when there is one.
class ApiException implements Exception {
  ApiException(this.kind, {this.status, this.code, this.message});

  /// network | unauthorized | forbidden | server | client
  final String kind;
  final int? status;
  final String? code;
  final String? message;

  bool get isNetwork => kind == 'network';

  static ApiException from(Object e) {
    if (e is ApiException) return e;
    if (e is DioException) {
      final res = e.response;
      if (res == null) return ApiException('network', message: e.message);
      final status = res.statusCode ?? 0;
      String? code;
      String? message;
      final data = res.data;
      if (data is Map && data['error'] is Map) {
        code = data['error']['code']?.toString();
        message = data['error']['message']?.toString();
      }
      final kind = status == 401
          ? 'unauthorized'
          : status == 403
              ? 'forbidden'
              : status >= 500
                  ? 'server'
                  : 'client';
      return ApiException(kind, status: status, code: code, message: message);
    }
    return ApiException('client', message: e.toString());
  }

  @override
  String toString() => 'ApiException($kind, $status, $code, $message)';
}

/// Dio wrapper for `/api/v1`.
///
/// Adds the bearer token, and on a 401 refreshes once through `/auth/refresh` (single flight:
/// concurrent 401s share one refresh, because the server rotates refresh tokens and treats reuse
/// as theft). The new pair is stored, and the request is retried once. If the refresh fails the
/// tokens are cleared and [onSessionExpired] runs.
class ApiClient {
  ApiClient({
    required String baseUrl,
    required this.tokens,
    this.onSessionExpired,
    HttpClientAdapter? adapter,
  }) : dio = Dio(BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 20),
          contentType: 'application/json',
          responseType: ResponseType.json,
        )) {
    if (adapter != null) dio.httpClientAdapter = adapter;
    dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  final Dio dio;
  final TokenStore tokens;
  void Function()? onSessionExpired;
  Future<TokenPair?>? _refreshing;

  set baseUrl(String url) => dio.options.baseUrl = url;
  String get baseUrl => dio.options.baseUrl;

  static const _noAuthPaths = ['/auth/login', '/auth/refresh'];

  Future<void> _onRequest(RequestOptions o, RequestInterceptorHandler h) async {
    if (!_noAuthPaths.contains(o.path) && o.headers['Authorization'] == null) {
      final pair = await tokens.read();
      if (pair != null) o.headers['Authorization'] = 'Bearer ${pair.accessToken}';
    }
    h.next(o);
  }

  Future<void> _onError(DioException e, ErrorInterceptorHandler h) async {
    final o = e.requestOptions;
    final is401 = e.response?.statusCode == 401;
    if (!is401 || _noAuthPaths.contains(o.path) || o.extra['retried'] == true) {
      return h.next(e);
    }
    final sentToken = (o.headers['Authorization'] as String?)?.replaceFirst('Bearer ', '');
    final pair = await _refresh(sentToken);
    if (pair == null) return h.next(e);
    try {
      final retry = await dio.fetch<dynamic>(o.copyWith(
        headers: {...o.headers, 'Authorization': 'Bearer ${pair.accessToken}'},
        extra: {...o.extra, 'retried': true},
      ));
      h.resolve(retry);
    } on DioException catch (err) {
      h.next(err);
    }
  }

  Future<TokenPair?> _refresh(String? failedAccessToken) async {
    final inFlight = _refreshing;
    if (inFlight != null) return inFlight;
    // Another request may already have refreshed while this one was in the air.
    final current = await tokens.read();
    if (current == null) return null;
    if (failedAccessToken != null && current.accessToken != failedAccessToken) return current;

    final f = _doRefresh(current.refreshToken);
    _refreshing = f;
    try {
      return await f;
    } finally {
      _refreshing = null;
    }
  }

  Future<TokenPair?> _doRefresh(String refreshToken) async {
    try {
      final res = await dio.post<Map<String, dynamic>>('/auth/refresh', data: {'refreshToken': refreshToken});
      final pair = TokenPair(res.data!['accessToken'] as String, res.data!['refreshToken'] as String);
      await tokens.write(pair);
      return pair;
    } catch (_) {
      await tokens.clear();
      onSessionExpired?.call();
      return null;
    }
  }

  // ── Convenience wrappers that turn errors into [ApiException] ──

  Future<T> get<T>(String path, {Map<String, dynamic>? query}) =>
      _wrap(() => dio.get<T>(path, queryParameters: query));
  Future<T> post<T>(String path, [Object? body]) => _wrap(() => dio.post<T>(path, data: body ?? {}));
  Future<T> patch<T>(String path, [Object? body]) => _wrap(() => dio.patch<T>(path, data: body ?? {}));

  Future<T> _wrap<T>(Future<Response<T>> Function() call) async {
    try {
      final r = await call();
      return r.data as T;
    } catch (e) {
      throw ApiException.from(e);
    }
  }
}
