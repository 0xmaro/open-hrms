/// Build-time default server. Override with `--dart-define=API_URL=http://192.168.1.20:4000`.
/// `10.0.2.2` is the host machine as seen from the Android emulator.
const String defaultApiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:4000');

/// Turns what the user typed ("192.168.1.20:4000", "http://host:4000/", "https://hr.example.com/api/v1")
/// into a server origin without a trailing slash or `/api/v1`. Returns null if it is not a usable URL.
String? normalizeServerUrl(String input) {
  var s = input.trim();
  if (s.isEmpty) return null;
  if (!s.startsWith('http://') && !s.startsWith('https://')) s = 'http://$s';
  final uri = Uri.tryParse(s);
  if (uri == null || uri.host.isEmpty) return null;
  var path = uri.path;
  while (path.endsWith('/')) {
    path = path.substring(0, path.length - 1);
  }
  if (path.endsWith('/api/v1')) path = path.substring(0, path.length - '/api/v1'.length);
  final port = uri.hasPort ? ':${uri.port}' : '';
  return '${uri.scheme}://${uri.host}$port$path';
}

String apiBase(String serverUrl) => '$serverUrl/api/v1';
