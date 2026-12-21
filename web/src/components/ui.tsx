import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react';
import { ApiError } from '../lib/api';
import type { Named } from '../lib/types';
import { useFmt } from '../lib/format';

export function BrandMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <div className={`brand-mark${size === 'lg' ? ' lg' : ''}`} aria-hidden="true">
      <span className="brand-mark-letter">م</span>
      <span className="brand-mark-dot" />
    </div>
  );
}

export function PageHead({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="row wrap">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; pad?: boolean }) {
  return (
    <section className="card">
      {title && (
        <div className="card-head">
          <h2>{title}</h2>
          {actions}
        </div>
      )}
      {pad ? <div className="card-pad">{children}</div> : children}
    </section>
  );
}

export function Stat({ label, value, foot, icon }: { label: string; value: ReactNode; foot?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card stat">
      <div className="stat-top">
        <div className="stat-label">{label}</div>
        {icon && <div className="stat-icon" aria-hidden="true">{icon}</div>}
      </div>
      <div className="stat-value num">{value}</div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="state" role="status">
      <div className="spinner" />
    </div>
  );
}

export function Empty({ text, icon }: { text?: string; icon?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="state">
      <div className="state-icon" aria-hidden="true">{icon ?? <Inbox size={24} />}</div>
      <div>{text ?? t('common.empty')}</div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="state" role="alert">
      <div className="state-icon err" aria-hidden="true"><AlertTriangle size={24} /></div>
      <div>{errorMessage(error, t)}</div>
      {onRetry && <button className="btn sm" onClick={onRetry}>{t('common.retry')}</button>}
    </div>
  );
}

/** Renders loading / error / empty / content for a react-query result. */
export function Async<T>({ q, empty, children }: {
  q: { isLoading: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  empty?: (d: T) => boolean;
  children: (d: T) => ReactNode;
}) {
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (q.data === undefined) return null;
  if (empty?.(q.data)) return <Empty />;
  return <>{children(q.data)}</>;
}

export function errorMessage(e: unknown, t: (k: string) => string) {
  if (e instanceof ApiError) {
    if (e.status === 0 || e.status >= 500) return t('errors.server');
    if (e.status === 403) return t('errors.forbidden');
    return e.message;
  }
  if (e instanceof TypeError) return t('errors.network');
  return t('errors.unknown');
}

export function FormError({ error }: { error: unknown }) {
  const { t } = useTranslation();
  if (!error) return null;
  const details = error instanceof ApiError && error.details ? Object.entries(error.details) : [];
  return (
    <div className="alert" role="alert">
      {errorMessage(error, t)}
      {details.length > 0 && (
        <ul style={{ margin: '6px 0 0', paddingInlineStart: 18 }}>
          {details.map(([k, v]) => <li key={k}>{k}: {v.join(', ')}</li>)}
        </ul>
      )}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useTranslation();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', h);
      prev?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost icon-btn sm" onClick={onClose} aria-label={t('common.close')}><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children, error, full }: { label: string; children: ReactNode; error?: string; full?: boolean }) {
  return (
    <label className={`field${full ? ' full' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <span className="err">{error}</span>}
    </label>
  );
}

const TONES: Record<string, string> = {
  ACTIVE: 'ok', PRESENT: 'ok', APPROVED: 'ok', PAID: 'ok',
  ONBOARDING: 'info', ON_LEAVE: 'info', HOLIDAY: 'info', DRAFT: 'warn',
  LATE: 'warn', PENDING: 'warn', INCOMPLETE: 'warn', OFFBOARDING: 'warn', NOT_IN: '',
  SUSPENDED: 'bad', TERMINATED: 'bad', ABSENT: 'bad', REJECTED: 'bad', CANCELLED: '',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <span className={`badge ${TONES[status] ?? ''}`}>{t(`status.${status}`)}</span>;
}

export function Person({ p, sub }: { p?: Named | null; sub?: ReactNode }) {
  const f = useFmt();
  const n = f.name(p);
  const initials = n.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('');
  return (
    <div className="person">
      <div className="avatar" aria-hidden="true">{initials}</div>
      <div className="person-meta">
        <div className="person-name truncate">{n}</div>
        {sub && <div className="muted small truncate">{sub}</div>}
      </div>
    </div>
  );
}

export function Pager({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (p: number) => void }) {
  const { t, i18n } = useTranslation();
  const rtl = i18n.language === 'ar';
  const PrevIcon = rtl ? ChevronRight : ChevronLeft;
  const NextIcon = rtl ? ChevronLeft : ChevronRight;
  if (totalPages <= 1) return <div className="pager"><span>{t('common.total', { count: total })}</span></div>;
  return (
    <div className="pager">
      <span>{t('common.total', { count: total })}</span>
      <div className="row">
        <button className="btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><PrevIcon size={15} />{t('common.prev')}</button>
        <span className="num" style={{ paddingInline: 6 }}>{page} / {totalPages}</span>
        <button className="btn sm" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>{t('common.next')}<NextIcon size={15} /></button>
      </div>
    </div>
  );
}
