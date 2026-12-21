import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { api, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { Dept, Employee, EmployeeSummary, Paged, Position, Schedule } from '../lib/types';
import { Async, Card, Field, FormError, Modal, PageHead, Pager, Person, StatusBadge } from '../components/ui';

const STATUSES = ['ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'OFFBOARDING', 'TERMINATED'];

export function EmployeesPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const { can } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [departmentId, setDept] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);

  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Dept[]>('/departments') });
  const list = useQuery({
    queryKey: ['employees', q, departmentId, status, page],
    queryFn: () => api.get<Paged<EmployeeSummary>>(`/employees${qs({ q, departmentId, status, page, pageSize: 20 })}`),
    placeholderData: (prev) => prev,
  });

  return (
    <>
      <PageHead
        title={t('nav.employees')}
        subtitle={t('emp.subtitle')}
        actions={can('employees.write') && <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} />{t('emp.add')}</button>}
      />
      <Card pad={false}>
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} aria-hidden="true" />
            <input className="input" type="search" aria-label={t('emp.search')} placeholder={t('emp.search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          </div>
          <select className="select" aria-label={t('emp.department')} value={departmentId} onChange={(e) => { setDept(e.target.value); setPage(1); }}>
            <option value="">{t('emp.allDepartments')}</option>
            {depts.data?.map((d) => <option key={d.id} value={d.id}>{f.label(d)}</option>)}
          </select>
          <select className="select" aria-label={t('emp.status')} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t('emp.allStatuses')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
          </select>
        </div>
        <Async q={list} empty={(d) => d.items.length === 0}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('emp.name')}</th><th>{t('emp.no')}</th><th>{t('emp.department')}</th>
                      <th>{t('emp.manager')}</th><th>{t('emp.hireDate')}</th><th>{t('emp.status')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((e) => (
                      <tr
                        key={e.id}
                        className="click"
                        tabIndex={0}
                        onClick={() => nav(`/employees/${e.id}`)}
                        onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); nav(`/employees/${e.id}`); } }}
                      >
                        <td><Person p={e} sub={f.label(e.position)} /></td>
                        <td className="num">{e.employeeNo}</td>
                        <td>{f.label(e.department)}</td>
                        <td>{e.manager ? f.name(e.manager) : '—'}</td>
                        <td className="num">{f.date(e.hireDate)}</td>
                        <td><StatusBadge status={e.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager page={d.page} totalPages={d.totalPages} total={d.total} onPage={setPage} />
            </>
          )}
        </Async>
      </Card>
      {creating && <EmployeeForm onClose={() => setCreating(false)} onSaved={(e) => nav(`/employees/${e.id}`)} />}
    </>
  );
}

type FormState = Record<string, string>;
const toForm = (e?: Employee): FormState => ({
  employeeNo: e?.employeeNo ?? '', firstNameEn: e?.firstNameEn ?? '', lastNameEn: e?.lastNameEn ?? '',
  firstNameAr: e?.firstNameAr ?? '', lastNameAr: e?.lastNameAr ?? '', workEmail: e?.workEmail ?? '',
  phone: e?.phone ?? '', nationalId: e?.nationalId ?? '', nationality: e?.nationality ?? '', gender: e?.gender ?? '',
  dateOfBirth: e?.dateOfBirth?.slice(0, 10) ?? '', hireDate: e?.hireDate?.slice(0, 10) ?? new Date().toLocaleDateString('en-CA'),
  employmentType: e?.employmentType ?? 'FULL_TIME', departmentId: e?.departmentId ?? '', positionId: e?.positionId ?? '',
  managerId: e?.managerId ?? '', scheduleId: e?.scheduleId ?? '',
  createAccount: 'yes', role: 'EMPLOYEE', password: '',
});

export function EmployeeForm({ employee, onClose, onSaved }: { employee?: Employee; onClose: () => void; onSaved?: (e: Employee) => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [s, setS] = useState<FormState>(toForm(employee));
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setS({ ...s, [k]: e.target.value });

  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Dept[]>('/departments') });
  const positions = useQuery({ queryKey: ['positions'], queryFn: () => api.get<Position[]>('/positions') });
  const schedules = useQuery({ queryKey: ['schedules'], queryFn: () => api.get<Schedule[]>('/attendance/schedules') });
  const managers = useQuery({
    queryKey: ['employees', 'all-min'],
    queryFn: () => api.get<Paged<EmployeeSummary>>('/employees?pageSize=100&status=ACTIVE'),
  });

  const save = useMutation({
    mutationFn: () => {
      const nul = (v: string) => (v === '' ? null : v);
      const body: Record<string, unknown> = {
        employeeNo: s.employeeNo, firstNameEn: s.firstNameEn, lastNameEn: s.lastNameEn,
        firstNameAr: nul(s.firstNameAr), lastNameAr: nul(s.lastNameAr), workEmail: s.workEmail,
        phone: nul(s.phone), nationalId: nul(s.nationalId), nationality: nul(s.nationality), gender: nul(s.gender),
        dateOfBirth: nul(s.dateOfBirth), hireDate: s.hireDate, employmentType: s.employmentType,
        departmentId: nul(s.departmentId), positionId: nul(s.positionId), managerId: nul(s.managerId), scheduleId: nul(s.scheduleId),
      };
      if (employee) return api.patch<Employee>(`/employees/${employee.id}`, body);
      if (s.createAccount === 'yes') body.account = { role: s.role, password: s.password };
      return api.post<Employee>('/employees', body);
    },
    onSuccess: (e) => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      qc.invalidateQueries({ queryKey: ['employee', e.id] });
      onSaved?.(e);
      onClose();
    },
  });

  const roles = can('users.manage') ? ['EMPLOYEE', 'MANAGER', 'HR', 'ADMIN'] : ['EMPLOYEE', 'MANAGER'];
  return (
    <Modal
      wide
      title={employee ? t('emp.edit') : t('emp.add')}
      onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
        <button className="btn primary" disabled={save.isPending} onClick={() => save.mutate()}>{t('common.save')}</button>
      </>}
    >
      <div className="stack">
        <FormError error={save.error} />
        <div className="form-grid">
          <Field label={t('emp.no')}><input className="input" value={s.employeeNo} onChange={set('employeeNo')} dir="ltr" /></Field>
          <Field label={t('emp.workEmail')}><input className="input" type="email" value={s.workEmail} onChange={set('workEmail')} dir="ltr" /></Field>
          <Field label={t('emp.firstNameEn')}><input className="input" value={s.firstNameEn} onChange={set('firstNameEn')} dir="ltr" /></Field>
          <Field label={t('emp.lastNameEn')}><input className="input" value={s.lastNameEn} onChange={set('lastNameEn')} dir="ltr" /></Field>
          <Field label={t('emp.firstNameAr')}><input className="input" value={s.firstNameAr} onChange={set('firstNameAr')} dir="rtl" /></Field>
          <Field label={t('emp.lastNameAr')}><input className="input" value={s.lastNameAr} onChange={set('lastNameAr')} dir="rtl" /></Field>
          <Field label={t('emp.phone')}><input className="input" value={s.phone} onChange={set('phone')} dir="ltr" /></Field>
          <Field label={t('emp.nationalId')}><input className="input" value={s.nationalId} onChange={set('nationalId')} dir="ltr" /></Field>
          <Field label={t('emp.nationality')}><input className="input" value={s.nationality} onChange={set('nationality')} /></Field>
          <Field label={t('emp.gender')}>
            <select className="select" value={s.gender} onChange={set('gender')}>
              <option value="">—</option><option value="MALE">{t('emp.male')}</option><option value="FEMALE">{t('emp.female')}</option>
            </select>
          </Field>
          <Field label={t('emp.dob')}><input className="input" type="date" value={s.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
          <Field label={t('emp.hireDate')}><input className="input" type="date" value={s.hireDate} onChange={set('hireDate')} /></Field>
          <Field label={t('emp.department')}>
            <select className="select" value={s.departmentId} onChange={set('departmentId')}>
              <option value="">—</option>{depts.data?.map((d) => <option key={d.id} value={d.id}>{f.label(d)}</option>)}
            </select>
          </Field>
          <Field label={t('emp.position')}>
            <select className="select" value={s.positionId} onChange={set('positionId')}>
              <option value="">—</option>
              {positions.data?.filter((p) => !s.departmentId || !p.departmentId || p.departmentId === s.departmentId).map((p) => <option key={p.id} value={p.id}>{f.label(p)}</option>)}
            </select>
          </Field>
          <Field label={t('emp.manager')}>
            <select className="select" value={s.managerId} onChange={set('managerId')}>
              <option value="">—</option>
              {managers.data?.items.filter((m) => m.id !== employee?.id).map((m) => <option key={m.id} value={m.id}>{f.name(m)}</option>)}
            </select>
          </Field>
          <Field label={t('emp.type')}>
            <select className="select" value={s.employmentType} onChange={set('employmentType')}>
              {['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'].map((x) => <option key={x} value={x}>{t(`empType.${x}`)}</option>)}
            </select>
          </Field>
          <Field label={t('emp.schedule')}>
            <select className="select" value={s.scheduleId} onChange={set('scheduleId')}>
              <option value="">{t('emp.defaultSchedule')}</option>
              {schedules.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
        </div>
        {!employee && (
          <div className="card card-pad" style={{ background: 'var(--bg)' }}>
            <div className="form-grid">
              <Field label={t('emp.createAccount')}>
                <select className="select" value={s.createAccount} onChange={set('createAccount')}>
                  <option value="yes">{t('common.yes')}</option><option value="no">{t('common.no')}</option>
                </select>
              </Field>
              {s.createAccount === 'yes' && <>
                <Field label={t('users.role')}>
                  <select className="select" value={s.role} onChange={set('role')}>
                    {roles.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
                  </select>
                </Field>
                <Field label={t('emp.initialPassword')} full><input className="input" type="password" autoComplete="new-password" value={s.password} onChange={set('password')} dir="ltr" /></Field>
                <p className="muted small full" style={{ margin: 0 }}>{t('profile.passwordRule')}</p>
              </>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
