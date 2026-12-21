import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Bell, Building2, CalendarCheck, CalendarDays, Clock, FileText, Gauge, Languages, LogOut, Menu,
  Settings, ShieldCheck, Users, Wallet, CheckSquare, User as UserIcon, X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { setLanguage } from '../i18n';
import { useFmt } from '../lib/format';
import { BrandMark } from './ui';

type Item = { to: string; label: string; icon: React.ReactNode; perms?: string[] };

export function Layout() {
  const { t, i18n } = useTranslation();
  const { me, can, logout } = useAuth();
  const f = useFmt();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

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

  const displayName = me?.employee ? f.name(me.employee) : (me?.email ?? '');
  const initials = displayName.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase() || 'م';

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">{t('common.skipToContent')}</a>
      <button
        type="button"
        className={`sidebar-back${open ? ' open' : ''}`}
        aria-label={t('common.close')}
        onClick={() => setOpen(false)}
      />
      <aside className={`sidebar${open ? ' open' : ''}`} aria-label={t('app.name')}>
        <div className="sidebar-head">
          <div className="brand" style={{ padding: 0 }}>
            <BrandMark />
            <div>
              <div className="brand-name">{t('app.name')}</div>
              <div className="brand-sub">{t('app.tagline')}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn ghost icon-btn sm sidebar-close"
            onClick={() => setOpen(false)}
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>
        <nav aria-label={t('app.name')}>
          {groups.map((g) => {
            const items = g.items.filter((i) => !i.perms || can(...i.perms));
            if (!items.length) return null;
            return (
              <div key={g.title}>
                <div className="nav-group">{g.title}</div>
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
                    {i.icon}
                    <span>{i.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <div className="avatar" aria-hidden="true">{initials}</div>
          <div className="sidebar-foot-meta">
            <div className="sidebar-foot-name">{displayName}</div>
            <div className="sidebar-foot-role">{t(`role.${me?.role}`)}</div>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="row" style={{ minWidth: 0 }}>
            <button
              type="button"
              className="btn ghost icon-btn menu-btn"
              onClick={() => setOpen(true)}
              aria-label={t('common.menu')}
              aria-expanded={open}
            >
              <Menu size={20} />
            </button>
            <span className="role-pill">{t(`role.${me?.role}`)}</span>
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
              aria-label={i18n.language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Languages size={16} />
              <span className="lang-label">{i18n.language === 'ar' ? 'English' : 'العربية'}</span>
            </button>
            <button
              type="button"
              className="btn ghost icon-btn"
              onClick={() => nav('/notifications')}
              aria-label={t('nav.notifications')}
              title={t('nav.notifications')}
            >
              <Bell size={18} />
              {!!unread.data?.unreadCount && (
                <span className="dot" aria-label={String(unread.data.unreadCount)}>
                  {unread.data.unreadCount > 99 ? '99+' : unread.data.unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              className="btn ghost sm topbar-user"
              onClick={() => nav('/profile')}
              aria-label={t('profile.title')}
              title={displayName}
            >
              <UserIcon size={16} />
              <span className="topbar-user-name">{displayName}</span>
            </button>
            <button
              type="button"
              className="btn ghost icon-btn"
              onClick={async () => { await logout(); nav('/login'); }}
              aria-label={t('auth.logout')}
              title={t('auth.logout')}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main id="main-content" className="content" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
