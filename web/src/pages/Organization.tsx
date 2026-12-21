import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useFmt } from '../lib/format';
import type { Dept, EmployeeSummary, Paged, Position } from '../lib/types';
import { Async, Card, Field, FormError, Modal, PageHead } from '../components/ui';

export function OrganizationPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [dept, setDept] = useState<Partial<Dept> | null>(null);
  const [pos, setPos] = useState<Partial<Position> | null>(null);
  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get<Dept[]>('/departments') });
  const positions = useQuery({ queryKey: ['positions'], queryFn: () => api.get<Position[]>('/positions') });
  const del = useMutation({
    mutationFn: ({ kind, id }: { kind: 'departments' | 'positions'; id: string }) => api.del(`/${kind}/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['departments'] }); qc.invalidateQueries({ queryKey: ['positions'] }); },
  });
  return (
    <>
      <PageHead title={t('nav.organization')} />
      <div className="stack">
        <FormError error={del.error} />
        <div className="grid cols-2">
          <Card title={t('org.departments')} pad={false} actions={<button className="btn sm" onClick={() => setDept({})}><Plus size={14} />{t('common.add')}</button>}>
            <Async q={depts} empty={(d) => d.length === 0}>
              {(d) => (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('org.code')}</th><th>{t('org.name')}</th><th>{t('org.head')}</th><th className="end">{t('nav.employees')}</th><th /></tr></thead>
                    <tbody>
                      {d.map((x) => (
                        <tr key={x.id}>
                          <td className="num">{x.code}</td>
                          <td>{f.label(x)}</td>
                          <td>{x.manager ? f.name(x.manager) : '—'}</td>
                          <td className="end num">{x._count?.employees ?? 0}</td>
                          <td className="end">
                            <div className="row" style={{ justifyContent: 'flex-end' }}>
                              <button className="btn ghost icon-btn sm" aria-label={t('common.edit')} onClick={() => setDept(x)}><Pencil size={15} /></button>
                              <button className="btn ghost icon-btn sm" aria-label={t('common.delete')} onClick={() => confirm(t('common.confirmDelete')) && del.mutate({ kind: 'departments', id: x.id })}><Trash2 size={15} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Async>
          </Card>
          <Card title={t('org.positions')} pad={false} actions={<button className="btn sm" onClick={() => setPos({})}><Plus size={14} />{t('common.add')}</button>}>
            <Async q={positions} empty={(d) => d.length === 0}>
              {(d) => (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>{t('org.title')}</th><th>{t('emp.department')}</th><th /></tr></thead>
                    <tbody>
                      {d.map((x) => (
                        <tr key={x.id}>
                          <td>{f.label(x)}</td>
                          <td>{f.label(x.department)}</td>
                          <td className="end">
                            <div className="row" style={{ justifyContent: 'flex-end' }}>
                              <button className="btn ghost icon-btn sm" aria-label={t('common.edit')} onClick={() => setPos(x)}><Pencil size={15} /></button>
                              <button className="btn ghost icon-btn sm" aria-label={t('common.delete')} onClick={() => confirm(t('common.confirmDelete')) && del.mutate({ kind: 'positions', id: x.id })}><Trash2 size={15} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Async>
          </Card>
        </div>
      </div>
      {dept && <DeptModal dept={dept} depts={depts.data ?? []} onClose={() => setDept(null)} />}
      {pos && <PositionModal pos={pos} depts={depts.data ?? []} onClose={() => setPos(null)} />}
    </>
  );
}

function DeptModal({ dept, depts, onClose }: { dept: Partial<Dept>; depts: Dept[]; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [s, setS] = useState({ code: dept.code ?? '', nameEn: dept.nameEn ?? '', nameAr: dept.nameAr ?? '', parentId: dept.parentId ?? '', managerId: dept.managerId ?? '' });
  const emps = useQuery({ queryKey: ['employees', 'all-min'], queryFn: () => api.get<Paged<EmployeeSummary>>('/employees?pageSize=100&status=ACTIVE') });
  const m = useMutation({
    mutationFn: () => {
      const body = { ...s, parentId: s.parentId || null, managerId: s.managerId || null };
      return dept.id ? api.patch(`/departments/${dept.id}`, body) : api.post('/departments', body);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['departments'] }); onClose(); },
  });
  return (
    <Modal title={dept.id ? t('org.editDept') : t('org.addDept')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <div className="form-grid">
          <Field label={t('org.code')}><input className="input" value={s.code} onChange={(e) => setS({ ...s, code: e.target.value })} dir="ltr" /></Field>
          <Field label={t('org.parent')}>
            <select className="select" value={s.parentId} onChange={(e) => setS({ ...s, parentId: e.target.value })}>
              <option value="">—</option>{depts.filter((d) => d.id !== dept.id).map((d) => <option key={d.id} value={d.id}>{f.label(d)}</option>)}
            </select>
          </Field>
          <Field label={t('org.nameEn')}><input className="input" value={s.nameEn} onChange={(e) => setS({ ...s, nameEn: e.target.value })} dir="ltr" /></Field>
          <Field label={t('org.nameAr')}><input className="input" value={s.nameAr} onChange={(e) => setS({ ...s, nameAr: e.target.value })} dir="rtl" /></Field>
          <Field label={t('org.head')} full>
            <select className="select" value={s.managerId} onChange={(e) => setS({ ...s, managerId: e.target.value })}>
              <option value="">—</option>{emps.data?.items.map((e) => <option key={e.id} value={e.id}>{f.name(e)}</option>)}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function PositionModal({ pos, depts, onClose }: { pos: Partial<Position>; depts: Dept[]; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [s, setS] = useState({ titleEn: pos.titleEn ?? '', titleAr: pos.titleAr ?? '', departmentId: pos.departmentId ?? '' });
  const m = useMutation({
    mutationFn: () => {
      const body = { ...s, departmentId: s.departmentId || null };
      return pos.id ? api.patch(`/positions/${pos.id}`, body) : api.post('/positions', body);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['positions'] }); onClose(); },
  });
  return (
    <Modal title={pos.id ? t('org.editPosition') : t('org.addPosition')} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>{t('common.cancel')}</button>
      <button className="btn primary" disabled={m.isPending} onClick={() => m.mutate()}>{t('common.save')}</button>
    </>}>
      <div className="stack">
        <FormError error={m.error} />
        <Field label={t('org.titleEn')}><input className="input" value={s.titleEn} onChange={(e) => setS({ ...s, titleEn: e.target.value })} dir="ltr" /></Field>
        <Field label={t('org.titleAr')}><input className="input" value={s.titleAr} onChange={(e) => setS({ ...s, titleAr: e.target.value })} dir="rtl" /></Field>
        <Field label={t('emp.department')}>
          <select className="select" value={s.departmentId} onChange={(e) => setS({ ...s, departmentId: e.target.value })}>
            <option value="">—</option>{depts.map((d) => <option key={d.id} value={d.id}>{f.label(d)}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}
