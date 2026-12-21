import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class LeaveScreen extends ConsumerWidget {
  const LeaveScreen({super.key});

  Future<void> _cancel(BuildContext context, WidgetRef ref, String id) async {
    final s = S.of(context);
    if (!await confirm(context, s.t('leave.confirmCancel'))) return;
    try {
      await ref.read(apiProvider).post<dynamic>('/leave/requests/$id/cancel');
      ref.invalidate(myRequestsProvider);
      ref.invalidate(balancesProvider);
      ref.invalidate(dashboardMeProvider);
      if (context.mounted) toast(context, s.t('leave.cancelled'));
    } catch (e) {
      if (context.mounted) toast(context, errorText(s, e), error: true);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final balances = ref.watch(balancesProvider);
    final requests = ref.watch(myRequestsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('nav.leave'))),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('newLeave'),
        onPressed: () => context.push('/leave/new'),
        icon: const Icon(Icons.add),
        label: Text(s.t('leave.new')),
      ),
      body: RefreshPage(
        onRefresh: () async {
          ref.invalidate(balancesProvider);
          ref.invalidate(myRequestsProvider);
          await ref.read(myRequestsProvider.future);
        },
        children: [
          SectionTitle(s.t('leave.balances')),
          AsyncBody<List<Json>>(
            value: balances,
            onRetry: () => ref.invalidate(balancesProvider),
            isEmpty: (l) => l.isEmpty,
            builder: (list) => SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (var i = 0; i < list.length; i++) ...[
                    Builder(builder: (_) {
                      final b = list[i];
                      final entitled = asNum(b['entitled']).toDouble();
                      final remaining = asNum(b['remaining']).toDouble();
                      final ratio = entitled > 0 ? (remaining / entitled).clamp(0.0, 1.0) : 0.0;
                      return SizedBox(
                        width: 172,
                        child: Card(
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(f.label(b['leaveType']),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(color: Brand.muted, fontSize: 13)),
                                const SizedBox(height: 6),
                                Text('${f.number(b['remaining'])} / ${f.number(b['entitled'])}',
                                    style: const TextStyle(
                                        fontSize: 20, fontWeight: FontWeight.w700, color: Brand.teal)),
                                const SizedBox(height: 8),
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(4),
                                  child: LinearProgressIndicator(
                                    value: ratio,
                                    minHeight: 6,
                                    backgroundColor: Brand.tealTint,
                                    color: Brand.tealMid,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                    s.t('leave.usedPending',
                                        {'used': f.number(b['used']), 'pending': f.number(b['pending'])}),
                                    style: const TextStyle(fontSize: 11.5, color: Brand.muted)),
                              ],
                            ),
                          ),
                        ),
                      );
                    }),
                    if (i < list.length - 1) const SizedBox(width: 10),
                  ],
                ],
              ),
            ),
          ),
          SectionTitle(s.t('leave.myRequests')),
          AsyncBody<List<Json>>(
            value: requests,
            onRetry: () => ref.invalidate(myRequestsProvider),
            isEmpty: (l) => l.isEmpty,
            builder: (list) => Column(children: [
              for (final r in list)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(
                              child: Text(f.label(r['leaveType']), style: const TextStyle(fontWeight: FontWeight.w600))),
                          StatusChip('${r['status']}'),
                        ]),
                        const SizedBox(height: 6),
                        Text('${f.dateRange(r['startDate'], r['endDate'])} · ${f.days(r['days'])}'),
                        if ((r['reason'] ?? '').toString().isNotEmpty)
                          Text('${r['reason']}', style: const TextStyle(color: Brand.muted)),
                        if ((r['decisionNote'] ?? '').toString().isNotEmpty)
                          Text(s.t('leave.decisionNote', {'note': r['decisionNote']}),
                              style: const TextStyle(color: Brand.muted)),
                        if (r['status'] == 'PENDING' ||
                            (r['status'] == 'APPROVED' && (asDay(r['startDate'])?.isAfter(_today()) ?? false)))
                          Align(
                            alignment: AlignmentDirectional.centerEnd,
                            child: TextButton(
                              key: Key('cancel-${r['id']}'),
                              style: TextButton.styleFrom(foregroundColor: Brand.danger),
                              onPressed: () => _cancel(context, ref, r['id'] as String),
                              child: Text(s.t('leave.cancel')),
                            ),
                          ),
                      ]),
                    ),
                  ),
                ),
              const SizedBox(height: 72),
            ]),
          ),
        ],
      ),
    );
  }

  static DateTime _today() {
    final n = DateTime.now();
    return DateTime(n.year, n.month, n.day);
  }
}
