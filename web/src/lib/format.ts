import { useTranslation } from 'react-i18next';
import type { Named } from './types';

export function useFmt() {
  const { i18n } = useTranslation();
  const ar = i18n.language === 'ar';
  const locale = ar ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB';
  return {
    ar,
    name: (p?: Named | null) =>
      !p ? '—' : ar && p.firstNameAr ? `${p.firstNameAr} ${p.lastNameAr ?? ''}`.trim() : `${p.firstNameEn} ${p.lastNameEn}`,
    /** Picks nameAr/nameEn or titleAr/titleEn. */
    label: (o?: { nameEn?: string; nameAr?: string; titleEn?: string; titleAr?: string } | null) =>
      !o ? '—' : ar ? (o.nameAr ?? o.titleAr ?? '—') : (o.nameEn ?? o.titleEn ?? '—'),
    date: (s?: string | null) =>
      s ? new Date(s.length === 10 ? `${s}T00:00:00Z` : s).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: s.length <= 10 || s.endsWith('T00:00:00.000Z') ? 'UTC' : undefined }) : '—',
    time: (s?: string | null) => (s ? new Date(s).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '—'),
    money: (v?: string | number | null, currency = 'SAR') =>
      v === null || v === undefined ? '—' : new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(v)),
    num: (v: number) => new Intl.NumberFormat(locale).format(v),
    hours: (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`,
    month: (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }),
  };
}

export const todayISO = () => new Date().toLocaleDateString('en-CA');
export const monthStartISO = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('en-CA');
};
export const isoDay = (s: string) => s.slice(0, 10);
