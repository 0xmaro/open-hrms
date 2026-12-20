import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';

/// Best-effort location for a punch. Returns null (punch without location) when the
/// service is off, permission is denied, or no fix arrives in time.
///
/// On Android we use the platform LocationManager instead of Google's fused provider:
/// the fused provider opens Google's "Location Accuracy" consent dialog on every punch
/// when that setting is off, and the fix then times out behind the dialog (seen on the
/// emulator). If a fresh fix does not arrive in time, the last known position is used.
Future<Map<String, double>?> currentLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
    if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) return null;
    final android = defaultTargetPlatform == TargetPlatform.android;
    Position? p;
    try {
      p = await Geolocator.getCurrentPosition(locationSettings: punchLocationSettings(android: android));
    } catch (_) {
      p = await Geolocator.getLastKnownPosition(forceAndroidLocationManager: android);
    }
    return p == null ? null : {'lat': p.latitude, 'lng': p.longitude};
  } catch (_) {
    return null;
  }
}

/// Settings for the punch fix. Exposed for tests.
LocationSettings punchLocationSettings({required bool android}) {
  const limit = Duration(seconds: 8);
  if (android) {
    return AndroidSettings(accuracy: LocationAccuracy.high, timeLimit: limit, forceLocationManager: true);
  }
  return const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: limit);
}

/// Swappable for tests.
typedef LocationFetcher = Future<Map<String, double>?> Function();
