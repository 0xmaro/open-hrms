import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, X } from 'lucide-react';
import { api, qs } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { LeaveBalance, LeaveRequest, LeaveType, Paged } from '../lib/types';
import { Async, Card, Field, FormError, Modal, PageHead, Pager, Person, StatusBadge } from '../components/ui';
import { BalanceGrid } from './Dashboard';

function useInvalidateLeave() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['leave'] });
    qc.invalidateQueries({ queryKey: ['dash'] });
    qc.invalidateQueries({ queryKey: ['balances'] });
  };
}

export function MyLeavePage() {
  const { t } = useTranslation();
  const f = useFmt();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const invalidate = useInvalidateLeave();
  const balances = useQuery({ queryKey: ['leave', 'balances', 'me'], queryFn: () => api.get<LeaveBalance[]>('/leave/balances/me') });
  const list = useQuery({
    queryKey: ['leave', 'mine', page],
    queryFn: () => api.get<Paged<LeaveRequest>>(`/leave/requests${qs({ scope: 'mine', page })}`),
  });
  const cancel = useMutation({ mutationFn: (id: string) => api.post(`/leave/requests/${id}/cancel`), onSuccess: invalidate });

  return (
    <>
      <PageHead title={t('nav.myLeave')} actions={<button className="btn primary" onClick={() => setOpen(true)}><Plus size={16} />{t('leave.new')}</button>} />
      <div className="stack">
        <Card title={t('leave.balances')}><Async q={balances}>{(d) => <BalanceGrid balances={d} />}</Async></Card>
        <Card title={t('leave.myRequests')} pad={false}>
          <FormError error={cancel.error} />
          <Async q={list} empty={(d) => d.items.length === 0}>
            {(d) => (
              <>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('leave.type')}</th><th>{t('common.period')}</th><th className="end">{t('common.days')}</th><th>{t('emp.status')}</th><th>{t('leave.decision')}</th><th /></tr></thead>
                    <tbody>
                      {d.items.map((r) => (
                        <tr key={r.id}>
                          <td>{f.label(r.leaveType)}</td>
                          <td className="num">{f.date(r.startDate)} → {f.date(r.endDate)}</td>
                          <td className="end num">{Number(r.days)}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td className="small">{r.approver ? <>{f.name(r.approver)}{r.decisionNote && <div className="muted">“{r.decisionNote}”</div>}</> : '—'}</td>
                          <td className="end">
                            {(r.status === 'PENDING' || (r.status === 'APPROVED' && new Date(r.startDate) > new Date())) && (
                              <button className="btn sm danger" disabled={cancel.isPending} onClick={() => confirm(t('leave.confirmCancel')) && cancel.mutate(r.id)}>{t('common.cancel')}</button>
                            )}
                          </td>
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
      </div>
      {open && <NewLeaveModal balances={balances.data ?? []} onClose={() => setOpen(false)} />}
    </>
  );
}

function NewLeaveModal({ balances, onClose }: { balances: LeaveBalance[]; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const invalidate = useInvalidateLeave();
  const types = useQuery({ queryKey: ['leave', 'types'], queryFn: () => api.get<LeaveType[]>('/leave/types') });
  const [leaveTypeId, setType] = useState('');
  const [startDate, setStart] = useState('');
  const [endDate, setEnd] = useState('');
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api.post('/leave/requests', { leaveTypeId, startDate, endDate, reason: reason || undefined }),
    onSuccess: () => { invalidate(); onClose(); },
  });
  const bal = balances.find((b) => b.leaveType.id === leaveTypeId);
  return (
    <Modal title={t('leave.new')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={!leaveTypeId || !startDate || !endDate || m.isPending} onClick={() => m.mutate()}>{t('leave.submit')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={t('leave.type')}>
          <select className="select" value={leaveTypeId} onChange={(e) => setType(e.target.value)}>
            <option value="">—</option>
            {types.data?.filter((x) => x.isActive).map((x) => <option key={x.id} value={x.id}>{f.label(x)}</option>)}
          </select>
        </Field>
        {bal && <div className="muted small">{t('leave.available', { count: bal.remaining })}</div>}
        <div className="form-grid">
          <Field label={t('common.from')}><input className="input" type="date" value={startDate} onChange={(e) => { setStart(e.target.value); if (!endDate || endDate < e.target.value) setEnd(e.target.value); }} /></Field>
          <Field label={t('common.to')}><input className="input" type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label={t('leave.reason')}><textarea className="textarea" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="muted small" style={{ margin: 0 }}>{t('leave.workingDaysNote')}</p>
      </div>
    </Modal>
  );
}

/** Approve / reject buttons; reject asks for a reason. */
export function DecisionButtons({ id }: { id: string }) {
  const { t } = useTranslation();
  const invalidate = useInvalidateLeave();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const m = useMutation({
    mutationFn: ({ approve, note }: { approve: boolean; note?: string }) => api.post(`/leave/requests/${id}/${approve ? 'approve' : 'reject'}`, { note }),
    onSuccess: () => { invalidate(); setRejecting(false); },
  });
  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn sm danger" disabled={m.isPending} onClick={() => setRejecting(true)}><X size={14} />{t('leave.reject')}</button>
        <button className="btn sm primary" disabled={m.isPending} onClick={() => m.mutate({ approve: true })}><Check size={14} />{t('leave.approve')}</button>
      </div>
      {m.error && !rejecting ? <FormError error={m.error} /> : null}
      {rejecting && (
        <Modal title={t('leave.rejectTitle')} onClose={() => setRejecting(false)} footer={<>
          <button className="btn" onClick={() => setRejecting(false)}>{t('common.cancel')}</button>
          <button className="btn danger" disabled={m.isPending} onClick={() => m.mutate({ approve: false, note: note || undefined })}>{t('leave.reject')}</button>
        </>}>
          <div className="stack">
            <FormError error={m.error} />
            <Field label={t('leave.rejectReason')}><textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ApprovalsPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const { can } = useAuth();
  const [status, setStatus] = useState<'PENDING' | ''>('PENDING');
  const [page, setPage] = useState(1);
  const scope = can('leave.approve.all') ? 'all' : 'approvals';
  const list = useQuery({
    queryKey: ['leave', 'approvals', scope, status, page],
    queryFn: () => api.get<Paged<LeaveRequest>>(`/leave/requests${qs({ scope: status === 'PENDING' ? 'approvals' : scope, status, page })}`),
  });
  return (
    <>
      <PageHead title={t('nav.approvals')} subtitle={t('leave.approvalsSubtitle')} actions={
        <div className="seg">
          <button className={status === 'PENDING' ? 'on' : ''} onClick={() => { setStatus('PENDING'); setPage(1); }}>{t('status.PENDING')}</button>
          <button className={status === '' ? 'on' : ''} onClick={() => { setStatus(''); setPage(1); }}>{t('common.all')}</button>
        </div>
      } />
      <Card pad={false}>
        <Async q={list} empty={(d) => d.items.length === 0}>
          {(d) => (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>{t('emp.name')}</th><th>{t('leave.type')}</th><th>{t('common.period')}</th><th className="end">{t('common.days')}</th><th>{t('leave.reason')}</th><th>{t('emp.status')}</th><th /></tr></thead>
                  <tbody>
                    {d.items.map((r) => (
                      <tr key={r.id}>
                        <td><Person p={r.employee} sub={f.label(r.employee.department)} /></td>
                        <td>{f.label(r.leaveType)}</td>
                        <td className="num">{f.date(r.startDate)} → {f.date(r.endDate)}</td>
                        <td className="end num">{Number(r.days)}</td>
                        <td className="small" style={{ maxWidth: 220 }}>{r.reason ?? '—'}</td>
                        <td><StatusBadge status={r.status} /></td>
                        <td className="end">{r.status === 'PENDING' ? <DecisionButtons id={r.id} /> : r.approver ? <span className="muted small">{f.name(r.approver)}</span> : null}</td>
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
    </>
  );
}
