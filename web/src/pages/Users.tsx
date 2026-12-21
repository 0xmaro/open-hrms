import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { Paged, Role, User } from '../lib/types';
import { Async, Card, Field, FormError, Modal, PageHead, Pager } from '../components/ui';

const ROLES: Role[] = ['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE'];

export function UsersPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const { me } = useAuth();
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<User | null>(null);
  const list = useQuery({
    queryKey: ['users', role, q, page],
    queryFn: () => api.get<Paged<User>>(`/users${qs({ role, q, page })}`),
    placeholderData: (p) => p,
  });
  return (
    <>
      <PageHead title={t('nav.users')} subtitle={t('users.subtitle')} />
      <Card pad={false}>
        <div className="toolbar">
          <input className="input" type="search" aria-label={t('users.searchEmail')} placeholder={t('users.searchEmail')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} dir="ltr" />
          <select className="select" aria-label={t('users.role')} value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
            <option value="">{t('users.allRoles')}</option>
            {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
          </select>
        </div>
        <Async q={list} empty={(d) => d.items.length === 0}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t('login.email')}</th><th>{t('emp.name')}</th><th>{t('users.role')}</th><th>{t('emp.status')}</th><th>{t('users.lastLogin')}</th><th /></tr></thead>
                  <tbody>
                    {d.items.map((u) => (
                      <tr key={u.id}>
                        <td dir="ltr" style={{ textAlign: 'start' }}>{u.email}</td>
                        <td>{u.employee ? f.name(u.employee) : '—'}</td>
                        <td><span className="badge brand">{t(`role.${u.role}`)}</span></td>
                        <td>{u.isActive ? <span className="badge ok">{t('users.active')}</span> : <span className="badge bad">{t('users.inactive')}</span>}</td>
                        <td className="num small">{u.lastLoginAt ? `${f.date(u.lastLoginAt)} ${f.time(u.lastLoginAt)}` : '—'}</td>
                        <td className="end">{u.id !== me?.id && <button className="btn sm" onClick={() => setEditing(u)}>{t('common.edit')}</button>}</td>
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
      {editing && <UserModal user={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function UserModal({ user, onClose }: { user: User; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [role, setRole] = useState<Role>(user.role);
  const [isActive, setActive] = useState(user.isActive);
  const [password, setPassword] = useState('');
  const m = useMutation({
    mutationFn: () => api.patch(`/users/${user.id}`, { role, isActive, ...(password ? { password } : {}) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); onClose(); },
  });
  return (
    <Modal title={user.email} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={t('users.role')}>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {ROLES.map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
          </select>
        </Field>
        <label className="row"><input type="checkbox" checked={isActive} onChange={(e) => setActive(e.target.checked)} />{t('users.active')}</label>
        <Field label={t('users.resetPassword')}><input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" /></Field>
        <p className="muted small" style={{ margin: 0 }}>{t('users.sessionNote')}</p>
      </div>
    </Modal>
  );
}
