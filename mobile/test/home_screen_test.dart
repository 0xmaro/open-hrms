import 'package:flutter_test/flutter_test.dart';
import 'package:mawrid_hr/core/providers.dart';
import 'package:mawrid_hr/screens/home_screen.dart';
import 'package:material_ui/material_ui.dart';

import 'helpers.dart';

void main() {
  setUpAll(initDates);

  List overrides() => [
        sessionProvider.overrideWith(() => FakeSession(fakeMe())),
        dashboardMeProvider.overrideWith((ref) async => sampleDashboard),
        todayProvider.overrideWith((ref) async => sampleToday),
      ];

  testWidgets('home screen renders right-to-left in Arabic', (tester) async {
    await tester.pumpWidget(harness(const HomeScreen(), locale: 'ar', overrides: overrides()));
    await tester.pumpAndSettle();

    final dir = Directionality.of(tester.element(find.byType(HomeScreen)));
    expect(dir, TextDirection.rtl);
    expect(find.text('أهلًا سارة علي'), findsOneWidget);
    expect(find.text('تسجيل الحضور'), findsOneWidget); // punch button
    expect(find.text('الدوام 08:00–17:00'), findsOneWidget);
    expect(find.text('16 يومًا'), findsOneWidget); // annual balance
    expect(find.text('9,850.00 ر.س'), findsOneWidget); // last payslip

    // In RTL the greeting starts at the right edge of the screen.
    final greeting = tester.getRect(find.text('أهلًا سارة علي'));
    final screenWidth = tester.view.physicalSize.width / tester.view.devicePixelRatio;
    expect(greeting.right, greaterThan(screenWidth - 40));
    expect(tester.takeException(), isNull);
  });

  testWidgets('the same screen renders left-to-right in English', (tester) async {
    await tester.pumpWidget(harness(const HomeScreen(), locale: 'en', overrides: overrides()));
    await tester.pumpAndSettle();

    expect(Directionality.of(tester.element(find.byType(HomeScreen))), TextDirection.ltr);
    expect(find.text('Hello Sara Ali'), findsOneWidget);
    expect(find.text('Check in'), findsOneWidget);
    expect(tester.getRect(find.text('Hello Sara Ali')).left, lessThan(40));
  });

  testWidgets('shows an error with retry when the dashboard fails to load', (tester) async {
    var calls = 0;
    await tester.pumpWidget(harness(const HomeScreen(), locale: 'ar', overrides: [
      sessionProvider.overrideWith(() => FakeSession(fakeMe())),
      todayProvider.overrideWith((ref) async => sampleToday),
      dashboardMeProvider.overrideWith((ref) async {
        calls++;
        if (calls == 1) throw Exception('boom');
        return sampleDashboard;
      }),
    ]));
    await tester.pumpAndSettle();
    expect(find.text('إعادة المحاولة'), findsOneWidget);

    await tester.tap(find.text('إعادة المحاولة'));
    await tester.pumpAndSettle();
    expect(find.text('أهلًا سارة علي'), findsOneWidget);
  });

  testWidgets('home screen holds at 360x640 with 1.3x text scale', (tester) async {
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final lang in ['ar', 'en']) {
      await tester.pumpWidget(
        MediaQuery(
          data: const MediaQueryData(textScaler: TextScaler.linear(1.3)),
          child: harness(const HomeScreen(), locale: lang, overrides: overrides()),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
    }
  });
}
