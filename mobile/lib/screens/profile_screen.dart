import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'server_sheet.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final me = ref.watch(sessionProvider).value;
    final locale = ref.watch(localeProvider).languageCode;
    final server = ref.watch(serverUrlProvider);
    if (me == null) return const Scaffold(body: LoadingView());
    final emp = me.employee;

    return Scaffold(
      appBar: AppBar(title: Text(s.t('profile.title'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: Brand.teal,
                  child: Text(
                    emp == null ? '?' : f.name(emp).characters.first,
                    style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w700),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(emp == null ? me.email : f.name(emp),
                        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                    Text(s.t('role.${me.role}'), style: const TextStyle(color: Brand.muted)),
                  ]),
                ),
              ]),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Column(children: [
              _Info(Icons.mail_outline, s.t('profile.email'), me.email, ltr: true),
              if (emp != null) ...[
                _Info(Icons.badge_outlined, s.t('profile.employeeNo'), '${emp['employeeNo'] ?? '—'}', ltr: true),
                _Info(Icons.apartment_outlined, s.t('profile.department'), f.label(emp['department'])),
                _Info(Icons.work_outline, s.t('profile.position'), f.label(emp['position'])),
              ],
            ]),
          ),
          const SizedBox(height: 12),
          Card(
            child: Column(children: [
              ListTile(
                leading: const Icon(Icons.translate, color: Brand.teal),
                title: Text(s.t('profile.language')),
                trailing: SegmentedButton<String>(
                  key: const Key('languageSwitch'),
                  showSelectedIcon: false,
                  segments: const [
                    ButtonSegment(value: 'ar', label: Text('العربية')),
                    ButtonSegment(value: 'en', label: Text('English')),
                  ],
                  selected: {locale},
                  onSelectionChanged: (v) => ref.read(localeProvider.notifier).set(v.first),
                ),
              ),
              ListTile(
                leading: const Icon(Icons.lock_outline, color: Brand.teal),
                title: Text(s.t('profile.changePassword')),
                trailing: Icon(endChevron(context), color: Brand.muted),
                onTap: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  showDragHandle: true,
                  builder: (_) => const _ChangePasswordSheet(),
                ),
              ),
              ListTile(
                leading: const Icon(Icons.dns_outlined, color: Brand.teal),
                title: Text(s.t('server.title')),
                subtitle: Align(
                  alignment: AlignmentDirectional.centerStart,
                  child: Text(server, textDirection: TextDirection.ltr),
                ),
                trailing: Icon(endChevron(context), color: Brand.muted),
                onTap: () => showServerSheet(context),
              ),
            ]),
          ),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            key: const Key('logoutButton'),
            style: OutlinedButton.styleFrom(
              foregroundColor: Brand.danger,
              minimumSize: const Size.fromHeight(48),
              side: const BorderSide(color: Brand.danger),
            ),
            onPressed: () => ref.read(sessionProvider.notifier).logout(),
            icon: const Icon(Icons.logout),
            label: Text(s.t('profile.logout')),
          ),
        ],
      ),
    );
  }
}

class _Info extends StatelessWidget {
  const _Info(this.icon, this.label, this.value, {this.ltr = false});
  final IconData icon;
  final String label;
  final String value;
  final bool ltr;
  @override
  Widget build(BuildContext context) => ListTile(
        leading: Icon(icon, color: Brand.muted),
        title: Text(label, style: const TextStyle(color: Brand.muted, fontSize: 13)),
        // LTR values (email, employee number) still sit on the start side of an Arabic screen.
        subtitle: Align(
          alignment: AlignmentDirectional.centerStart,
          child: Text(value,
              textDirection: ltr ? TextDirection.ltr : null, style: const TextStyle(color: Brand.ink, fontSize: 15)),
        ),
      );
}

class _ChangePasswordSheet extends ConsumerStatefulWidget {
  const _ChangePasswordSheet();
  @override
  ConsumerState<_ChangePasswordSheet> createState() => _ChangePasswordSheetState();
}

class _ChangePasswordSheetState extends ConsumerState<_ChangePasswordSheet> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _new = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _new.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final s = S.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(apiProvider)
          .post<dynamic>('/auth/change-password', {'currentPassword': _current.text, 'newPassword': _new.text});
      if (!mounted) return;
      final messenger = ScaffoldMessenger.of(context);
      Navigator.pop(context);
      messenger.showSnackBar(SnackBar(content: Text(s.t('profile.passwordChanged'))));
      // The server revokes every refresh token on a password change, so sign in again.
      await ref.read(sessionProvider.notifier).logout();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(s, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(s.t('profile.changePassword'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16),
          TextFormField(
            controller: _current,
            obscureText: true,
            decoration: InputDecoration(labelText: s.t('profile.current')),
            validator: (v) => (v ?? '').isEmpty ? s.t('login.required') : null,
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _new,
            obscureText: true,
            decoration: InputDecoration(labelText: s.t('profile.new'), helperText: s.t('profile.passwordRule')),
            validator: (v) {
              final t = v ?? '';
              if (t.length < 8 || !RegExp(r'[A-Za-z]').hasMatch(t) || !RegExp(r'\d').hasMatch(t)) {
                return s.t('profile.passwordRule');
              }
              return null;
            },
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _confirm,
            obscureText: true,
            decoration: InputDecoration(labelText: s.t('profile.confirm')),
            validator: (v) => v != _new.text ? s.t('profile.mismatch') : null,
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: Brand.danger)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: _busy
                ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                : Text(s.t('common.save')),
          ),
        ]),
      ),
    );
  }
}
