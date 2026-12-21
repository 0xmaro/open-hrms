import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api_client.dart';
import '../l10n/strings.dart';
import 'theme.dart';

/// User-facing text for an error from the API.
String errorText(S s, Object error) {
  final e = ApiException.from(error);
  switch (e.kind) {
    case 'network':
      return s.t('errors.network');
    case 'forbidden':
      return s.t('errors.forbidden');
    case 'server':
      return s.t('errors.server');
    default:
      // Validation and business errors from the API carry an English message; show it as is.
      return e.message ?? s.t('errors.unknown');
  }
}

void toast(BuildContext context, String text, {bool error = false}) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text), backgroundColor: error ? Brand.danger : null));
}

/// Directional chevron that points toward the inline end side in both LTR and RTL.
IconData endChevron(BuildContext context) =>
    Directionality.of(context) == TextDirection.rtl ? Icons.chevron_left_rounded : Icons.chevron_right_rounded;

/// Loading / error-with-retry / data for an [AsyncValue]. [isEmpty] shows the empty state.
///
/// When [onRefresh] is given (screens where this is the whole body), the empty and error
/// states can be pulled down to reload, like the data list. Without it a user on an empty
/// screen had no way to see new data (found on the emulator with payslips).
class AsyncBody<T> extends StatelessWidget {
  const AsyncBody({
    super.key,
    required this.value,
    required this.onRetry,
    required this.builder,
    this.isEmpty,
    this.emptyText,
    this.onRefresh,
  });

  final AsyncValue<T> value;
  final VoidCallback onRetry;
  final Widget Function(T data) builder;
  final bool Function(T data)? isEmpty;
  final String? emptyText;
  final Future<void> Function()? onRefresh;

  Widget _refreshable(Widget child) =>
      onRefresh == null ? child : RefreshableCenter(onRefresh: onRefresh!, child: child);

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    return value.when(
      skipLoadingOnRefresh: true,
      loading: () => const LoadingView(),
      error: (e, _) => _refreshable(ErrorView(message: errorText(s, e), onRetry: onRetry)),
      data: (d) =>
          (isEmpty?.call(d) ?? false) ? _refreshable(EmptyView(text: emptyText ?? s.t('common.empty'))) : builder(d),
    );
  }
}

/// Centers [child] in the available space and supports pull-to-refresh.
class RefreshableCenter extends StatelessWidget {
  const RefreshableCenter({super.key, required this.onRefresh, required this.child});
  final Future<void> Function() onRefresh;
  final Widget child;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: onRefresh,
    child: LayoutBuilder(
      builder: (context, box) => SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        child: ConstrainedBox(
          constraints: BoxConstraints(minHeight: box.maxHeight, minWidth: box.maxWidth),
          child: Center(child: child),
        ),
      ),
    ),
  );
}

/// Calm pulsing skeleton cards instead of a bare spinner.
class LoadingView extends StatefulWidget {
  const LoadingView({super.key, this.lines = 3});
  final int lines;
  @override
  State<LoadingView> createState() => _LoadingViewState();
}

class _LoadingViewState extends State<LoadingView> with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(16),
    child: AnimatedBuilder(
      animation: _ctrl,
      builder: (context, _) {
        final alpha = 0.45 + (_ctrl.value * 0.45);
        final bone = Color.lerp(Brand.line, Colors.white, alpha * 0.35)!;
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            for (var i = 0; i < widget.lines; i++) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Brand.line),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Container(height: 14, width: i.isEven ? 140 : 180, decoration: BoxDecoration(color: bone, borderRadius: BorderRadius.circular(6))),
                    const SizedBox(height: 10),
                    Container(height: 12, width: double.infinity, decoration: BoxDecoration(color: bone, borderRadius: BorderRadius.circular(6))),
                  ],
                ),
              ),
              if (i < widget.lines - 1) const SizedBox(height: 10),
            ],
          ],
        );
      },
    ),
  );
}

class ErrorView extends StatelessWidget {
  const ErrorView({super.key, required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(color: Brand.dangerBg, shape: BoxShape.circle),
            child: const Icon(Icons.cloud_off_rounded, size: 28, color: Brand.danger),
          ),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center, style: const TextStyle(color: Brand.ink2)),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            label: Text(S.of(context).t('common.retry')),
          ),
        ],
      ),
    ),
  );
}

class EmptyView extends StatelessWidget {
  const EmptyView({super.key, required this.text, this.icon = Icons.inbox_outlined});
  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(color: Brand.tealTint, shape: BoxShape.circle),
            child: Icon(icon, size: 26, color: Brand.teal),
          ),
          const SizedBox(height: 12),
          Text(
            text,
            textAlign: TextAlign.center,
            style: const TextStyle(color: Brand.muted, fontSize: 14),
          ),
        ],
      ),
    ),
  );
}

/// A scrollable page that supports pull-to-refresh even when the content is short.
class RefreshPage extends StatelessWidget {
  const RefreshPage({super.key, required this.onRefresh, required this.children});
  final Future<void> Function() onRefresh;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: onRefresh,
    child: ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsetsDirectional.fromSTEB(16, 8, 16, 24),
      children: children,
    ),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing});
  final String text;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsetsDirectional.fromSTEB(4, 16, 4, 8),
    child: Row(
      children: [
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Coloured pill with subtle dot indicator for a status code (PENDING, APPROVED, LATE…).
class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});
  final String status;

  Color get _color => switch (status) {
    'APPROVED' || 'PRESENT' || 'PAID' => Brand.success,
    'PENDING' || 'LATE' || 'INCOMPLETE' || 'DRAFT' => Brand.warning,
    'REJECTED' || 'ABSENT' => Brand.danger,
    'ON_LEAVE' => Brand.info,
    _ => Brand.muted,
  };

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(color: _color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(20)),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 6, height: 6, decoration: BoxDecoration(color: _color, shape: BoxShape.circle)),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            S.of(context).t('status.$status'),
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: _color, fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ),
      ],
    ),
  );
}

class StatTile extends StatelessWidget {
  const StatTile({super.key, required this.label, required this.value, this.icon, this.onTap});
  final String label;
  final String value;
  final IconData? icon;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Card(
    child: InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (icon != null)
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(color: Brand.tealTint, borderRadius: BorderRadius.circular(10)),
                child: Icon(icon, color: Brand.teal, size: 19),
              ),
            if (icon != null) const SizedBox(height: 10),
            FittedBox(
              fit: BoxFit.scaleDown,
              alignment: AlignmentDirectional.centerStart,
              child: Text(
                value,
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Brand.ink),
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(color: Brand.muted, fontSize: 12.5),
            ),
          ],
        ),
      ),
    ),
  );
}

Future<bool> confirm(BuildContext context, String message, {String? title, String? confirmLabel, bool danger = false}) async {
  final s = S.of(context);
  final ok = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      title: title == null ? null : Text(title),
      content: Text(message),
      actions: [
        TextButton(onPressed: () => Navigator.pop(c, false), child: Text(s.t('common.no'))),
        FilledButton(
          style: FilledButton.styleFrom(
            minimumSize: const Size(64, 42),
            backgroundColor: danger ? Brand.danger : Brand.teal,
          ),
          onPressed: () => Navigator.pop(c, true),
          child: Text(confirmLabel ?? s.t('common.yes')),
        ),
      ],
    ),
  );
  return ok ?? false;
}
