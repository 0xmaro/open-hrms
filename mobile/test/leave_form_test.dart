import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mawrid_hr/core/config.dart';
import 'package:mawrid_hr/core/providers.dart';
import 'package:mawrid_hr/screens/leave_form.dart';

import 'helpers.dart';

void main() {
  setUpAll(initDates);

  group('validateLeaveForm', () {
    test('requires type and both dates', () {
      expect(validateLeaveForm(leaveTypeId: null, start: null, end: null), {
        'type': 'leave.err.type',
        'start': 'leave.err.start',
        'end': 'leave.err.end',
      });
    });

    test('accepts a valid single-day request', () {
      final d = DateTime(2026, 12, 21);
      expect(validateLeaveForm(leaveTypeId: 't1', start: d, end: d), isEmpty);
    });

    test('rejects an end date before the start date', () {
      final e = validateLeaveForm(leaveTypeId: 't1', start: DateTime(2026, 12, 21), end: DateTime(2026, 12, 20));
      expect(e, {'end': 'leave.err.order'});
    });

    test('rejects a request across two calendar years', () {
      final e = validateLeaveForm(leaveTypeId: 't1', start: DateTime(2026, 12, 30), end: DateTime(2027, 1, 2));
      expect(e, {'end': 'leave.err.year'});
    });

    test('limits the reason to 1000 characters', () {
      final d = DateTime(2026, 12, 21);
      expect(validateLeaveForm(leaveTypeId: 't1', start: d, end: d, reason: 'x' * 1001), {'reason': 'leave.err.reason'});
    });
  });

  testWidgets('submitting an empty form shows the field errors in Arabic', (tester) async {
    await tester.pumpWidget(harness(const LeaveFormScreen(), locale: 'ar', overrides: [
      leaveTypesProvider.overrideWith((ref) async => [
            {'id': 't1', 'code': 'ANNUAL', 'nameEn': 'Annual leave', 'nameAr': 'إجازة سنوية', 'isActive': true},
          ]),
      balancesProvider.overrideWith((ref) async => []),
    ]));
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const Key('submitLeave')));
    await tester.pumpAndSettle();

    expect(find.text('اختر نوع الإجازة'), findsOneWidget);
    expect(find.text('اختر تاريخ البداية'), findsOneWidget);
    expect(find.text('اختر تاريخ النهاية'), findsOneWidget);
  });

  test('server address input is normalised', () {
    expect(normalizeServerUrl('192.168.1.20:4000'), 'http://192.168.1.20:4000');
    expect(normalizeServerUrl(' http://10.0.2.2:4000/ '), 'http://10.0.2.2:4000');
    expect(normalizeServerUrl('https://hr.example.com/api/v1/'), 'https://hr.example.com');
    expect(normalizeServerUrl(''), isNull);
  });
}
