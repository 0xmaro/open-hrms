import { env } from '../config/env.js';
import { clock } from './clock.js';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: env.COMPANY_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Wall-clock parts of an instant in the company time zone. */
export function companyParts(at: Date = clock.now()) {
  const p = Object.fromEntries(fmt.formatToParts(at).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return {
    date, // YYYY-MM-DD
    minutes: Number(p.hour) * 60 + Number(p.minute), // minutes since local midnight
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), // 0 = Sunday
    year: Number(p.year),
    month: Number(p.month),
  };
}

/** "YYYY-MM-DD" → Date at UTC midnight (Postgres DATE). */
export const dateOnly = (s: string) => new Date(`${s}T00:00:00Z`);
export const toISODate = (d: Date) => d.toISOString().slice(0, 10);

export const hhmmToMinutes = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** Inclusive list of UTC-midnight dates between two dates. */
export function eachDay(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let t = from.getTime(); t <= to.getTime(); t += 86_400_000) out.push(new Date(t));
  return out;
}

export const monthRange = (year: number, month: number) => ({
  from: new Date(Date.UTC(year, month - 1, 1)),
  to: new Date(Date.UTC(year, month, 0)),
});
