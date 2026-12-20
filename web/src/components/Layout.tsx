import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Bell, Building2, CalendarCheck, CalendarDays, Clock, FileText, Gauge, Languages, LogOut, Menu,
  Settings, ShieldCheck, Users, Wallet, CheckSquare, User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { setLanguage } from '../i18n';
import { useFmt } from '../lib/format';

type Item = { to: string; label: string; icon: React.ReactNode; perms?: string[] };

export function Layout() {
  const { t, i18n } = useTranslation();
  const { me, can, logout } = useAuth();
  const f = useFmt();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [loc.pathname]);

  const unread = useQuery({
    queryKey: ['notifications', 'count'],
    queryFn: () => api.get<{ unreadCount: number }>('/notifications?pageSize=1'),
    refetchInterval: 60_000,
  });

  const groups: { title: string; items: Item[] }[] = [
    {
      title: t('nav.me'),
      items: [
        { to: '/', label: t('nav.dashboard'), icon: <Gauge size={18} /> },
        { to: '/my/attendance', label: t('nav.myAttendance'), icon: <Clock size={18} />, perms: ['attendance.self'] },
        { to: '/my/leave', label: t('nav.myLeave'), icon: <CalendarDays size={18} />, perms: ['leave.self'] },
        { to: '/my/payslips', label: t('nav.myPayslips'), icon: <FileText size={18} />, perms: ['payslips.self'] },
      ],
    },
    {
      title: t('nav.team'),
      items: [
        { to: '/approvals', label: t('nav.approvals'), icon: <CheckSquare size={18} />, perms: ['leave.approve.team', 'leave.approve.all'] },
        { to: '/employees', label: t('nav.employees'), icon: <Users size={18} />, perms: ['employees.read.all', 'employees.read.team'] },
        { to: '/attendance', label: t('nav.attendance'), icon: <CalendarCheck size={18} />, perms: ['attendance.read.all', 'attendance.read.team'] },
      ],
    },
    {
      title: t('nav.admin'),
      items: [
        { to: '/payroll', label: t('nav.payroll'), icon: <Wallet size={18} />, perms: ['payroll.manage'] },
        { to: '/organization', label: t('nav.organization'), icon: <Building2 size={18} />, perms: ['org.manage'] },
        { to: '/settings', label: t('nav.settings'), icon: <Settings size={18} />, perms: ['leave.configure', 'attendance.configure'] },
        { to: '/users', label: t('nav.users'), icon: <ShieldCheck size={18} />, perms: ['users.manage'] },
      ],
    },
  ];

  return (
    <div className="shell">
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <svg width="20" height="20" viewBox="0 0 64 64"><path d="M12 48V18l20 18 20-18v30" fill="none" stroke="#F2B544" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div>
            <div className="brand-name">{t('app.name')}</div>
            <div className="brand-sub">{t('app.tagline')}</div>
          </div>
        </div>
        {groups.map((g) => {
          const items = g.items.filter((i) => !i.perms || can(...i.perms));
          if (!items.length) return null;
          return (
            <div key={g.title}>
              <div className="nav-group">{g.title}</div>
              {items.map((i) => (
                <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                  {i.icon}
                  {i.label}
                </NavLink>
              ))}
            </div>
          );
        })}
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="row">
            <button className="btn ghost icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="menu"><Menu size={20} /></button>
            <span className="muted">{t(`role.${me?.role}`)}</span>
          </div>
          <div className="row">
            <button className="btn ghost sm" onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}>
              <Languages size={16} /> {i18n.language === 'ar' ? 'English' : 'العربية'}
            </button>
            <button className="btn ghost icon-btn" onClick={() => nav('/notifications')} aria-label={t('nav.notifications')}>
              <Bell size={18} />
              {!!unread.data?.unreadCount && <span className="dot">{unread.data.unreadCount}</span>}
            </button>
            <button className="btn ghost sm" onClick={() => nav('/profile')}>
              <UserIcon size={16} /> {me?.employee ? f.name(me.employee) : me?.email}
            </button>
            <button className="btn ghost icon-btn" onClick={async () => { await logout(); nav('/login'); }} aria-label={t('auth.logout')} title={t('auth.logout')}>
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
