import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api_client.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'server_sheet.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  bool _obscure = true;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final s = S.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).login(_email.text.trim(), _password.text);
    } catch (e) {
      final ex = ApiException.from(e);
      setState(() => _error = ex.kind == 'unauthorized' ? s.t('login.invalid') : errorText(s, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final server = ref.watch(serverUrlProvider);
    final locale = ref.watch(localeProvider);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _form,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Align(
                      alignment: AlignmentDirectional.centerEnd,
                      child: TextButton.icon(
                        key: const Key('langToggle'),
                        icon: const Icon(Icons.translate),
                        label: Text(locale.languageCode == 'ar' ? 'English' : 'العربية'),
                        onPressed: () => ref
                            .read(localeProvider.notifier)
                            .set(locale.languageCode == 'ar' ? 'en' : 'ar', syncServer: false),
                      ),
                    ),
                    const SizedBox(height: 12),
                    const _Logo(),
                    const SizedBox(height: 16),
                    Text(s.t('app.name'),
                        textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Brand.teal)),
                    Text(s.t('app.tagline'), textAlign: TextAlign.center, style: const TextStyle(color: Brand.muted)),
                    const SizedBox(height: 32),
                    Text(s.t('login.title'), style: Theme.of(context).textTheme.headlineSmall),
                    const SizedBox(height: 4),
                    Text(s.t('login.subtitle'), style: const TextStyle(color: Brand.muted)),
                    const SizedBox(height: 20),
                    TextFormField(
                      key: const Key('emailField'),
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      textDirection: TextDirection.ltr,
                      autocorrect: false,
                      autofillHints: const [AutofillHints.email],
                      decoration: InputDecoration(labelText: s.t('login.email'), prefixIcon: const Icon(Icons.mail_outline)),
                      validator: (v) {
                        final t = v?.trim() ?? '';
                        if (t.isEmpty) return s.t('login.required');
                        if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(t)) return s.t('login.badEmail');
                        return null;
                      },
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      key: const Key('passwordField'),
                      controller: _password,
                      obscureText: _obscure,
                      textDirection: TextDirection.ltr,
                      autofillHints: const [AutofillHints.password],
                      onFieldSubmitted: (_) => _submit(),
                      decoration: InputDecoration(
                        labelText: s.t('login.password'),
                        prefixIcon: const Icon(Icons.lock_outline),
                        suffixIcon: IconButton(
                          icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                      ),
                      validator: (v) => (v ?? '').isEmpty ? s.t('login.required') : null,
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: const TextStyle(color: Brand.danger)),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      key: const Key('loginButton'),
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(
                              width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                          : Text(s.t('login.submit')),
                    ),
                    const SizedBox(height: 24),
                    TextButton.icon(
                      key: const Key('serverButton'),
                      onPressed: () => showServerSheet(context),
                      icon: const Icon(Icons.dns_outlined, size: 18),
                      // The label follows the app direction; only the URL is isolated as LTR
                      // (U+2066 ... U+2069) so in Arabic the label stays on the right.
                      label: Text('${s.t('server.title')}: \u2066$server\u2069'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Logo extends StatelessWidget {
  const _Logo();
  @override
  Widget build(BuildContext context) => Center(
        child: Container(
          width: 72,
          height: 72,
          decoration: BoxDecoration(color: Brand.teal, borderRadius: BorderRadius.circular(20)),
          alignment: Alignment.center,
          child: Stack(alignment: Alignment.center, children: [
            const Text('م', style: TextStyle(color: Colors.white, fontSize: 38, fontWeight: FontWeight.w800, height: 1.1)),
            PositionedDirectional(
              top: 14,
              end: 14,
              child: Container(
                  width: 10, height: 10, decoration: const BoxDecoration(color: Brand.accent, shape: BoxShape.circle)),
            ),
          ]),
        ),
      );
}
