import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { setLanguage } from '../i18n';
import { BrandMark, FormError } from '../components/ui';

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-art">
        <div className="brand" style={{ padding: 0 }}>
          <BrandMark size="lg" />
          <div>
            <div className="brand-name" style={{ fontSize: 20 }}>{t('app.name')}</div>
            <div className="brand-sub">{t('app.tagline')}</div>
          </div>
        </div>
        <div>
          <h1>{t('login.headline')}</h1>
          <p>{t('login.pitch')}</p>
        </div>
        <div className="small" style={{ color: '#9ec4be' }}>© {new Date().getFullYear()} {t('app.name')}</div>
      </div>
      <div className="login-form">
        <form className="login-card" onSubmit={submit}>
          <div className="login-mobile-brand brand" style={{ padding: 0, color: 'var(--ink)' }}>
            <BrandMark />
            <div>
              <div className="brand-name">{t('app.name')}</div>
              <div className="brand-sub" style={{ color: 'var(--ink-3)' }}>{t('app.tagline')}</div>
            </div>
          </div>
          <div className="spread">
            <h1>{t('login.title')}</h1>
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
              aria-label={i18n.language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Languages size={16} /> {i18n.language === 'ar' ? 'EN' : 'ع'}
            </button>
          </div>
          <p className="muted" style={{ margin: 0 }}>{t('login.subtitle')}</p>
          <FormError error={error} />
          <label className="field">
            <span>{t('login.email')}</span>
            <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" placeholder="name@company.com" />
          </label>
          <label className="field">
            <span>{t('login.password')}</span>
            <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" placeholder="••••••••" />
          </label>
          <button className="btn primary lg" disabled={busy}>{busy ? t('common.loading') : t('login.submit')}</button>
        </form>
      </div>
    </div>
  );
}
