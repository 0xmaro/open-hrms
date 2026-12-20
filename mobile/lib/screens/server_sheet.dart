import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/config.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/widgets.dart';

/// Bottom sheet to change the API server address (reachable from login and profile).
Future<void> showServerSheet(BuildContext context) => showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => const _ServerSheet(),
    );

class _ServerSheet extends ConsumerStatefulWidget {
  const _ServerSheet();
  @override
  ConsumerState<_ServerSheet> createState() => _ServerSheetState();
}

class _ServerSheetState extends ConsumerState<_ServerSheet> {
  late final _ctrl = TextEditingController(text: ref.read(serverUrlProvider));
  String? _error;
  String? _status;
  bool _testing = false;

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _test() async {
    final s = S.of(context);
    final url = normalizeServerUrl(_ctrl.text);
    if (url == null) return setState(() => _error = s.t('server.invalid'));
    setState(() {
      _error = null;
      _status = null;
      _testing = true;
    });
    try {
      await Dio(BaseOptions(connectTimeout: const Duration(seconds: 6), receiveTimeout: const Duration(seconds: 6)))
          .get<dynamic>('${apiBase(url)}/health');
      if (mounted) setState(() => _status = s.t('server.ok'));
    } catch (e) {
      if (mounted) setState(() => _error = errorText(s, e));
    } finally {
      if (mounted) setState(() => _testing = false);
    }
  }

  /// A test result belongs to the address it was run for; editing the address clears it.
  void _edited() {
    if (_status != null || _error != null) {
      setState(() {
        _status = null;
        _error = null;
      });
    }
  }

  Future<void> _save() async {
    final s = S.of(context);
    final url = normalizeServerUrl(_ctrl.text);
    if (url == null) return setState(() => _error = s.t('server.invalid'));
    await ref.read(serverUrlProvider.notifier).set(url == defaultApiUrl ? null : url);
    if (!mounted) return;
    Navigator.pop(context);
    toast(context, s.t('server.saved'));
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(s.t('server.title'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 8),
          Text(s.t('server.help')),
          const SizedBox(height: 16),
          TextField(
            key: const Key('serverField'),
            controller: _ctrl,
            keyboardType: TextInputType.url,
            textDirection: TextDirection.ltr,
            autocorrect: false,
            onChanged: (_) => _edited(),
            decoration: InputDecoration(hintText: s.t('server.hint'), errorText: _error),
          ),
          if (_status != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(children: [
                const Icon(Icons.check_circle, color: Colors.green, size: 18),
                const SizedBox(width: 6),
                Text(_status!),
              ]),
            ),
          const SizedBox(height: 16),
          Row(children: [
            Expanded(
              child: OutlinedButton(
                onPressed: _testing ? null : _test,
                child: _testing
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                    : Text(s.t('server.test')),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(child: FilledButton(onPressed: _save, child: Text(s.t('common.save')))),
          ]),
          TextButton(
            onPressed: () {
              _ctrl.text = defaultApiUrl;
              _edited();
            },
            child: Text('${s.t('server.reset')} (\u2066$defaultApiUrl\u2069)'),
          ),
        ],
      ),
    );
  }
}
