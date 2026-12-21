import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import { setLanguage } from '../i18n';
import { Card, Field, FormError, PageHead } from '../components/ui';

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const f = useFmt();
  const { me } = useAuth();
  const [currentPassword, setCur] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirmPw, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const m = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: () => { setDone(true); setCur(''); setNew(''); setConfirm(''); },
  });
  const lang = useMutation({
    mutationFn: (l: 'ar' | 'en') => api.patch('/auth/me', { preferredLocale: l }),
    onSuccess: (_d, l) => setLanguage(l),
  });
  return (
    <>
      <PageHead title={t('profile.title')} />
      <div className="grid cols-2">
        <Card title={t('profile.account')}>
          <div className="emp-hero" style={{ marginBottom: 18 }}>
            <div className="avatar lg" aria-hidden="true">
              {(me?.employee ? f.name(me.employee) : (me?.email ?? 'م')).split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>{me?.employee ? f.name(me.employee) : me?.email}</div>
              <div className="muted small">{t(`role.${me?.role}`)}</div>
            </div>
          </div>
          <dl className="dl">
            <dt>{t('login.email')}</dt><dd dir="ltr" style={{ textAlign: 'start' }}>{me?.email}</dd>
            <dt>{t('users.role')}</dt><dd>{t(`role.${me?.role}`)}</dd>
            {me?.employee && <><dt>{t('emp.name')}</dt><dd><Link to={`/employees/${me.employee.id}`}>{f.name(me.employee)}</Link></dd></>}
            <dt>{t('profile.language')}</dt>
            <dd>
              <div className="seg">
                <button className={i18n.language === 'ar' ? 'on' : ''} onClick={() => lang.mutate('ar')}>العربية</button>
                <button className={i18n.language === 'en' ? 'on' : ''} onClick={() => lang.mutate('en')}>English</button>
              </div>
            </dd>
          </dl>
        </Card>
        <Card title={t('profile.changePassword')}>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); setDone(false); m.mutate(); }}>
            <FormError error={m.error} />
            {done && <div className="alert ok">{t('profile.passwordChanged')}</div>}
            <Field label={t('profile.current')}><input className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCur(e.target.value)} dir="ltr" /></Field>
            <Field label={t('profile.new')}><input className="input" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNew(e.target.value)} dir="ltr" /></Field>
            <Field label={t('profile.confirm')} error={confirmPw && confirmPw !== newPassword ? t('profile.mismatch') : undefined}>
              <input className="input" type="password" autoComplete="new-password" value={confirmPw} onChange={(e) => setConfirm(e.target.value)} dir="ltr" />
            </Field>
            <p className="muted small" style={{ margin: 0 }}>{t('profile.passwordRule')}</p>
            <div><button className="btn primary" disabled={!currentPassword || !newPassword || newPassword !== confirmPw || m.isPending}>{t('common.save')}</button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
