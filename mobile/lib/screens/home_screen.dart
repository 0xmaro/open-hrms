import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/location.dart';
import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

final locationFetcherProvider = Provider<LocationFetcher>((ref) => currentLocation);

class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final me = ref.watch(sessionProvider).value;
    final dash = ref.watch(dashboardMeProvider);
    final unread = dash.value == null ? 0 : asNum(dash.value!['unreadNotifications']).toInt();

    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('app.name'), style: const TextStyle(color: Brand.teal, fontWeight: FontWeight.w800)),
        actions: [
          IconButton(
            key: const Key('notificationsButton'),
            tooltip: s.t('nav.notifications'),
            onPressed: () => context.push('/notifications'),
            icon: Badge(
              isLabelVisible: unread > 0,
              label: Text('$unread'),
              child: const Icon(Icons.notifications_outlined),
            ),
          ),
        ],
      ),
      body: AsyncBody<Json>(
        value: dash,
        onRetry: () => ref.invalidate(dashboardMeProvider),
        onRefresh: () async {
          ref.invalidate(dashboardMeProvider);
          await ref.read(dashboardMeProvider.future);
        },
        builder: (d) {
          if (d['employee'] == null) {
            return EmptyView(text: s.t('dash.noEmployee'), icon: Icons.person_off_outlined);
          }
          final balances = asList(d['balances']);
          final annual = balances.firstWhere(
            (b) => asMap(b['leaveType'])['code'] == 'ANNUAL',
            orElse: () => balances.isEmpty ? <String, dynamic>{} : balances.first,
          );
          final slip = d['latestPayslip'] == null ? null : asMap(d['latestPayslip']);
          final run = asMap(slip?['run']);
          return RefreshPage(
            onRefresh: () async {
              ref.invalidate(dashboardMeProvider);
              ref.invalidate(todayProvider);
              await ref.read(dashboardMeProvider.future);
            },
            children: [
              Text(s.t('dash.hello', {'name': f.name(d['employee'])}),
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700)),
              Text('${f.weekday(d['date'])} · ${f.date(d['date'])}', style: const TextStyle(color: Brand.muted)),
              const SizedBox(height: 16),
              const PunchCard(),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: StatTile(
                    icon: Icons.beach_access_outlined,
                    label: s.t('dash.annualLeft'),
                    value: annual.isEmpty ? '—' : f.days(annual['remaining']),
                    onTap: () => context.go('/leave'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: StatTile(
                    icon: Icons.receipt_long_outlined,
                    label: s.t('dash.lastPayslip'),
                    value: slip == null ? s.t('dash.noPayslip') : f.money(slip['net']),
                    onTap: slip == null ? null : () => context.push('/payslips/${slip['id']}'),
                  ),
                ),
              ]),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(
                  child: StatTile(
                    icon: Icons.notifications_none,
                    label: s.t('dash.unread'),
                    value: '$unread',
                    onTap: () => context.push('/notifications'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: StatTile(
                    icon: Icons.hourglass_empty,
                    label: s.t('dash.pendingRequests'),
                    value: f.number(d['pendingRequests']),
                    onTap: () => context.go('/leave'),
                  ),
                ),
              ]),
              if (slip != null && run.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(f.month(asNum(run['periodYear']).toInt(), asNum(run['periodMonth']).toInt()),
                      style: const TextStyle(color: Brand.muted, fontSize: 12)),
                ),
              if (me != null && (me.canApprove || me.hasTeamView)) ...[
                const SizedBox(height: 8),
                if (me.canApprove)
                  _LinkTile(icon: Icons.fact_check_outlined, text: s.t('nav.approvals'), to: '/approvals'),
                if (me.hasTeamView) _LinkTile(icon: Icons.groups_outlined, text: s.t('nav.team'), to: '/team'),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _LinkTile extends StatelessWidget {
  const _LinkTile({required this.icon, required this.text, required this.to});
  final IconData icon;
  final String text;
  final String to;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Card(
          child: ListTile(
            leading: Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(color: Brand.tealTint, borderRadius: BorderRadius.circular(10)),
              child: Icon(icon, color: Brand.teal, size: 20),
            ),
            title: Text(text, style: const TextStyle(fontWeight: FontWeight.w600)),
            trailing: Icon(endChevron(context), color: Brand.muted),
            onTap: () => context.push(to),
          ),
        ),
      );
}

/// Today's shift and the check-in / check-out button.
class PunchCard extends ConsumerStatefulWidget {
  const PunchCard({super.key});
  @override
  ConsumerState<PunchCard> createState() => _PunchCardState();
}

class _PunchCardState extends ConsumerState<PunchCard> {
  bool _busy = false;

  Future<void> _punch(bool checkIn) async {
    final s = S.of(context);
    setState(() => _busy = true);
    try {
      final loc = await ref.read(locationFetcherProvider)();
      await ref.read(apiProvider).post<dynamic>(
        checkIn ? '/attendance/check-in' : '/attendance/check-out',
        {'source': 'MOBILE', ...?loc},
      );
      ref.invalidate(todayProvider);
      ref.invalidate(dashboardMeProvider);
      ref.invalidate(myAttendanceProvider);
      if (mounted) toast(context, s.t('att.punched'));
    } catch (e) {
      if (mounted) toast(context, errorText(s, e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final f = Fmt(s);
    final today = ref.watch(todayProvider);
    return Container(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: AlignmentDirectional.topStart,
          end: AlignmentDirectional.bottomEnd,
          colors: [Brand.tealDark, Brand.teal],
        ),
        borderRadius: BorderRadius.circular(16),
        boxShadow: const [BoxShadow(color: Color(0x28073B38), blurRadius: 16, offset: Offset(0, 6))],
      ),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: DefaultTextStyle(
          style: const TextStyle(color: Colors.white),
          child: AsyncBody<Json>(
            value: today,
            onRetry: () => ref.invalidate(todayProvider),
            builder: (t) {
              final rec = t['record'] == null ? null : asMap(t['record']);
              final sched = t['schedule'] == null ? null : asMap(t['schedule']);
              final checkedIn = rec?['checkIn'] != null;
              final checkedOut = rec?['checkOut'] != null;
              final shift = t['isWorkDay'] == false
                  ? s.t('att.dayOff')
                  : sched == null
                      ? ''
                      : s.t('att.shift', {'start': sched['startTime'], 'end': sched['endTime']});
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(children: [
                    const Icon(Icons.schedule, color: Brand.accent, size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                        child: Text(s.t('att.today'),
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: Colors.white))),
                    if (shift.isNotEmpty)
                      Flexible(
                        child: Text(
                          shift,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(color: Colors.white70, fontSize: 12.5),
                        ),
                      ),
                  ]),
                  const SizedBox(height: 14),
                  Text(
                    !checkedIn
                        ? s.t('att.notYet')
                        : checkedOut
                            ? s.t('att.done', {'hours': f.hours(asNum(rec!['workedMinutes']).toInt())})
                            : s.t('att.checkedInAt', {'time': f.time(rec!['checkIn'])}),
                    key: const Key('punchStatus'),
                    style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: Colors.white),
                  ),
                  if (checkedIn) ...[
                    const SizedBox(height: 12),
                    Row(children: [
                      Expanded(
                        child: _PunchPill(label: s.t('att.checkIn'), value: f.time(rec!['checkIn'])),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _PunchPill(
                          label: s.t('att.checkOut'),
                          value: checkedOut ? f.time(rec['checkOut']) : '—',
                        ),
                      ),
                    ]),
                    if (asNum(rec['lateMinutes']) > 0) ...[
                      const SizedBox(height: 8),
                      Text(
                        s.t('att.lateMin', {'count': rec['lateMinutes']}),
                        style: const TextStyle(color: Brand.accent, fontWeight: FontWeight.w600, fontSize: 12.5),
                      ),
                    ],
                  ],
                  if (!checkedOut) ...[
                    const SizedBox(height: 16),
                    FilledButton.icon(
                      key: const Key('punchButton'),
                      // Keep the busy state visible on the teal card (the default disabled colours vanish there).
                      style: FilledButton.styleFrom(
                        backgroundColor: Brand.accent,
                        foregroundColor: Brand.tealDark,
                        disabledBackgroundColor: Brand.accent.withValues(alpha: 0.65),
                        disabledForegroundColor: Brand.tealDark,
                      ),
                      onPressed: _busy ? null : () => _punch(!checkedIn),
                      icon: _busy
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Brand.tealDark),
                            )
                          : Icon(checkedIn ? Icons.logout : Icons.login),
                      label: Text(checkedIn ? s.t('att.checkOut') : s.t('att.checkIn')),
                    ),
                  ],
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _PunchPill extends StatelessWidget {
  const _PunchPill({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(color: Colors.white70, fontSize: 11.5)),
            Text(value, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
          ],
        ),
      );
}
