import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Field errors for a leave request (keys into [S]); empty when valid.
/// Mirrors the API's rules so most mistakes are caught before sending.
Map<String, String> validateLeaveForm({
  required String? leaveTypeId,
  required DateTime? start,
  required DateTime? end,
  String reason = '',
}) {
  final errors = <String, String>{};
  if (leaveTypeId == null || leaveTypeId.isEmpty) errors['type'] = 'leave.err.type';
  if (start == null) errors['start'] = 'leave.err.start';
  if (end == null) errors['end'] = 'leave.err.end';
  if (start != null && end != null) {
    if (end.isBefore(DateTime(start.year, start.month, start.day))) {
      errors['end'] = 'leave.err.order';
    } else if (start.year != end.year) {
      errors['end'] = 'leave.err.year';
    }
  }
  if (reason.trim().length > 1000) errors['reason'] = 'leave.err.reason';
  return errors;
}

/// New leave request. Pops with `true` when the request was created.
class LeaveFormScreen extends ConsumerStatefulWidget {
  const LeaveFormScreen({super.key});
  @override
  ConsumerState<LeaveFormScreen> createState() => _LeaveFormScreenState();
}

class _LeaveFormScreenState extends ConsumerState<LeaveFormScreen> {
  String? _typeId;
  DateTime? _start;
  DateTime? _end;
  final _reason = TextEditingController();
  Map<String, String> _errors = {};
  String? _serverError;
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _pick(bool isStart) async {
    final now = DateTime.now();
    final initial = (isStart ? _start : (_end ?? _start)) ?? now;
    final d = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 2, 12, 31),
    );
    if (d == null) return;
    setState(() {
      if (isStart) {
        _start = d;
        if (_end == null || _end!.isBefore(d)) _end = d;
      } else {
        _end = d;
      }
    });
  }

  Future<void> _submit() async {
    final errors = validateLeaveForm(leaveTypeId: _typeId, start: _start, end: _end, reason: _reason.text);
    setState(() {
      _errors = errors;
      _serverError = null;
    });
    if (errors.isNotEmpty) return;
    final s = S.of(context);
    setState(() => _busy = true);
    try {
      await ref.read(apiProvider).post<dynamic>('/leave/requests', {
        'leaveTypeId': _typeId,
        'startDate': isoDay(_start!),
        'endDate': isoDay(_end!),
        if (_reason.text.trim().isNotEmpty) 'reason': _reason.text.trim(),
      });
      ref.invalidate(myRequestsProvider);
      ref.invalidate(balancesProvider);
      ref.invalidate(dashboardMeProvider);
      if (!mounted) return;
      toast(context, s.t('leave.sent'));
      Navigator.of(context).pop(true);
    } catch (e) {
      setState(() => _serverError = errorText(s, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = S.of(context);
    final f = Fmt(s);
    final types = ref.watch(leaveTypesProvider);
    final balances = ref.watch(balancesProvider).value ?? const [];
    String? err(String k) => _errors[k] == null ? null : s.t(_errors[k]!);

    return Scaffold(
      appBar: AppBar(title: Text(s.t('leave.new'))),
      body: AsyncBody<List<Json>>(
        value: types,
        onRetry: () => ref.invalidate(leaveTypesProvider),
        builder: (list) {
          final active = list.where((t) => t['isActive'] != false).toList();
          final bal = balances.where((b) => asMap(b['leaveType'])['id'] == _typeId).firstOrNull;
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              DropdownButtonFormField<String>(
                key: const Key('leaveType'),
                initialValue: _typeId,
                isExpanded: true,
                decoration: InputDecoration(labelText: s.t('leave.type'), errorText: err('type')),
                items: [
                  for (final t in active) DropdownMenuItem(value: t['id'] as String, child: Text(f.label(t))),
                ],
                onChanged: (v) => setState(() => _typeId = v),
              ),
              if (bal != null)
                Padding(
                  padding: const EdgeInsetsDirectional.only(start: 4, top: 6),
                  child: Text(s.t('leave.available', {'count': f.number(bal['remaining'])}),
                      style: const TextStyle(color: Brand.teal)),
                ),
              const SizedBox(height: 16),
              Row(children: [
                Expanded(
                  child: _DateField(
                    key: const Key('startDate'),
                    label: s.t('common.from'),
                    value: _start == null ? null : f.date(isoDay(_start!)),
                    error: err('start'),
                    onTap: () => _pick(true),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: _DateField(
                    key: const Key('endDate'),
                    label: s.t('common.to'),
                    value: _end == null ? null : f.date(isoDay(_end!)),
                    error: err('end'),
                    onTap: () => _pick(false),
                  ),
                ),
              ]),
              Padding(
                padding: const EdgeInsetsDirectional.only(start: 4, top: 6),
                child: Text(s.t('leave.workingDaysNote'), style: const TextStyle(color: Brand.muted, fontSize: 12)),
              ),
              const SizedBox(height: 16),
              TextField(
                key: const Key('reason'),
                controller: _reason,
                maxLines: 3,
                decoration: InputDecoration(labelText: s.t('leave.reason'), errorText: err('reason')),
              ),
              if (_serverError != null) ...[
                const SizedBox(height: 12),
                Text(_serverError!, style: const TextStyle(color: Brand.danger)),
              ],
              const SizedBox(height: 20),
              FilledButton(
                key: const Key('submitLeave'),
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                    : Text(s.t('leave.submit')),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({super.key, required this.label, required this.value, required this.onTap, this.error});
  final String label;
  final String? value;
  final String? error;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: InputDecorator(
          decoration: InputDecoration(
            labelText: label,
            errorText: error,
            errorMaxLines: 3,
            suffixIcon: const Icon(Icons.calendar_today_outlined, size: 18),
          ),
          child: Text(value ?? '—'),
        ),
      );
}
