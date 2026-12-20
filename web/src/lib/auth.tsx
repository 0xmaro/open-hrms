import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, session } from './api';
import type { Me } from './types';
import i18n, { setLanguage } from '../i18n';

interface AuthState {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (...perms: string[]) => boolean;
  reload: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setMe(await api.get<Me>('/auth/me'));
  }, []);

  useEffect(() => {
    session.onSignedOut(() => setMe(null));
    (async () => {
      if (session.hasRefresh() && (await api.resume())) {
        try {
          await reload();
        } catch {
          session.clear();
        }
      }
      setLoading(false);
    })();
  }, [reload]);

  const login = async (email: string, password: string) => {
    const r = await api.post<{ accessToken: string; refreshToken: string; user: Me }>('/auth/login', { email, password });
    session.set(r.accessToken, r.refreshToken);
    if (!localStorage.getItem('mawrid.lang')) setLanguage(r.user.preferredLocale);
    setMe(r.user);
  };

  const logout = async () => {
    await api.logout();
    setMe(null);
  };

  const can = (...perms: string[]) => !!me && perms.some((p) => me.permissions.includes(p));

  return <Ctx.Provider value={{ me, loading, login, logout, can, reload }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

export { i18n };
