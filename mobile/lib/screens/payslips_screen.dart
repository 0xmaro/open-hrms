import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/models.dart';
import '../core/providers.dart';
import '../l10n/strings.dart';
import '../ui/format.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class PayslipsScreen extends ConsumerWidget {
  const PayslipsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final slips = ref.watch(payslipsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('nav.payslips'))),
      body: AsyncBody<List<Json>>(
        value: slips,
        onRetry: () => ref.invalidate(payslipsProvider),
        onRefresh: () async {
          ref.invalidate(payslipsProvider);
          await ref.read(payslipsProvider.future);
        },
        isEmpty: (l) => l.isEmpty,
        emptyText: s.t('dash.noPayslip'),
        builder: (list) => RefreshPage(
          onRefresh: () async {
            ref.invalidate(payslipsProvider);
            await ref.read(payslipsProvider.future);
          },
          children: [
            for (final p in list)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Card(
                  child: ListTile(
                    leading: const CircleAvatar(
                      backgroundColor: Color(0x1A0E5E58),
                      child: Icon(Icons.receipt_long_outlined, color: Brand.teal),
                    ),
                    title: Text(f.month(asNum(asMap(p['run'])['periodYear']).toInt(),
                        asNum(asMap(p['run'])['periodMonth']).toInt())),
                    subtitle: Text('${s.t('pay.net')}: ${f.money(p['net'])}'),
                    trailing: StatusChip('${asMap(p['run'])['status']}'),
                    onTap: () => context.push('/payslips/${p['id']}'),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class PayslipDetailScreen extends ConsumerWidget {
  const PayslipDetailScreen({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = S.of(context);
    final f = Fmt(s);
    final slip = ref.watch(payslipProvider(id));
    return Scaffold(
      appBar: AppBar(title: Text(s.t('pay.payslip'))),
      body: AsyncBody<Json>(
        value: slip,
        onRetry: () => ref.invalidate(payslipProvider(id)),
        onRefresh: () async {
          ref.invalidate(payslipProvider(id));
          await ref.read(payslipProvider(id).future);
        },
        builder: (p) {
          final run = asMap(p['run']);
          final lines = asList(p['lines']);
          final earnings = lines.where((l) => l['type'] != 'DEDUCTION').toList();
          final deductions = lines.where((l) => l['type'] == 'DEDUCTION').toList();
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Container(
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
                  padding: const EdgeInsets.all(20),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(f.month(asNum(run['periodYear']).toInt(), asNum(run['periodMonth']).toInt()),
                        style: const TextStyle(color: Colors.white70)),
                    const SizedBox(height: 6),
                    Text(s.t('pay.net'), style: const TextStyle(color: Colors.white)),
                    Text(f.money(p['net']),
                        key: const Key('netPay'),
                        style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 4),
                    Text(f.name(p['employee']), style: const TextStyle(color: Colors.white70)),
                  ]),
                ),
              ),
              SectionTitle(s.t('pay.earnings')),
              _Lines(lines: earnings, f: f),
              if (deductions.isNotEmpty) ...[
                SectionTitle(s.t('pay.deductions')),
                _Lines(lines: deductions, f: f, negative: true),
              ],
              const SizedBox(height: 12),
              Card(
                child: Column(children: [
                  _Row(s.t('pay.basic'), f.money(p['basic'])),
                  _Row(s.t('pay.allowances'), f.money(p['totalAllowances'])),
                  _Row(s.t('pay.deductions'), '− ${f.money(p['totalDeductions'])}'),
                  const Divider(height: 1),
                  _Row(s.t('pay.net'), f.money(p['net']), bold: true),
                ]),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Lines extends StatelessWidget {
  const _Lines({required this.lines, required this.f, this.negative = false});
  final List<Json> lines;
  final Fmt f;
  final bool negative;
  @override
  Widget build(BuildContext context) => Card(
        child: Column(children: [
          for (final l in lines) _Row(f.label(l), '${negative ? '− ' : ''}${f.money(l['amount'])}'),
          if (lines.isEmpty) const _Row('—', ''),
        ]),
      );
}

class _Row extends StatelessWidget {
  const _Row(this.label, this.value, {this.bold = false});
  final String label;
  final String value;
  final bool bold;
  @override
  Widget build(BuildContext context) {
    final style = TextStyle(fontWeight: bold ? FontWeight.w700 : FontWeight.normal);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(children: [
        Expanded(child: Text(label, style: style)),
        Text(value, style: style),
      ]),
    );
  }
}
