import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useFmt } from '../lib/format';
import type { Payslip, PayrollRun, SalaryComponent, SalaryRow } from '../lib/types';
import { Async, BrandMark, Card, Empty, Field, FormError, Modal, PageHead, Person, StatusBadge } from '../components/ui';

export function PayrollPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const nav = useNavigate();
  const [tab, setTab] = useState<'runs' | 'salaries'>('runs');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SalaryRow | null>(null);
  const runs = useQuery({ queryKey: ['payroll', 'runs'], queryFn: () => api.get<PayrollRun[]>('/payroll/runs') });
  const salaries = useQuery({ queryKey: ['payroll', 'salaries'], queryFn: () => api.get<SalaryRow[]>('/payroll/salaries'), enabled: tab === 'salaries' });

  return (
    <>
      <PageHead title={t('nav.payroll')} actions={tab === 'runs' && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />{t('payroll.newRun')}</button>} />
      <Card pad={false}>
        <div className="tabs">
          <button className={tab === 'runs' ? 'on' : ''} onClick={() => setTab('runs')}>{t('payroll.runs')}</button>
          <button className={tab === 'salaries' ? 'on' : ''} onClick={() => setTab('salaries')}>{t('payroll.salaries')}</button>
        </div>
        {tab === 'runs' ? (
          <Async q={runs} empty={(d) => d.length === 0}>
            {(d) => (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t('payroll.period')}</th><th className="end">{t('payroll.employees')}</th><th className="end">{t('payroll.totalNet')}</th><th>{t('emp.status')}</th></tr></thead>
                  <tbody>
                    {d.map((r) => (
                      <tr
                        key={r.id}
                        className="click"
                        tabIndex={0}
                        onClick={() => nav(`/payroll/runs/${r.id}`)}
                        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); nav(`/payroll/runs/${r.id}`); } }}
                      >
                        <td>{f.month(r.periodYear, r.periodMonth)}</td>
                        <td className="end num">{r._count?.payslips ?? 0}</td>
                        <td className="end num">{f.money(r.totalNet)}</td>
                        <td><StatusBadge status={r.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Async>
        ) : (
          <Async q={salaries} empty={(d) => d.length === 0}>
            {(d) => (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t('emp.name')}</th><th className="end">{t('payroll.basic')}</th><th className="end">{t('payroll.allowances')}</th><th className="end">{t('payroll.deductions')}</th><th className="end">{t('payroll.gross')}</th><th /></tr></thead>
                  <tbody>
                    {d.map((r) => {
                      const sum = (type: string) => r.salaryComponents.filter((c) => c.type === type).reduce((s, c) => s + Number(c.amount), 0);
                      return (
                        <tr key={r.id}>
                          <td><Link to={`/employees/${r.id}`}><Person p={r} sub={f.label(r.position)} /></Link></td>
                          <td className="end num">{r.salary ? f.money(r.salary.basic) : <span className="badge warn">{t('payroll.notSet')}</span>}</td>
                          <td className="end num">{f.money(sum('ALLOWANCE'))}</td>
                          <td className="end num">{f.money(sum('DEDUCTION'))}</td>
                          <td className="end num">{r.salary ? f.money(Number(r.salary.basic) + sum('ALLOWANCE')) : '—'}</td>
                          <td className="end"><button className="btn sm" onClick={() => setEditing(r)}><Pencil size={14} />{t('common.edit')}</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Async>
        )}
      </Card>
      {creating && <NewRunModal onClose={() => setCreating(false)} onCreated={(r) => nav(`/payroll/runs/${r.id}`)} />}
      {editing && <SalaryEditor row={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function NewRunModal({ onClose, onCreated }: { onClose: () => void; onCreated: (r: PayrollRun) => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const m = useMutation({
    mutationFn: () => api.post<PayrollRun>('/payroll/runs', { year, month }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['payroll'] }); onCreated(r); },
  });
  return (
    <Modal title={t('payroll.newRun')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('payroll.generate')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <div className="form-grid">
          <Field label={t('payroll.month')}>
            <select className="select" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => <option key={mm} value={mm}>{f.month(year, mm)}</option>)}
            </select>
          </Field>
          <Field label={t('payroll.year')}><input className="input" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} /></Field>
        </div>
        <p className="muted small" style={{ margin: 0 }}>{t('payroll.runNote')}</p>
      </div>
    </Modal>
  );
}

export function SalaryEditor({ row, onClose }: { row: SalaryRow; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [basic, setBasic] = useState(row.salary?.basic ?? '');
  const [comps, setComps] = useState<SalaryComponent[]>(row.salaryComponents.map((c) => ({ ...c, amount: String(c.amount) })));
  const upd = (i: number, k: keyof SalaryComponent, v: string) => setComps(comps.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const m = useMutation({
    mutationFn: () => api.put(`/payroll/salary/${row.id}`, {
      basic: Number(basic),
      components: comps.map(({ type, code, nameEn, nameAr, amount }) => ({ type, code, nameEn, nameAr, amount: Number(amount) })),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payroll'] });
      qc.invalidateQueries({ queryKey: ['salary', row.id] });
      onClose();
    },
  });
  return (
    <Modal wide title={`${t('payroll.salary')} — ${f.name(row)}`} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending || basic === ''} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={`${t('payroll.basic')} (SAR)`}><input className="input" type="number" min={0} step="0.01" value={basic} onChange={(e) => setBasic(e.target.value)} /></Field>
        <h3>{t('payroll.components')}</h3>
        {comps.length === 0 && <div className="muted small">{t('common.empty')}</div>}
        {comps.map((c, i) => (
          <div key={i} className="salary-line-grid">
            <select className="select" aria-label={t('payroll.allowance')} value={c.type} onChange={(e) => upd(i, 'type', e.target.value)}>
              <option value="ALLOWANCE">{t('payroll.allowance')}</option><option value="DEDUCTION">{t('payroll.deduction')}</option>
            </select>
            <input className="input" aria-label={t('payroll.code')} placeholder={t('payroll.code')} value={c.code} onChange={(e) => upd(i, 'code', e.target.value)} dir="ltr" />
            <input className="input" aria-label={t('payroll.nameEn')} placeholder={t('payroll.nameEn')} value={c.nameEn} onChange={(e) => upd(i, 'nameEn', e.target.value)} dir="ltr" />
            <input className="input" aria-label={t('payroll.nameAr')} placeholder={t('payroll.nameAr')} value={c.nameAr} onChange={(e) => upd(i, 'nameAr', e.target.value)} dir="rtl" />
            <input className="input" aria-label={t('common.amount')} type="number" min={0} step="0.01" value={c.amount} onChange={(e) => upd(i, 'amount', e.target.value)} />
            <button className="btn ghost icon-btn sm" aria-label={t('common.delete')} onClick={() => setComps(comps.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>
        ))}
        <div><button className="btn sm" onClick={() => setComps([...comps, { type: 'ALLOWANCE', code: '', nameEn: '', nameAr: '', amount: '' }])}><Plus size={14} />{t('payroll.addComponent')}</button></div>
      </div>
    </Modal>
  );
}

export function PayrollRunPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const f = useFmt();
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['payroll', 'run', id], queryFn: () => api.get<PayrollRun>(`/payroll/runs/${id}`) });
  const act = useMutation({
    mutationFn: (action: 'regenerate' | 'approve' | 'mark-paid' | 'delete') =>
      action === 'delete' ? api.del(`/payroll/runs/${id}`) : api.post(`/payroll/runs/${id}/${action}`),
    onSuccess: (_d, action) => {
      qc.invalidateQueries({ queryKey: ['payroll'] });
      if (action === 'delete') nav('/payroll');
    },
  });
  return (
    <Async q={q}>
      {(r) => (
        <>
          <PageHead
            title={`${t('payroll.run')} — ${f.month(r.periodYear, r.periodMonth)}`}
            subtitle={`${t('payroll.totalNet')}: ${f.money(r.totalNet)}`}
            actions={<>
              <StatusBadge status={r.status} />
              {r.status === 'DRAFT' && <>
                <button className="btn danger" disabled={act.isPending} onClick={() => confirm(t('payroll.confirmDelete')) && act.mutate('delete')}><Trash2 size={16} />{t('common.delete')}</button>
                <button className="btn" disabled={act.isPending} onClick={() => act.mutate('regenerate')}>{t('payroll.regenerate')}</button>
                <button className="btn primary" disabled={act.isPending} onClick={() => confirm(t('payroll.confirmApprove')) && act.mutate('approve')}>{t('payroll.approve')}</button>
              </>}
              {r.status === 'APPROVED' && <button className="btn primary" disabled={act.isPending} onClick={() => act.mutate('mark-paid')}>{t('payroll.markPaid')}</button>}
            </>}
          />
          <div className="stack">
            <FormError error={act.error} />
            <Card pad={false}>
              {!r.payslips?.length ? <Empty /> : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('emp.name')}</th><th className="end">{t('payroll.basic')}</th><th className="end">{t('payroll.allowances')}</th><th className="end">{t('payroll.deductions')}</th><th className="end">{t('payroll.net')}</th><th /></tr></thead>
                    <tbody>
                      {r.payslips.map((p) => (
                        <tr key={p.id}>
                          <td><Person p={p.employee} sub={f.label(p.employee?.department)} /></td>
                          <td className="end num">{f.money(p.basic)}</td>
                          <td className="end num">{f.money(p.totalAllowances)}</td>
                          <td className="end num">{f.money(p.totalDeductions)}</td>
                          <td className="end num" style={{ fontWeight: 600 }}>{f.money(p.net)}</td>
                          <td className="end"><Link to={`/payslips/${p.id}`}>{t('payroll.view')}</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </Async>
  );
}

export function MyPayslipsPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const nav = useNavigate();
  const q = useQuery({ queryKey: ['payslips', 'me'], queryFn: () => api.get<Payslip[]>('/payslips/me') });
  return (
    <>
      <PageHead title={t('nav.myPayslips')} />
      <Card pad={false}>
        <Async q={q} empty={(d) => d.length === 0}>
          {(d) => (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('payroll.period')}</th><th className="end">{t('payroll.gross')}</th><th className="end">{t('payroll.deductions')}</th><th className="end">{t('payroll.net')}</th></tr></thead>
                <tbody>
                  {d.map((p) => (
                    <tr
                      key={p.id}
                      className="click"
                      tabIndex={0}
                      onClick={() => nav(`/payslips/${p.id}`)}
                      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); nav(`/payslips/${p.id}`); } }}
                    >
                      <td>{p.run ? f.month(p.run.periodYear, p.run.periodMonth) : '—'}</td>
                      <td className="end num">{f.money(Number(p.basic) + Number(p.totalAllowances))}</td>
                      <td className="end num">{f.money(p.totalDeductions)}</td>
                      <td className="end num" style={{ fontWeight: 600 }}>{f.money(p.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>
    </>
  );
}

export function PayslipPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const f = useFmt();
  const q = useQuery({ queryKey: ['payslip', id], queryFn: () => api.get<Payslip>(`/payslips/${id}`) });
  return (
    <Async q={q}>
      {(p) => {
        const earnings = p.lines.filter((l) => l.type !== 'DEDUCTION');
        const deductions = p.lines.filter((l) => l.type === 'DEDUCTION');
        return (
          <>
            <PageHead
              title={t('payroll.payslip')}
              subtitle={p.run ? f.month(p.run.periodYear, p.run.periodMonth) : ''}
              actions={<button className="btn no-print" onClick={() => window.print()}><Printer size={16} />{t('common.print')}</button>}
            />
            <div className="card card-pad stack payslip-sheet">
              <div className="spread payslip-head" style={{ flexWrap: 'wrap' }}>
                <div className="row" style={{ gap: 12 }}>
                  <BrandMark />
                  <Person p={p.employee} sub={`${p.employee?.employeeNo} · ${f.label(p.employee?.position)}`} />
                </div>
                <div style={{ textAlign: 'end' }}>
                  <div className="muted small">{t('payroll.net')}</div>
                  <div className="num" style={{ fontSize: 26, fontWeight: 700, color: 'var(--brand-700)' }}>{f.money(p.net)}</div>
                </div>
              </div>
              <div className="grid cols-2">
                <SlipSection title={t('payroll.earnings')} lines={earnings} total={Number(p.basic) + Number(p.totalAllowances)} />
                <SlipSection title={t('payroll.deductions')} lines={deductions} total={Number(p.totalDeductions)} />
              </div>
            </div>
          </>
        );
      }}
    </Async>
  );
}

function SlipSection({ title, lines, total }: { title: string; lines: Payslip['lines']; total: number }) {
  const { t } = useTranslation();
  const f = useFmt();
  return (
    <div>
      <h3 style={{ marginBottom: 8 }}>{title}</h3>
      <table>
        <tbody>
          {lines.length === 0 && <tr><td className="muted">—</td><td /></tr>}
          {lines.map((l) => <tr key={l.code}><td>{f.label(l)}</td><td className="end num">{f.money(l.amount)}</td></tr>)}
          <tr><td style={{ fontWeight: 600 }}>{t('common.total_label')}</td><td className="end num" style={{ fontWeight: 600 }}>{f.money(total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
