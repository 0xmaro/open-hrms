import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Pending leave requests the signed-in manager (or HR) can decide on.
class ApprovalsScreen extends ConsumerStatefulWidget {
  const ApprovalsScreen({super.key});
  @override
  ConsumerState<ApprovalsScreen> createState() => _ApprovalsScreenState();
}

class _ApprovalsScreenState extends ConsumerState<ApprovalsScreen> {
  final _busy = <String>{};

  Future<void> _decide(String id, bool approve) async {
    final s = S.of(context);
    String? note;
    if (!approve) {
      note = await _askReason();
      if (note == null) return; // dialog dismissed
    }
    setState(() => _busy.add(id));
    try {
      await ref.read(apiProvider).post<dynamic>(
        '/leave/requests/$id/${approve ? 'approve' : 'reject'}',
        {if (note != null && note.isNotEmpty) 'note': note},
      );
      ref.invalidate(approvalsProvider);
      ref.invalidate(managerDashProvider);
      if (mounted) toast(context, s.t(approve ? 'leave.approved' : 'leave.rejected'));
    } catch (e) {
      if (mounted) toast(context, errorText(s, e), error: true);
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  /// Returns the typed reason ('' allowed), or null when cancelled.
  Future<String?> _askReason() {
    final s = S.of(context);
    final ctrl = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(s.t('leave.rejectTitle')),
        content: TextField(
          key: const Key('rejectReason'),
          controller: ctrl,
          autofocus: true,
          maxLines: 3,
          maxLength: 1000,
          decoration: InputDecoration(labelText: s.t('leave.rejectReason')),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: Text(s.t('common.cancel'))),
          FilledButton(
            key: const Key('confirmReject'),
            style: FilledButton.styleFrom(backgroundColor: Brand.danger, minimumSize: const Size(64, 40)),
            onPressed: () => Navigator.pop(c, ctrl.text.trim()),
            child: Text(s.t('leave.reject')),
          ),
        ],
      ),
    ).whenComplete(ctrl.dispose);
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final f = Fmt(s);
    final data = ref.watch(approvalsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('nav.approvals'))),
      body: AsyncBody<List<Json>>(
        value: data,
        onRetry: () => ref.invalidate(approvalsProvider),
        onRefresh: () async {
          ref.invalidate(approvalsProvider);
          await ref.read(approvalsProvider.future);
        },
        isEmpty: (l) => l.isEmpty,
        emptyText: s.t('leave.noPending'),
        builder: (list) => RefreshPage(
          onRefresh: () async {
            ref.invalidate(approvalsProvider);
            await ref.read(approvalsProvider.future);
          },
          children: [
            for (final r in list)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(f.name(r['employee']), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                      Text(f.label(asMap(r['employee'])['department']), style: const TextStyle(color: Brand.muted)),
                      const SizedBox(height: 8),
                      Text('${f.label(r['leaveType'])} · ${f.days(r['days'])}'),
                      Text(f.dateRange(r['startDate'], r['endDate'])),
                      if ((r['reason'] ?? '').toString().isNotEmpty)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text('${r['reason']}', style: const TextStyle(color: Brand.muted)),
                        ),
                      const SizedBox(height: 12),
                      Row(children: [
                        Expanded(
                          child: OutlinedButton(
                            key: Key('reject-${r['id']}'),
                            style: OutlinedButton.styleFrom(
                                foregroundColor: Brand.danger, side: const BorderSide(color: Brand.danger)),
                            onPressed: _busy.contains(r['id']) ? null : () => _decide(r['id'] as String, false),
                            child: Text(s.t('leave.reject')),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: FilledButton(
                            key: Key('approve-${r['id']}'),
                            style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                            onPressed: _busy.contains(r['id']) ? null : () => _decide(r['id'] as String, true),
                            child: Text(s.t('leave.approve')),
                          ),
                        ),
                      ]),
                    ]),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// The manager's direct reports and their punch state today.
class TeamTodayScreen extends ConsumerWidget {
  const TeamTodayScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final data = ref.watch(managerDashProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('nav.team'))),
      body: AsyncBody<Json>(
        value: data,
        onRetry: () => ref.invalidate(managerDashProvider),
        onRefresh: () async {
          ref.invalidate(managerDashProvider);
          await ref.read(managerDashProvider.future);
        },
        builder: (d) {
          final team = asMap(d['team']);
          final rows = asList(team['rows']);
          final pending = asList(d['pendingApprovals']);
          return RefreshPage(
            onRefresh: () async {
              ref.invalidate(managerDashProvider);
              await ref.read(managerDashProvider.future);
            },
            children: [
              Text(f.date(team['date']), style: const TextStyle(color: Brand.muted)),
              const SizedBox(height: 8),
              GridView.count(
                crossAxisCount: 4,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: 8,
                childAspectRatio: 0.95,
                children: [
                  StatTile(label: s.t('team.present'), value: f.number(team['present'])),
                  StatTile(label: s.t('team.late'), value: f.number(team['late'])),
                  StatTile(label: s.t('team.notIn'), value: f.number(team['notIn'])),
                  StatTile(label: s.t('team.onLeave'), value: f.number(team['onLeave'])),
                ],
              ),
              const SizedBox(height: 8),
              if (rows.isEmpty) EmptyView(text: s.t('team.empty'), icon: Icons.groups_outlined),
              for (final r in rows)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Card(
                    child: ListTile(
                      title: Text(f.name(r['employee'])),
                      // Position on the first line, punch times on the second (they wrapped mid-phrase).
                      subtitle: Text([
                        f.label(asMap(r['employee'])['position']),
                        if (r['checkIn'] != null)
                          [
                            '${s.t('att.checkIn')} ${f.time(r['checkIn'])}',
                            if (r['checkOut'] != null) '${s.t('att.checkOut')} ${f.time(r['checkOut'])}',
                          ].join(' · '),
                      ].join('\n')),
                      trailing: StatusChip('${r['state']}'),
                    ),
                  ),
                ),
              if (pending.isNotEmpty) ...[
                SectionTitle('${s.t('team.pending')} (${pending.length})'),
                for (final p in pending)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Card(
                      child: ListTile(
                        title: Text(f.name(p['employee'])),
                        subtitle: Text(
                            '${f.label(p['leaveType'])} · ${f.dateRange(p['startDate'], p['endDate'])}'),
                      ),
                    ),
                  ),
              ],
            ],
          );
        },
      ),
    );
  }
}
