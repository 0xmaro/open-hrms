import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mawrid_hr/core/models.dart';
import 'package:mawrid_hr/core/providers.dart';
import 'package:material_ui/material_ui.dart';

Future<void> initDates() async {
  await initializeDateFormatting('ar');
  await initializeDateFormatting('en');
}

class FakeSession extends SessionNotifier {
  FakeSession(this.me);
  final Me? me;
  @override
  Future<Me?> build() async => me;
}

Me fakeMe({String role = 'EMPLOYEE', List<String> permissions = const ['attendance.self', 'leave.self']}) => Me({
      'id': 'u1',
      'email': 'employee@mawrid.local',
      'role': role,
      'preferredLocale': 'ar',
      'permissions': permissions,
      'employee': {
        'id': 'e1',
        'employeeNo': 'E0004',
        'firstNameEn': 'Sara',
        'lastNameEn': 'Ali',
        'firstNameAr': 'سارة',
        'lastNameAr': 'علي',
      },
    });

/// Wraps [child] in a MaterialApp with the given locale and provider overrides.
Widget harness(Widget child, {required String locale, List overrides = const []}) => ProviderScope(
      overrides: [...overrides],
      retry: (_, _) => null,
      child: MaterialApp(
        locale: Locale(locale),
        supportedLocales: const [Locale('ar'), Locale('en')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: child,
      ),
    );

final Json sampleDashboard = {
  'date': '2026-12-20',
  'employee': {'id': 'e1', 'firstNameEn': 'Sara', 'lastNameEn': 'Ali', 'firstNameAr': 'سارة', 'lastNameAr': 'علي'},
  'today': null,
  'balances': [
    {
      'leaveType': {'id': 't1', 'code': 'ANNUAL', 'nameEn': 'Annual leave', 'nameAr': 'إجازة سنوية'},
      'year': 2026,
      'entitled': 21,
      'used': 3,
      'pending': 2,
      'remaining': 16,
    }
  ],
  'pendingRequests': 1,
  'unreadNotifications': 2,
  'latestPayslip': {
    'id': 'p1',
    'net': '9850.00',
    'run': {'periodYear': 2026, 'periodMonth': 11, 'status': 'PAID'},
  },
};

final Json sampleToday = {
  'date': '2026-12-20',
  'isWorkDay': true,
  'schedule': {'startTime': '08:00', 'endTime': '17:00'},
  'record': null,
};
