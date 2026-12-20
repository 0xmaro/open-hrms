import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { api, qs } from '../lib/api';
import { useFmt } from '../lib/format';
import type { Notification, Paged } from '../lib/types';
import { Async, Card, Empty, PageHead, Pager } from '../components/ui';

export function NotificationsPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: () => api.get<Paged<Notification> & { unreadCount: number }>(`/notifications${qs({ page })}`),
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const readAll = useMutation({ mutationFn: () => api.post('/notifications/read-all'), onSuccess: invalidate });
  const readOne = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: invalidate });
  return (
    <>
      <PageHead title={t('nav.notifications')} actions={!!q.data?.unreadCount && <button className="btn" onClick={() => readAll.mutate()}>{t('notif.markAll')}</button>} />
      <Card pad={false}>
        <Async q={q}>
          {(d) => d.items.length === 0 ? <Empty icon={<Bell size={32} />} text={t('notif.none')} /> : (
            <>
              {d.items.map((n) => (
                <div key={n.id} className={`notif${n.readAt ? '' : ' unread'}`} onClick={() => !n.readAt && readOne.mutate(n.id)} style={{ cursor: n.readAt ? 'default' : 'pointer' }}>
                  <Bell size={18} style={{ color: 'var(--brand-600)', flex: 'none', marginTop: 2 }} />
                  <div style={{ flex: 1 }}>
                    <div className="spread"><strong>{f.ar ? n.titleAr : n.titleEn}</strong><span className="muted small num">{f.date(n.createdAt)} {f.time(n.createdAt)}</span></div>
                    <div className="muted">{f.ar ? n.bodyAr : n.bodyEn}</div>
                  </div>
                </div>
              ))}
              <Pager page={d.page} totalPages={d.totalPages} total={d.total} onPage={setPage} />
            </>
          )}
        </Async>
      </Card>
    </>
  );
}
