import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFmt } from '../lib/format';
import type { LeaveType, Schedule } from '../lib/types';
import { Async, Card, Field, FormError, Modal, PageHead } from '../components/ui';

export function SettingsPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const { can } = useAuth();
  const [lt, setLt] = useState<Partial<LeaveType> | null>(null);
  const [sc, setSc] = useState<Partial<Schedule> | null>(null);
  const types = useQuery({ queryKey: ['leave', 'types'], queryFn: () => api.get<LeaveType[]>('/leave/types') });
  const schedules = useQuery({ queryKey: ['schedules'], queryFn: () => api.get<Schedule[]>('/attendance/schedules') });
  return (
    <>
      <PageHead title={t('nav.settings')} />
      <div className="stack">
        {can('leave.configure') && (
          <Card title={t('settings.leaveTypes')} pad={false} actions={<button className="btn sm" onClick={() => setLt({})}><Plus size={14} />{t('common.add')}</button>}>
            <Async q={types}>
              {(d) => (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('org.code')}</th><th>{t('org.name')}</th><th className="end">{t('settings.annualDays')}</th><th>{t('settings.paid')}</th><th>{t('emp.status')}</th><th /></tr></thead>
                    <tbody>
                      {d.map((x) => (
                        <tr key={x.id}>
                          <td className="num">{x.code}</td><td>{f.label(x)}</td><td className="end num">{x.annualDays}</td>
                          <td>{x.isPaid ? t('common.yes') : t('common.no')}</td>
                          <td>{x.isActive ? <span className="badge ok">{t('users.active')}</span> : <span className="badge">{t('users.inactive')}</span>}</td>
                          <td className="end"><button className="btn ghost icon-btn sm" aria-label={t('common.edit')} onClick={() => setLt(x)}><Pencil size={15} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Async>
          </Card>
        )}
        {can('attendance.configure') && (
          <Card title={t('settings.schedules')} pad={false} actions={<button className="btn sm" onClick={() => setSc({})}><Plus size={14} />{t('common.add')}</button>}>
            <Async q={schedules}>
              {(d) => (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('org.name')}</th><th>{t('settings.hours')}</th><th>{t('settings.workDays')}</th><th className="end">{t('settings.grace')}</th><th className="end">{t('nav.employees')}</th><th /></tr></thead>
                    <tbody>
                      {d.map((x) => (
                        <tr key={x.id}>
                          <td><span dir="ltr">{x.name}</span> {x.isDefault && <span className="badge brand">{t('settings.default')}</span>}</td>
                          <td className="num"><span dir="ltr">{x.startTime}–{x.endTime}</span></td>
                          <td>{x.workDays.map((w) => t(`days.${w}`)).join(f.ar ? '، ' : ', ')}</td>
                          <td className="end num">{x.graceMinutes}</td>
                          <td className="end num">{x._count?.employees ?? 0}</td>
                          <td className="end"><button className="btn ghost icon-btn sm" aria-label={t('common.edit')} onClick={() => setSc(x)}><Pencil size={15} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Async>
          </Card>
        )}
      </div>
      {lt && <LeaveTypeModal value={lt} onClose={() => setLt(null)} />}
      {sc && <ScheduleModal value={sc} onClose={() => setSc(null)} />}
    </>
  );
}

function LeaveTypeModal({ value, onClose }: { value: Partial<LeaveType>; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [s, setS] = useState({
    code: value.code ?? '', nameEn: value.nameEn ?? '', nameAr: value.nameAr ?? '', annualDays: value.annualDays ?? 0,
    isPaid: value.isPaid ?? true, requiresAttachment: value.requiresAttachment ?? false, isActive: value.isActive ?? true,
  });
  const m = useMutation({
    mutationFn: () => (value.id ? api.patch(`/leave/types/${value.id}`, s) : api.post('/leave/types', s)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leave'] }); onClose(); },
  });
  return (
    <Modal title={t('settings.leaveType')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <div className="form-grid">
          <Field label={t('org.code')}><input className="input" value={s.code} onChange={(e) => setS({ ...s, code: e.target.value })} dir="ltr" /></Field>
          <Field label={t('settings.annualDays')}><input className="input" type="number" min={0} value={s.annualDays} onChange={(e) => setS({ ...s, annualDays: Number(e.target.value) })} /></Field>
          <Field label={t('org.nameEn')}><input className="input" value={s.nameEn} onChange={(e) => setS({ ...s, nameEn: e.target.value })} dir="ltr" /></Field>
          <Field label={t('org.nameAr')}><input className="input" value={s.nameAr} onChange={(e) => setS({ ...s, nameAr: e.target.value })} dir="rtl" /></Field>
        </div>
        <label className="row"><input type="checkbox" checked={s.isPaid} onChange={(e) => setS({ ...s, isPaid: e.target.checked })} />{t('settings.paid')}</label>
        <label className="row"><input type="checkbox" checked={s.requiresAttachment} onChange={(e) => setS({ ...s, requiresAttachment: e.target.checked })} />{t('settings.requiresAttachment')}</label>
        <label className="row"><input type="checkbox" checked={s.isActive} onChange={(e) => setS({ ...s, isActive: e.target.checked })} />{t('users.active')}</label>
      </div>
    </Modal>
  );
}

function ScheduleModal({ value, onClose }: { value: Partial<Schedule>; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [s, setS] = useState({
    name: value.name ?? '', startTime: value.startTime ?? '08:00', endTime: value.endTime ?? '17:00',
    graceMinutes: value.graceMinutes ?? 15, workDays: value.workDays ?? [0, 1, 2, 3, 4], isDefault: value.isDefault ?? false,
  });
  const toggle = (d: number) => setS({ ...s, workDays: s.workDays.includes(d) ? s.workDays.filter((x) => x !== d) : [...s.workDays, d] });
  const m = useMutation({
    mutationFn: () => (value.id ? api.patch(`/attendance/schedules/${value.id}`, s) : api.post('/attendance/schedules', s)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['schedules'] }); onClose(); },
  });
  return (
    <Modal title={t('settings.schedule')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={t('org.name')}><input className="input" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></Field>
        <div className="form-grid">
          <Field label={t('settings.start')}><input className="input" type="time" value={s.startTime} onChange={(e) => setS({ ...s, startTime: e.target.value })} /></Field>
          <Field label={t('settings.end')}><input className="input" type="time" value={s.endTime} onChange={(e) => setS({ ...s, endTime: e.target.value })} /></Field>
          <Field label={t('settings.grace')}><input className="input" type="number" min={0} value={s.graceMinutes} onChange={(e) => setS({ ...s, graceMinutes: Number(e.target.value) })} /></Field>
        </div>
        <div className="field"><span>{t('settings.workDays')}</span>
          <div className="row wrap">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <button key={d} type="button" className={`btn sm${s.workDays.includes(d) ? ' primary' : ''}`} onClick={() => toggle(d)}>{t(`days.${d}`)}</button>
            ))}
          </div>
        </div>
        <label className="row"><input type="checkbox" checked={s.isDefault} onChange={(e) => setS({ ...s, isDefault: e.target.checked })} />{t('settings.makeDefault')}</label>
      </div>
    </Modal>
  );
}
