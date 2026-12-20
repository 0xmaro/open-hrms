import 'package:flutter_test/flutter_test.dart';
import 'package:mawrid_hr/core/providers.dart';
import 'package:mawrid_hr/l10n/strings.dart';
import 'package:mawrid_hr/router.dart';
import 'package:mawrid_hr/screens/payslips_screen.dart';
import 'package:mawrid_hr/ui/format.dart';

import 'helpers.dart';

// Bugs found on the emulator: an empty payslips screen could not be refreshed and its empty
// message sat in the corner; switching back to a tab showed stale data.
void main() {
  setUpAll(initDates);

  final slip = {
    'id': 'p1',
    'net': '9850.00',
    'run': {'periodYear': 2026, 'periodMonth': 11, 'status': 'APPROVED'},
  };

  testWidgets('empty payslips screen is centred and can be pulled to refresh', (tester) async {
    var calls = 0;
    await tester.pumpWidget(harness(const PayslipsScreen(), locale: 'ar', overrides: [
      payslipsProvider.overrideWith((ref) async => ++calls == 1 ? [] : [slip]),
    ]));
    await tester.pumpAndSettle();

    final empty = find.text('لا توجد قسائم بعد');
    expect(empty, findsOneWidget);
    final screenWidth = tester.view.physicalSize.width / tester.view.devicePixelRatio;
    expect(tester.getCenter(empty).dx, closeTo(screenWidth / 2, 1));

    await tester.fling(empty, const Offset(0, 400), 1000);
    await tester.pumpAndSettle();

    expect(calls, 2);
    expect(find.text('نوفمبر 2026'), findsOneWidget);
  });

  test('every data tab reloads when selected', () {
    expect(tabProviders(0), containsAll([dashboardMeProvider, todayProvider]));
    expect(tabProviders(1), contains(myAttendanceProvider));
    expect(tabProviders(2), containsAll([balancesProvider, myRequestsProvider]));
    expect(tabProviders(3), contains(payslipsProvider));
  });

  test('a one-day range shows the date once', () {
    final f = Fmt(S('en'));
    expect(f.dateRange('2026-12-24', '2026-12-24'), 'Dec 24, 2026');
    expect(f.dateRange('2026-12-22', '2026-12-24'), 'Dec 22, 2026 – Dec 24, 2026');
  });

  test('day counts use the right singular / plural', () {
    final en = Fmt(S('en')), ar = Fmt(S('ar'));
    expect(en.days(1), '1 day');
    expect(en.days(2), '2 days');
    expect(ar.days(1), '1 يوم');
    expect(ar.days(2), 'يومان');
    expect(ar.days(5), '5 أيام');
    expect(ar.days(21), '21 يومًا');
  });
}
