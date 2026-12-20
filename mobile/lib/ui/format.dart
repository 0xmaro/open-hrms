import 'package:intl/intl.dart';

import '../core/models.dart';
import '../l10n/strings.dart';

/// Locale-aware formatting, Latin digits in both languages (same as the web app).
class Fmt {
  Fmt(this.s);
  final S s;

  String get _loc => s.isAr ? 'ar' : 'en';

  String name(Object? person) {
    final p = asMap(person);
    if (p.isEmpty) return '—';
    final ar = p['firstNameAr'];
    if (s.isAr && ar != null && '$ar'.isNotEmpty) return '$ar ${p['lastNameAr'] ?? ''}'.trim();
    return '${p['firstNameEn'] ?? ''} ${p['lastNameEn'] ?? ''}'.trim();
  }

  /// Picks nameAr/nameEn or titleAr/titleEn.
  String label(Object? obj) {
    final o = asMap(obj);
    if (o.isEmpty) return '—';
    return (s.isAr ? (o['nameAr'] ?? o['titleAr']) : (o['nameEn'] ?? o['titleEn']))?.toString() ?? '—';
  }

  String date(Object? v) {
    final d = asDay(v);
    return d == null ? '—' : _latin(DateFormat.yMMMd(_loc).format(d));
  }

  /// "24 Dec 2026" for a one-day range, otherwise "22 Dec 2026 – 24 Dec 2026".
  String dateRange(Object? start, Object? end) {
    final a = date(start), b = date(end);
    return a == b ? a : '$a – $b';
  }

  String time(Object? v) {
    final d = asTime(v);
    return d == null ? '—' : _latin(DateFormat.Hm(_loc).format(d));
  }

  String weekday(Object? v) {
    final d = asDay(v);
    return d == null ? '' : DateFormat.EEEE(_loc).format(d);
  }

  String month(int year, int month) => _latin(DateFormat.yMMMM(_loc).format(DateTime(year, month)));

  String money(Object? v) {
    if (v == null) return '—';
    final n = NumberFormat('#,##0.00', 'en').format(asNum(v));
    return s.isAr ? '$n ${s.t('pay.currency')}' : '${s.t('pay.currency')} $n';
  }

  String number(Object? v) {
    final n = asNum(v);
    return n == n.roundToDouble() ? n.toInt().toString() : n.toStringAsFixed(1);
  }

  /// "1 day" / "2 days"; Arabic: 1 يوم، يومان، 3–10 أيام، 11+ يومًا. Fractions use 11+ form.
  String days(Object? v) {
    final n = asNum(v);
    final t = number(v);
    if (!s.isAr) return n == 1 ? '$t day' : '$t days';
    if (n == 1) return '$t يوم';
    if (n == 2) return 'يومان'; // the dual already means "two days"
    if (n == n.roundToDouble() && n >= 3 && n <= 10) return '$t أيام';
    return '$t يومًا';
  }

  String hours(int minutes) => '${minutes ~/ 60}:${(minutes % 60).toString().padLeft(2, '0')}';

  /// Arabic-Indic digits → Latin, in case the platform's date symbols use them.
  static String _latin(String x) {
    const ar = '٠١٢٣٤٥٦٧٨٩';
    final b = StringBuffer();
    for (final ch in x.runes) {
      final i = ar.indexOf(String.fromCharCode(ch));
      b.write(i >= 0 ? '$i' : String.fromCharCode(ch));
    }
    return b.toString();
  }
}
