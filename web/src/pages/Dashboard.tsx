import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Clock, Users, Wallet, UserCheck, UserX, AlarmClock, Plane } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { Dept, EmployeeSummary, LeaveBalance, LeaveRequest, Payslip, PayrollRun, AttendanceRecord } from '../lib/types';
import { Async, Card, Empty, PageHead, Person, Stat, StatusBadge } from '../components/ui';
import { PunchCard } from './Attendance';
import { DecisionButtons } from './Leave';

interface TeamToday {
  date: string; total: number; present: number; late: number; notIn: number; onLeave: number;
  rows: { employee: EmployeeSummary; state: string; checkIn: string | null; lateMinutes: number }[];
}
interface HrDash {
  date: string; headcount: number; byStatus: Record<string, number>;
  byDepartment: { department: Dept | null; count: number }[];
  attendanceToday: Omit<TeamToday, 'rows'>;
  lateToday: TeamToday['rows'];
  pendingLeave: number;
  upcomingLeave: LeaveRequest[];
  newHires: EmployeeSummary[];
  lastPayrollRun: PayrollRun | null;
}
interface MyDash {
  date: string; employee: EmployeeSummary | null; today: AttendanceRecord | null; balances: LeaveBalance[];
  pendingRequests: number; unreadNotifications: number; latestPayslip: Payslip | null;
}

export function DashboardPage() {
  const { can } = useAuth();
  if (can('reports.all')) return <HrDashboard />;
  if (can('reports.team')) return <ManagerDashboard />;
  return <EmployeeDashboard />;
}

function Greeting() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const f = useFmt();
  return <PageHead title={t('dash.hello', { name: me?.employee ? f.name(me.employee).split(' ')[0] : '' })} subtitle={new Date().toLocaleDateString(f.ar ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />;
}

function HrDashboard() {
  const { t } = useTranslation();
  const f = useFmt();
  const q = useQuery({ queryKey: ['dash', 'hr'], queryFn: () => api.get<HrDash>('/dashboard/hr') });
  return (
    <>
      <Greeting />
      <Async q={q}>
        {(d) => {
          const max = Math.max(1, ...d.byDepartment.map((x) => x.count));
          const a = d.attendanceToday;
          return (
            <div className="stack">
              <div className="grid cols-4">
                <Stat icon={<Users size={16} />} label={t('dash.headcount')} value={f.num(d.headcount)} foot={t('dash.onboarding', { count: d.byStatus.ONBOARDING ?? 0 })} />
                <Stat icon={<UserCheck size={16} />} label={t('dash.presentToday')} value={`${a.present + a.late}/${a.total}`} foot={t('dash.lateCount', { count: a.late })} />
                <Stat icon={<CalendarDays size={16} />} label={t('dash.pendingLeave')} value={f.num(d.pendingLeave)} foot={<Link to="/approvals">{t('dash.review')}</Link>} />
                <Stat icon={<Wallet size={16} />} label={t('dash.lastPayroll')} value={d.lastPayrollRun ? f.money(d.lastPayrollRun.totalNet) : '—'} foot={d.lastPayrollRun ? <>{f.month(d.lastPayrollRun.periodYear, d.lastPayrollRun.periodMonth)} · <StatusBadge status={d.lastPayrollRun.status} /></> : t('dash.noPayroll')} />
              </div>
              <div className="grid cols-2">
                <Card title={t('dash.byDepartment')}>
                  {d.byDepartment.length === 0 ? <Empty /> : d.byDepartment.sort((x, y) => y.count - x.count).map((r) => (
                    <div className="bar-row" key={r.department?.id ?? 'none'}>
                      <span>{r.department ? f.label(r.department) : t('common.unassigned')}</span>
                      <div className="bar"><i style={{ width: `${(r.count / max) * 100}%` }} /></div>
                      <span className="num end">{r.count}</span>
                    </div>
                  ))}
                </Card>
                <Card title={t('dash.attendanceToday')}>
                  {a.total > 0 && (
                    <div className="att-strip" aria-hidden="true">
                      {a.present > 0 && <i className="ok" style={{ flex: a.present }} />}
                      {a.late > 0 && <i className="warn" style={{ flex: a.late }} />}
                      {a.onLeave > 0 && <i className="info" style={{ flex: a.onLeave }} />}
                      {a.notIn > 0 && <i className="muted" style={{ flex: a.notIn }} />}
                    </div>
                  )}
                  <div className="grid cols-2" style={{ gap: 10 }}>
                    <MiniStat icon={<UserCheck size={15} />} label={t('status.PRESENT')} value={a.present} />
                    <MiniStat icon={<AlarmClock size={15} />} label={t('status.LATE')} value={a.late} />
                    <MiniStat icon={<UserX size={15} />} label={t('status.NOT_IN')} value={a.notIn} />
                    <MiniStat icon={<Plane size={15} />} label={t('status.ON_LEAVE')} value={a.onLeave} />
                  </div>
                  {d.lateToday.length > 0 && (
                    <div style={{ marginTop: 16 }} className="stack">
                      <h3>{t('dash.lateArrivals')}</h3>
                      {d.lateToday.map((r) => (
                        <div className="spread" key={r.employee.id}>
                          <Person p={r.employee} sub={f.label(r.employee.department)} />
                          <span className="badge warn">{t('dash.minLate', { count: r.lateMinutes })}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
              <div className="grid cols-2">
                <Card title={t('dash.upcomingLeave')} pad={false}>
                  {d.upcomingLeave.length === 0 ? <Empty /> : (
                    <div className="table-wrap">
                      <table><tbody>
                        {d.upcomingLeave.map((l) => (
                          <tr key={l.id}>
                            <td><Person p={l.employee} sub={f.label(l.leaveType)} /></td>
                            <td className="end num small">{f.date(l.startDate)} → {f.date(l.endDate)}</td>
                          </tr>
                        ))}
                      </tbody></table>
                    </div>
                  )}
                </Card>
                <Card title={t('dash.newHires')} pad={false}>
                  {d.newHires.length === 0 ? <Empty /> : (
                    <div className="table-wrap">
                      <table><tbody>
                        {d.newHires.map((e) => (
                          <tr key={e.id}>
                            <td><Link to={`/employees/${e.id}`}><Person p={e} sub={f.label(e.position)} /></Link></td>
                            <td className="end"><StatusBadge status={e.status} /></td>
                          </tr>
                        ))}
                      </tbody></table>
                    </div>
                  )}
                </Card>
              </div>
            </div>
          );
        }}
      </Async>
    </>
  );
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="mini-stat">
      <div className="stat-label">{icon}{label}</div>
      <div className="num mini-val">{value}</div>
    </div>
  );
}

function ManagerDashboard() {
  const { t } = useTranslation();
  const f = useFmt();
  const q = useQuery({
    queryKey: ['dash', 'manager'],
    queryFn: () => api.get<{ team: TeamToday; pendingApprovals: LeaveRequest[] }>('/dashboard/manager'),
  });
  return (
    <>
      <Greeting />
      <div className="stack">
        <PunchCard />
        <Async q={q}>
          {(d) => (
            <>
              <div className="grid cols-4">
                <Stat icon={<Users size={16} />} label={t('dash.teamSize')} value={d.team.total} />
                <Stat icon={<UserCheck size={16} />} label={t('status.PRESENT')} value={d.team.present} />
                <Stat icon={<AlarmClock size={16} />} label={t('status.LATE')} value={d.team.late} />
                <Stat icon={<CalendarDays size={16} />} label={t('dash.pendingLeave')} value={d.pendingApprovals.length} />
              </div>
              <div className="grid cols-2">
                <Card title={t('dash.teamToday')} pad={false}>
                  {d.team.rows.length === 0 ? <Empty /> : (
                    <div className="table-wrap">
                      <table><tbody>
                        {d.team.rows.map((r) => (
                          <tr key={r.employee.id}>
                            <td><Person p={r.employee} sub={f.label(r.employee.position)} /></td>
                            <td className="num">{f.time(r.checkIn)}</td>
                            <td className="end"><StatusBadge status={r.state} /></td>
                          </tr>
                        ))}
                      </tbody></table>
                    </div>
                  )}
                </Card>
                <Card title={t('nav.approvals')} pad={false} actions={<Link to="/approvals">{t('common.viewAll')}</Link>}>
                  {d.pendingApprovals.length === 0 ? <Empty text={t('leave.noPending')} /> : (
                    <div className="table-wrap">
                      <table><tbody>
                        {d.pendingApprovals.map((l) => (
                          <tr key={l.id}>
                            <td><Person p={l.employee} sub={`${f.label(l.leaveType)} · ${Number(l.days)} ${t('common.days')}`} /></td>
                            <td className="num small">{f.date(l.startDate)} → {f.date(l.endDate)}</td>
                            <td className="end"><DecisionButtons id={l.id} /></td>
                          </tr>
                        ))}
                      </tbody></table>
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </Async>
      </div>
    </>
  );
}

function EmployeeDashboard() {
  const { t } = useTranslation();
  const f = useFmt();
  const q = useQuery({ queryKey: ['dash', 'me'], queryFn: () => api.get<MyDash>('/dashboard/me') });
  return (
    <>
      <Greeting />
      <div className="stack">
        <PunchCard />
        <Async q={q}>
          {(d) => (
            <>
              <div className="grid cols-3">
                <Stat icon={<CalendarDays size={16} />} label={t('dash.pendingRequests')} value={d.pendingRequests} foot={<Link to="/my/leave">{t('leave.new')}</Link>} />
                <Stat icon={<Clock size={16} />} label={t('dash.annualLeft')} value={d.balances.find((b) => b.leaveType.code === 'ANNUAL')?.remaining ?? '—'} foot={t('common.days')} />
                <Stat icon={<Wallet size={16} />} label={t('dash.lastPayslip')} value={d.latestPayslip ? f.money(d.latestPayslip.net) : '—'} foot={d.latestPayslip?.run ? <Link to={`/payslips/${d.latestPayslip.id}`}>{f.month(d.latestPayslip.run.periodYear, d.latestPayslip.run.periodMonth)}</Link> : t('dash.noPayslip')} />
              </div>
              <Card title={t('leave.balances')}>
                <BalanceGrid balances={d.balances} />
              </Card>
            </>
          )}
        </Async>
      </div>
    </>
  );
}

export function BalanceGrid({ balances }: { balances: LeaveBalance[] }) {
  const { t } = useTranslation();
  const f = useFmt();
  if (!balances.length) return <Empty />;
  return (
    <div className="grid cols-3">
      {balances.map((b) => (
        <div key={b.leaveType.id} className="balance-tile">
          <div className="spread"><h3>{f.label(b.leaveType)}</h3><span className="num muted small">{b.remaining}/{b.entitled}</span></div>
          <div className="meter"><i style={{ width: `${b.entitled ? Math.min(100, (b.remaining / b.entitled) * 100) : 0}%` }} /></div>
          <div className="muted small" style={{ marginTop: 8 }}>{t('leave.usedPending', { used: b.used, pending: b.pending })}</div>
        </div>
      ))}
    </div>
  );
}
