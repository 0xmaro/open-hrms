/// Small read helpers over the API's JSON. Shapes follow `web/src/lib/types.ts`.
typedef Json = Map<String, dynamic>;

Json asMap(Object? v) => v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{};
List<Json> asList(Object? v) => v is List ? v.map(asMap).toList() : <Json>[];

/// Prisma `Decimal` values arrive as strings ("2", "1500.00"); counts arrive as numbers.
num asNum(Object? v) => v is num ? v : num.tryParse('${v ?? ''}') ?? 0;

/// "2026-12-20T00:00:00.000Z" or "2026-12-20" → the calendar date (no time zone shift).
DateTime? asDay(Object? v) {
  if (v == null) return null;
  final s = '$v';
  if (s.length < 10) return null;
  return DateTime.tryParse(s.substring(0, 10));
}

DateTime? asTime(Object? v) => v == null ? null : DateTime.tryParse('$v')?.toLocal();

String isoDay(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

/// The signed-in user from `/auth/me` (or the `user` of `/auth/login`).
class Me {
  Me(this.json);
  final Json json;

  String get id => json['id'] as String;
  String get email => json['email'] as String? ?? '';
  String get role => json['role'] as String? ?? 'EMPLOYEE';
  String get preferredLocale => json['preferredLocale'] as String? ?? 'ar';
  List<String> get permissions => (json['permissions'] as List? ?? const []).map((e) => '$e').toList();
  Json? get employee => json['employee'] == null ? null : asMap(json['employee']);

  bool can(String p) => permissions.contains(p);

  /// Can approve leave for a team (managers) or everyone (HR/admin).
  bool get canApprove => can('leave.approve.team') || can('leave.approve.all');
  bool get hasTeamView => can('reports.team') || can('reports.all');
}
