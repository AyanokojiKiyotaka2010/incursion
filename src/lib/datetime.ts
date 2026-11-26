/**
 * The app is built for one campus, so wall-clock times are always India Standard Time (UTC+05:30),
 * regardless of where the server or browser runs. Forms submit IST wall-clock strings, the DB stores
 * UTC instants, and everything shown on the server is formatted in IST.
 */

export const APP_TZ = 'Asia/Kolkata';
export const APP_UTC_OFFSET_MIN = 330;
const MIN = 60_000;

/** 'YYYY-MM-DDTHH:mm' (datetime-local value, read as IST) -> Date */
export function parseLocalInput(value: string): Date {
  const v = value.length === 16 ? `${value}:00` : value;
  return new Date(`${v}+05:30`);
}

/** Date -> 'YYYY-MM-DDTHH:mm' in IST, for datetime-local inputs */
export function toLocalInput(value: Date | string): string {
  const shifted = new Date(new Date(value).getTime() + APP_UTC_OFFSET_MIN * MIN);
  return shifted.toISOString().slice(0, 16);
}

/** The instant of 00:00 IST on the same IST calendar day as `value`. */
export function startOfLocalDay(value: Date | string): Date {
  const s = new Date(new Date(value).getTime() + APP_UTC_OFFSET_MIN * MIN);
  const midnight = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
  return new Date(midnight - APP_UTC_OFFSET_MIN * MIN);
}

const dayFmt = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: APP_TZ,
});
const timeFmt = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: APP_TZ,
});

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: APP_TZ });

export const formatDay = (d: Date | string) => dayFmt.format(new Date(d));
/** e.g. "14 Oct 2026" */
export const formatDate = (d: Date | string) => dateFmt.format(new Date(d));
export const formatTime = (d: Date | string) => timeFmt.format(new Date(d));

export function formatRange(start: Date | string, end: Date | string): string {
  const s = new Date(start);
  const e = new Date(end);
  const sameDay = toLocalInput(s).slice(0, 10) === toLocalInput(e).slice(0, 10);
  return sameDay
    ? `${formatDay(s)}, ${formatTime(s)} – ${formatTime(e)}`
    : `${formatDay(s)} ${formatTime(s)} – ${formatDay(e)} ${formatTime(e)}`;
}
