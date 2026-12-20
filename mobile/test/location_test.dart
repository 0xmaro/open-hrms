import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:mawrid_hr/core/location.dart';

void main() {
  // Found on the emulator: Google's fused provider showed its "Location Accuracy" dialog on every
  // punch and the fix timed out behind it, so punches were saved without a location.
  test('Android punch uses the platform LocationManager, not the fused provider', () {
    final s = punchLocationSettings(android: true);
    expect(s, isA<AndroidSettings>());
    expect((s as AndroidSettings).forceLocationManager, isTrue);
    expect(s.timeLimit, const Duration(seconds: 8));
  });

  test('other platforms use plain settings', () {
    final s = punchLocationSettings(android: false);
    expect(s, isNot(isA<AndroidSettings>()));
    expect(s.accuracy, LocationAccuracy.high);
  });
}
