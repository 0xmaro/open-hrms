import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut } from 'lucide-react';
import { api, qs } from '../lib/api';
import { useFmt, monthStartISO, todayISO } from '../lib/format';
import type { AttendanceRecord, Dept, EmployeeSummary, Paged, Schedule } from '../lib/types';
import { Async, Card, FormError, PageHead, Pager, Person, Stat, StatusBadge } from '../components/ui';

interface Today { date: string; isWorkDay: boolean; schedule: Schedule | null; record: AttendanceRecord | null }
interface Summary { workDays: number; presentDays: number; lateDays: number; absentDays: number; leaveDays: number; incompleteDays: number; workedMinutes: number; lateMinutes: number }

/** Asks the browser for a position, but never blocks the punch if it is unavailable. */
function position(): Promise<{ lat?: number; lng?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve({}),
      { timeout: 5000, maximumAge: 60_000 },
    );
  });
}

export function PunchCard() {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(i);
  }, []);
  const today = useQuery({ queryKey: ['attendance', 'today'], queryFn: () => api.get<Today>('/attendance/today') });
  const punch = useMutation({
    mutationFn: async (kind: 'check-in' | 'check-out') => api.post(`/attendance/${kind}`, { ...(await position()), source: 'WEB' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance'] });
      qc.invalidateQueries({ queryKey: ['dash'] });
    },
  });
  const rec = today.data?.record;
  const sched = today.data?.schedule;
  return (
    <section className="punch-card">
      <div className="punch">
        <div>
          <div className="muted small">{t('att.today')}</div>
          <div className="clock num">{f.time(now.toISOString())}</div>
          <div className="muted small" style={{ marginTop: 4 }}>
            {sched ? t('att.shift', { start: sched.startTime, end: sched.endTime }) : ''}
            {today.data && !today.data.isWorkDay && <> · {t('att.dayOff')}</>}
          </div>
        </div>
        <div className="row wrap" style={{ gap: 10 }}>
          <div className="punch-stat">
            <div className="muted small">{t('att.checkIn')}</div>
            <div className="num" style={{ fontWeight: 700 }}>{f.time(rec?.checkIn)}</div>
          </div>
          <div className="punch-stat">
            <div className="muted small">{t('att.checkOut')}</div>
            <div className="num" style={{ fontWeight: 700 }}>{f.time(rec?.checkOut)}</div>
          </div>
          {rec && <StatusBadge status={rec.status} />}
          {!rec?.checkIn ? (
            <button className="btn punch-btn lg" disabled={punch.isPending || today.isLoading} onClick={() => punch.mutate('check-in')}><LogIn size={18} />{t('att.checkIn')}</button>
          ) : !rec.checkOut ? (
            <button className="btn punch-btn lg" disabled={punch.isPending} onClick={() => punch.mutate('check-out')}><LogOut size={18} />{t('att.checkOut')}</button>
          ) : (
            <span className="badge brand">{t('att.done', { hours: f.hours(rec.workedMinutes) })}</span>
          )}
        </div>
      </div>
      {punch.error ? <div style={{ marginTop: 12 }}><FormError error={punch.error} /></div> : null}
    </section>
  );
}

function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="range-picker">
      <label>{t('common.from')}<input className="input" type="date" value={from} max={to} onChange={(e) => onChange(e.target.value, to)} /></label>
      <label>{t('common.to')}<input className="input" type="date" value={to} min={from} onChange={(e) => onChange(from, e.target.value)} /></label>
    </div>
  );
}

export function MyAttendancePage() {
  const { t } = useTranslation();
  const f = useFmt();
  const [range, setRange] = useState({ from: monthStartISO(), to: todayISO() });
  const q = useQuery({
    queryKey: ['attendance', 'me', range],
    queryFn: () => api.get<{ records: AttendanceRecord[]; summary: Summary }>(`/attendance/me${qs(range)}`),
  });
  return (
    <>
      <PageHead title={t('nav.myAttendance')} actions={<RangePicker {...range} onChange={(from, to) => setRange({ from, to })} />} />
      <div className="stack">
        <PunchCard />
        <Async q={q}>
          {(d) => (
            <>
              <div className="grid cols-4">
                <Stat label={t('att.presentDays')} value={d.summary.presentDays} foot={t('att.ofWorkDays', { count: d.summary.workDays })} />
                <Stat label={t('att.lateDays')} value={d.summary.lateDays} foot={t('att.lateMinutes', { count: d.summary.lateMinutes })} />
                <Stat label={t('att.absentDays')} value={d.summary.absentDays} />
                <Stat label={t('att.hours')} value={f.hours(d.summary.workedMinutes)} />
              </div>
              <Card title={t('att.records')} pad={false}>
                <RecordsTable records={d.records} />
              </Card>
            </>
          )}
        </Async>
      </div>
    </>
  );
}

function RecordsTable({ records, withEmployee }: { records: AttendanceRecord[]; withEmployee?: boolean }) {
  const { t } = useTranslation();
  const f = useFmt();
  if (!records.length) return <div className="state">{t('common.empty')}</div>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {withEmployee && <th>{t('emp.name')}</th>}
            <th>{t('common.date')}</th><th>{t('att.checkIn')}</th><th>{t('att.checkOut')}</th>
            <th>{t('att.hours')}</th><th>{t('att.late')}</th><th>{t('emp.status')}</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id}>
              {withEmployee && <td><Person p={r.employee} sub={f.label(r.employee?.department)} /></td>}
              <td className="num">{f.date(r.date)}</td>
              <td className="num">{f.time(r.checkIn)}</td>
              <td className="num">{f.time(r.checkOut)}</td>
              <td className="num">{r.workedMinutes ? f.hours(r.workedMinutes) : '—'}</td>
              <td className="num">{r.lateMinutes ? t('dash.minLate', { count: r.lateMinutes }) : '—'}</td>
              <td><StatusBadge status={r.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface ReportRow extends Summary { employee: EmployeeSummary }

export function TeamAttendancePage() {
  const { t } = useTranslation();
  const f = useFmt();
  const [tab, setTab] = useState<'daily' | 'report'>('daily');
  const [range, setRange] = useState({ from: todayISO(), to: todayISO() });
  const [reportRange, setReportRange] = useState({ from: monthStartISO(), to: todayISO() });
  const [departmentId, setDept] = useState('');
  const [page, setPage] = useState(1);
  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Dept[]>('/departments') });
  const daily = useQuery({
    queryKey: ['attendance', 'list', range, departmentId, page],
    queryFn: () => api.get<Paged<AttendanceRecord>>(`/attendance${qs({ ...range, departmentId, page, pageSize: 50 })}`),
    enabled: tab === 'daily',
  });
  const report = useQuery({
    queryKey: ['attendance', 'report', reportRange, departmentId],
    queryFn: () => api.get<{ rows: ReportRow[] }>(`/attendance/report${qs({ ...reportRange, departmentId })}`),
    enabled: tab === 'report',
  });

  const exportCsv = (rows: ReportRow[]) => {
    const head = ['employeeNo', 'name', 'workDays', 'presentDays', 'lateDays', 'absentDays', 'leaveDays', 'incompleteDays', 'workedHours', 'lateMinutes'];
    const lines = rows.map((r) => [r.employee.employeeNo, f.name(r.employee), r.workDays, r.presentDays, r.lateDays, r.absentDays, r.leaveDays, r.incompleteDays, (r.workedMinutes / 60).toFixed(1), r.lateMinutes]);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `attendance-${reportRange.from}-${reportRange.to}.csv`;
    a.click();
  };

  return (
    <>
      <PageHead title={t('nav.attendance')} />
      <Card pad={false}>
        <div className="tabs">
          <button className={tab === 'daily' ? 'on' : ''} onClick={() => setTab('daily')}>{t('att.daily')}</button>
          <button className={tab === 'report' ? 'on' : ''} onClick={() => setTab('report')}>{t('att.report')}</button>
        </div>
        <div className="toolbar">
          {tab === 'daily'
            ? <RangePicker {...range} onChange={(from, to) => { setRange({ from, to }); setPage(1); }} />
            : <RangePicker {...reportRange} onChange={(from, to) => setReportRange({ from, to })} />}
          <select className="select" value={departmentId} onChange={(e) => setDept(e.target.value)}>
            <option value="">{t('emp.allDepartments')}</option>
            {depts.data?.map((d) => <option key={d.id} value={d.id}>{f.label(d)}</option>)}
          </select>
          {tab === 'report' && report.data && <button className="btn" onClick={() => exportCsv(report.data!.rows)}>{t('common.exportCsv')}</button>}
        </div>
        {tab === 'daily' ? (
          <Async q={daily}>
            {(d) => <><RecordsTable records={d.items} withEmployee /><Pager page={d.page} totalPages={d.totalPages} total={d.total} onPage={setPage} /></>}
          </Async>
        ) : (
          <Async q={report} empty={(d) => d.rows.length === 0}>
            {(d) => (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t('emp.name')}</th><th className="end">{t('att.workDays')}</th><th className="end">{t('att.presentDays')}</th>
                      <th className="end">{t('att.lateDays')}</th><th className="end">{t('att.absentDays')}</th><th className="end">{t('att.leaveDays')}</th>
                      <th className="end">{t('att.incomplete')}</th><th className="end">{t('att.hours')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((r) => (
                      <tr key={r.employee.id}>
                        <td><Person p={r.employee} sub={f.label(r.employee.department)} /></td>
                        <td className="end num">{r.workDays}</td>
                        <td className="end num">{r.presentDays}</td>
                        <td className="end num">{r.lateDays ? <span className="badge warn">{r.lateDays}</span> : 0}</td>
                        <td className="end num">{r.absentDays ? <span className="badge bad">{r.absentDays}</span> : 0}</td>
                        <td className="end num">{r.leaveDays}</td>
                        <td className="end num">{r.incompleteDays}</td>
                        <td className="end num">{f.hours(r.workedMinutes)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Async>
        )}
      </Card>
    </>
  );
}
