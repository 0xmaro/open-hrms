import 'package:geolocator/geolocator.dart';

/// Best-effort location for a punch. Returns null (punch without location) when the
/// service is off, permission is denied, or the fix takes too long.
Future<Map<String, double>?> currentLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) return null;
    final p = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 8)),
    );
    return {'lat': p.latitude, 'lng': p.longitude};
  } catch (_) {
    return null;
  }
}

/// Swappable for tests.
typedef LocationFetcher = Future<Map<String, double>?> Function();
