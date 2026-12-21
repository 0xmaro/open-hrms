import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  Future<void> _run(BuildContext context, WidgetRef ref, String path) async {
    try {
      await ref.read(apiProvider).post<dynamic>(path);
      ref.invalidate(notificationsProvider);
      ref.invalidate(dashboardMeProvider);
    } catch (e) {
      if (context.mounted) toast(context, errorText(S.of(context), e), error: true);
    }
  }

  IconData _icon(String type) => switch (type) {
        'LEAVE_REQUESTED' => Icons.event_note_outlined,
        'LEAVE_APPROVED' => Icons.check_circle_outline,
        'LEAVE_REJECTED' => Icons.cancel_outlined,
        'ATTENDANCE_LATE' || 'ATTENDANCE_MISSING_CHECKOUT' => Icons.schedule,
        'PAYSLIP_AVAILABLE' => Icons.receipt_long_outlined,
        _ => Icons.notifications_none,
      };

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final data = ref.watch(notificationsProvider);
    final unread = asNum(data.value?['unreadCount']).toInt();
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('nav.notifications')),
        actions: [
          if (unread > 0)
            TextButton(
              key: const Key('markAll'),
              onPressed: () => _run(context, ref, '/notifications/read-all'),
              child: Text(s.t('notif.markAll')),
            ),
        ],
      ),
      body: AsyncBody<Json>(
        value: data,
        onRetry: () => ref.invalidate(notificationsProvider),
        onRefresh: () async {
          ref.invalidate(notificationsProvider);
          await ref.read(notificationsProvider.future);
        },
        isEmpty: (d) => asList(d['items']).isEmpty,
        emptyText: s.t('notif.none'),
        builder: (d) => RefreshPage(
          onRefresh: () async {
            ref.invalidate(notificationsProvider);
            await ref.read(notificationsProvider.future);
          },
          children: [
            for (final n in asList(d['items']))
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  color: n['readAt'] == null ? Brand.tealTint : null,
                  child: ListTile(
                    leading: Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: n['readAt'] == null ? Brand.teal : Brand.surface,
                        shape: BoxShape.circle,
                        border: n['readAt'] == null ? null : Border.all(color: Brand.line),
                      ),
                      child: Icon(
                        _icon('${n['type']}'),
                        color: n['readAt'] == null ? Colors.white : Brand.teal,
                        size: 20,
                      ),
                    ),
                    title: Text('${(s.isAr ? n['titleAr'] : n['titleEn']) ?? ''}',
                        style: TextStyle(fontWeight: n['readAt'] == null ? FontWeight.w700 : FontWeight.w500)),
                    subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      if ((s.isAr ? n['bodyAr'] : n['bodyEn']) != null) Text('${s.isAr ? n['bodyAr'] : n['bodyEn']}'),
                      const SizedBox(height: 2),
                      Text('${f.date(n['createdAt'])} ${f.time(n['createdAt'])}',
                          style: const TextStyle(fontSize: 11.5, color: Brand.muted)),
                    ]),
                    trailing: n['readAt'] == null
                        ? Container(width: 8, height: 8, decoration: const BoxDecoration(color: Brand.tealMid, shape: BoxShape.circle))
                        : null,
                    onTap: n['readAt'] == null ? () => _run(context, ref, '/notifications/${n['id']}/read') : null,
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
