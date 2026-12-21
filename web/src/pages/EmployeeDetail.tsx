import { Fragment, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { Employee, EmployeeSummary, LeaveBalance, SalaryRow } from '../lib/types';
import { Async, Card, Empty, Field, FormError, Modal, PageHead, Person, StatusBadge } from '../components/ui';
import { EmployeeForm } from './Employees';
import { BalanceGrid } from './Dashboard';
import { SalaryEditor } from './Payroll';

export function EmployeeDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const f = useFmt();
  const { can, me } = useAuth();
  const [tab, setTab] = useState<'profile' | 'team' | 'leave' | 'salary'>('profile');
  const [editing, setEditing] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [salaryOpen, setSalaryOpen] = useState(false);
  const q = useQuery({ queryKey: ['employee', id], queryFn: () => api.get<Employee>(`/employees/${id}`) });
  const team = useQuery({ queryKey: ['employee', id, 'team'], queryFn: () => api.get<EmployeeSummary[]>(`/employees/${id}/team`), enabled: tab === 'team' });
  const balances = useQuery({ queryKey: ['balances', id], queryFn: () => api.get<LeaveBalance[]>(`/leave/balances/${id}`), enabled: tab === 'leave' });
  const canSalary = can('payroll.manage') || me?.employee?.id === id;
  const salary = useQuery({ queryKey: ['salary', id], queryFn: () => api.get<SalaryRow>(`/payroll/salary/${id}`), enabled: tab === 'salary' && canSalary });

  return (
    <Async q={q}>
      {(e) => (
        <>
          <div className="page-head">
            <div className="emp-hero">
              <div className="avatar lg" aria-hidden="true">
                {f.name(e).split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('')}
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 10 }}>
                  <h1>{f.name(e)}</h1>
                  <StatusBadge status={e.status} />
                </div>
                <p>{e.employeeNo} · {f.label(e.position)} · {f.label(e.department)}</p>
              </div>
            </div>
            {can('employees.write') && (
              <div className="row wrap">
                <button className="btn" onClick={() => setStatusOpen(true)}>{t('emp.changeStatus')}</button>
                <button className="btn primary" onClick={() => setEditing(true)}><Pencil size={16} />{t('common.edit')}</button>
              </div>
            )}
          </div>
          <Card pad={false}>
            <div className="tabs">
              {(['profile', 'team', 'leave', ...(canSalary ? ['salary'] : [])] as const).map((k) => (
                <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k as typeof tab)}>{t(`emp.tab.${k}`)}</button>
              ))}
            </div>
            <div className="card-pad">
              {tab === 'profile' && (
                <div className="grid cols-2">
                  <dl className="dl">
                    <dt>{t('emp.status')}</dt><dd><StatusBadge status={e.status} /></dd>
                    <dt>{t('emp.workEmail')}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{e.workEmail}</dd>
                    <dt>{t('emp.phone')}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{e.phone ?? '—'}</dd>
                    <dt>{t('emp.nationalId')}</dt><dd>{e.nationalId ?? '—'}</dd>
                    <dt>{t('emp.nationality')}</dt><dd>{e.nationality ?? '—'}</dd>
                    <dt>{t('emp.gender')}</dt><dd>{e.gender ? t(`emp.${e.gender === 'MALE' ? 'male' : 'female'}`) : '—'}</dd>
                    <dt>{t('emp.dob')}</dt><dd>{f.date(e.dateOfBirth)}</dd>
                  </dl>
                  <dl className="dl">
                    <dt>{t('emp.hireDate')}</dt><dd>{f.date(e.hireDate)}</dd>
                    {e.endDate && <><dt>{t('emp.endDate')}</dt><dd>{f.date(e.endDate)}</dd></>}
                    <dt>{t('emp.type')}</dt><dd>{e.employmentType ? t(`empType.${e.employmentType}`) : '—'}</dd>
                    <dt>{t('emp.manager')}</dt><dd>{e.manager ? <Link to={`/employees/${e.manager.id}`}>{f.name(e.manager)}</Link> : '—'}</dd>
                    <dt>{t('emp.schedule')}</dt><dd>{e.schedule ? e.schedule.name : t('emp.defaultSchedule')}</dd>
                    <dt>{t('emp.account')}</dt>
                    <dd>{e.user ? <>{t(`role.${e.user.role}`)} · {e.user.isActive ? <span className="badge ok">{t('users.active')}</span> : <span className="badge bad">{t('users.inactive')}</span>}</> : t('emp.noAccount')}</dd>
                  </dl>
                </div>
              )}
              {tab === 'team' && (
                <Async q={team} empty={(d) => d.length === 0}>
                  {(d) => (
                    <div className="stack">
                      {d.map((m) => <Link key={m.id} to={`/employees/${m.id}`}><Person p={m} sub={f.label(m.position)} /></Link>)}
                    </div>
                  )}
                </Async>
              )}
              {tab === 'leave' && <Async q={balances}>{(d) => <BalanceGrid balances={d} />}</Async>}
              {tab === 'salary' && (
                <Async q={salary}>
                  {(s) => !s.salary ? (
                    <div className="stack">
                      <Empty text={t('payroll.noSalary')} />
                      {can('payroll.manage') && <div><button className="btn primary" onClick={() => setSalaryOpen(true)}>{t('payroll.setSalary')}</button></div>}
                    </div>
                  ) : (
                    <div className="stack">
                      <dl className="dl">
                        <dt>{t('payroll.basic')}</dt><dd className="num">{f.money(s.salary.basic)}</dd>
                        {s.salaryComponents.map((c) => (
                          <Fragment key={c.code}><dt>{f.label(c)}</dt><dd className="num">{c.type === 'DEDUCTION' ? '−' : '+'}{f.money(c.amount)}</dd></Fragment>
                        ))}
                      </dl>
                      {can('payroll.manage') && <div><button className="btn" onClick={() => setSalaryOpen(true)}><Pencil size={14} />{t('common.edit')}</button></div>}
                    </div>
                  )}
                </Async>
              )}
            </div>
          </Card>
          {editing && <EmployeeForm employee={e} onClose={() => setEditing(false)} />}
          {statusOpen && <StatusModal employee={e} onClose={() => setStatusOpen(false)} />}
          {salaryOpen && salary.data && <SalaryEditor row={salary.data} onClose={() => setSalaryOpen(false)} />}
        </>
      )}
    </Async>
  );
}

function StatusModal({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [status, setStatus] = useState(employee.status);
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');
  const m = useMutation({
    mutationFn: () => api.post(`/employees/${employee.id}/status`, { status, endDate: endDate || undefined, note: note || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employee', employee.id] });
      qc.invalidateQueries({ queryKey: ['employees'] });
      onClose();
    },
  });
  return (
    <Modal title={t('emp.changeStatus')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className={`btn ${status === 'TERMINATED' ? 'danger' : 'primary'}`} disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={t('emp.status')}>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as Employee['status'])}>
            {['ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'OFFBOARDING', 'TERMINATED'].map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
          </select>
        </Field>
        {(status === 'TERMINATED' || status === 'OFFBOARDING') && (
          <Field label={t('emp.endDate')}><input className="input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></Field>
        )}
        <Field label={t('common.note')}><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {(status === 'TERMINATED' || status === 'SUSPENDED') && <div className="alert">{t('emp.disableWarning')}</div>}
      </div>
    </Modal>
  );
}
