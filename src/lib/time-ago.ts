import { formatDay } from './datetime';

/** "just now", "5m ago", "3h ago", "2d ago", then a plain date. */
export function timeAgo(date: Date | string, now: Date = new Date()): string {
  const secs = Math.max(0, Math.round((now.getTime() - new Date(date).getTime()) / 1000));
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDay(date);
}
