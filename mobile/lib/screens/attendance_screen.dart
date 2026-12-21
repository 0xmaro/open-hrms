import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'home_screen.dart';

class AttendanceScreen extends ConsumerWidget {
  const AttendanceScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final data = ref.watch(myAttendanceProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('nav.attendance'))),
      body: AsyncBody<Json>(
        value: data,
        onRetry: () => ref.invalidate(myAttendanceProvider),
        onRefresh: () async {
          ref.invalidate(myAttendanceProvider);
          await ref.read(myAttendanceProvider.future);
        },
        builder: (d) {
          final sum = asMap(d['summary']);
          final records = asList(d['records']);
          return RefreshPage(
            onRefresh: () async {
              ref.invalidate(myAttendanceProvider);
              ref.invalidate(todayProvider);
              await ref.read(myAttendanceProvider.future);
            },
            children: [
              const PunchCard(),
              SectionTitle('${s.t('att.thisMonth')} · ${f.date(d['from'])} – ${f.date(d['to'])}'),
              Row(children: [
                Expanded(child: StatTile(label: s.t('att.presentDays'), value: f.number(sum['presentDays']))),
                const SizedBox(width: 10),
                Expanded(child: StatTile(label: s.t('att.lateDays'), value: f.number(sum['lateDays']))),
                const SizedBox(width: 10),
                Expanded(child: StatTile(label: s.t('att.absentDays'), value: f.number(sum['absentDays']))),
              ]),
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: StatTile(label: s.t('att.leaveDays'), value: f.number(sum['leaveDays']))),
                const SizedBox(width: 10),
                Expanded(
                    child: StatTile(label: s.t('att.hours'), value: f.hours(asNum(sum['workedMinutes']).toInt()))),
                const SizedBox(width: 10),
                Expanded(child: StatTile(label: s.t('status.INCOMPLETE'), value: f.number(sum['incompleteDays']))),
              ]),
              SectionTitle(s.t('att.records')),
              if (records.isEmpty) EmptyView(text: s.t('common.empty'), icon: Icons.event_busy_outlined),
              for (final r in records)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      title: Text('${f.weekday(r['date'])} · ${f.date(r['date'])}'),
                      subtitle: Text(
                        '${f.time(r['checkIn'])} → ${f.time(r['checkOut'])}'
                        '${asNum(r['lateMinutes']) > 0 ? ' · ${s.t('att.lateMin', {'count': r['lateMinutes']})}' : ''}',
                        textDirection: TextDirection.ltr,
                        textAlign: s.isAr ? TextAlign.right : TextAlign.left,
                      ),
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          StatusChip('${r['status']}'),
                          const SizedBox(height: 4),
                          Text(f.hours(asNum(r['workedMinutes']).toInt()),
                              style: const TextStyle(color: Brand.muted, fontSize: 12)),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
