import { t } from '../i18n';
import type { Tdoc, Tsdoc } from '../types/hydro';

export interface RuleMeta {
  label: string;
  tag: string;
  /** source translation key */
  text: string;
}

export const RULES: Record<string, RuleMeta> = {
  acm: { label: 'XCPC', tag: 'blue', text: 'XCPC' },
  oi: { label: 'OI', tag: 'orange', text: 'OI' },
  ioi: { label: 'IOI', tag: 'yellow', text: 'IOI' },
  strictioi: { label: 'IOI (Strict)', tag: 'yellow', text: 'IOI(Strict)' },
  ledo: { label: 'Ledo', tag: 'teal', text: 'Ledo' },
  homework: { label: 'Assignment', tag: 'green', text: 'Assignment' },
};

export function ruleMeta(rule?: string): RuleMeta {
  return RULES[rule || ''] || { label: rule || 'Unknown', tag: 'gray', text: rule || 'Unknown' };
}

export function ruleText(rule?: string): string {
  return t(ruleMeta(rule).text);
}

export type ContestPhase = 'ready' | 'live' | 'done';

export interface ContestRange {
  begin: Date;
  end: Date;
}

export function getContestRange(tdoc: Tdoc, tsdoc?: Tsdoc | null): ContestRange {
  const begin = new Date(tsdoc?.startAt || tdoc.beginAt);
  const end = new Date(tsdoc?.endAt || tdoc.endAt);
  return { begin, end };
}

export function getContestPhase(tdoc: Tdoc, tsdoc?: Tsdoc | null, now = Date.now()): ContestPhase {
  const { begin, end } = getContestRange(tdoc, tsdoc);
  if (now < begin.getTime()) return 'ready';
  if (now < end.getTime()) return 'live';
  return 'done';
}

export function getCountdown(tdoc: Tdoc, tsdoc?: Tsdoc | null, now = Date.now()) {
  const { begin, end } = getContestRange(tdoc, tsdoc);
  const phase = getContestPhase(tdoc, tsdoc, now);
  const target = phase === 'ready' ? begin : phase === 'live' ? end : null;
  return {
    phase,
    begin,
    end,
    target,
    remaining: target ? Math.max(0, target.getTime() - now) : 0,
    progress: target && phase === 'live'
      ? Math.min(1, Math.max(0, (now - begin.getTime()) / (end.getTime() - begin.getTime())))
      : 0,
  };
}

const pad = (value: number) => String(value).padStart(2, '0');

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatTimeRange(tdoc: Tdoc, tsdoc?: Tsdoc | null): string {
  const { begin, end } = getContestRange(tdoc, tsdoc);
  const sameDay = begin.toDateString() === end.toDateString();
  if (sameDay) return `${formatDate(begin)} ${pad(begin.getHours())}:${pad(begin.getMinutes())} ~ ${pad(end.getHours())}:${pad(end.getMinutes())}`;
  return `${formatDateTime(begin)} ~ ${formatDateTime(end)}`;
}

export function contestDuration(tdoc: Tdoc): number {
  if (tdoc.duration) return tdoc.duration;
  const begin = new Date(tdoc.beginAt).getTime();
  const end = new Date(tdoc.endAt).getTime();
  return Math.round(((end - begin) / 3600000) * 10) / 10;
}

export function formatDuration(tdoc: Tdoc): string {
  const hours = contestDuration(tdoc);
  if (!Number.isFinite(hours)) return '-';
  const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return `${value} ${t('hour(s)')}`;
}

const MONTH_MS = 30 * 24 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;
const MINUTE_MS = 60 * 1000;

export interface CountdownPart {
  value: number;
  unit: string;
}

export function splitCountdown(ms: number): CountdownPart[] {
  let rest = Math.max(0, ms);
  const months = Math.floor(rest / MONTH_MS);
  rest -= months * MONTH_MS;
  const days = Math.floor(rest / DAY_MS);
  rest -= days * DAY_MS;
  const hours = Math.floor(rest / HOUR_MS);
  rest -= hours * HOUR_MS;
  const minutes = Math.floor(rest / MINUTE_MS);
  rest -= minutes * MINUTE_MS;
  const seconds = Math.floor(rest / 1000);

  const parts: CountdownPart[] = [];
  if (months) parts.push({ value: months, unit: '个月' });
  if (months || days) parts.push({ value: days, unit: '天' });
  parts.push({ value: hours, unit: '小时' });
  parts.push({ value: minutes, unit: '分钟' });
  parts.push({ value: seconds, unit: '秒' });
  return parts;
}

// ---------------------------------------------------------------------------
// Judge status helpers (mirrors packages/common/status.ts)
// ---------------------------------------------------------------------------

export const STATUS = {
  WAITING: 0,
  ACCEPTED: 1,
  WRONG_ANSWER: 2,
  TIME_LIMIT_EXCEEDED: 3,
  MEMORY_LIMIT_EXCEEDED: 4,
  OUTPUT_LIMIT_EXCEEDED: 5,
  RUNTIME_ERROR: 6,
  COMPILE_ERROR: 7,
  SYSTEM_ERROR: 8,
  CANCELED: 9,
  ETC: 10,
  HACKED: 11,
  JUDGING: 20,
  COMPILING: 21,
  FETCHED: 22,
  IGNORED: 30,
  FORMAT_ERROR: 31,
  HACK_SUCCESSFUL: 32,
  HACK_UNSUCCESSFUL: 33,
} as const;

export const STATUS_TEXTS: Record<number, string> = {
  [STATUS.WAITING]: 'Waiting',
  [STATUS.ACCEPTED]: 'Accepted',
  [STATUS.WRONG_ANSWER]: 'Wrong Answer',
  [STATUS.TIME_LIMIT_EXCEEDED]: 'Time Exceeded',
  [STATUS.MEMORY_LIMIT_EXCEEDED]: 'Memory Exceeded',
  [STATUS.OUTPUT_LIMIT_EXCEEDED]: 'Output Exceeded',
  [STATUS.RUNTIME_ERROR]: 'Runtime Error',
  [STATUS.COMPILE_ERROR]: 'Compile Error',
  [STATUS.SYSTEM_ERROR]: 'System Error',
  [STATUS.CANCELED]: 'Cancelled',
  [STATUS.ETC]: 'Unknown Error',
  [STATUS.HACKED]: 'Hacked',
  [STATUS.JUDGING]: 'Running',
  [STATUS.COMPILING]: 'Compiling',
  [STATUS.FETCHED]: 'Fetched',
  [STATUS.IGNORED]: 'Ignored',
  [STATUS.FORMAT_ERROR]: 'Format Error',
  [STATUS.HACK_SUCCESSFUL]: 'Hack Successful',
  [STATUS.HACK_UNSUCCESSFUL]: 'Hack Unsuccessful',
};

export const STATUS_SHORT: Record<number, string> = {
  [STATUS.WAITING]: 'Pending',
  [STATUS.ACCEPTED]: 'AC',
  [STATUS.WRONG_ANSWER]: 'WA',
  [STATUS.TIME_LIMIT_EXCEEDED]: 'TLE',
  [STATUS.MEMORY_LIMIT_EXCEEDED]: 'MLE',
  [STATUS.OUTPUT_LIMIT_EXCEEDED]: 'OLE',
  [STATUS.RUNTIME_ERROR]: 'RE',
  [STATUS.COMPILE_ERROR]: 'CE',
  [STATUS.SYSTEM_ERROR]: 'SE',
  [STATUS.CANCELED]: 'IGN',
  [STATUS.ETC]: 'ERR',
  [STATUS.HACKED]: 'HK',
  [STATUS.JUDGING]: 'Running',
  [STATUS.COMPILING]: 'Compiling',
  [STATUS.FETCHED]: 'Fetched',
  [STATUS.IGNORED]: 'IGN',
  [STATUS.FORMAT_ERROR]: 'FE',
  [STATUS.HACK_SUCCESSFUL]: 'HACK+',
  [STATUS.HACK_UNSUCCESSFUL]: 'HACK-',
};

export function statusClass(status?: number): string {
  if (status === STATUS.ACCEPTED || status === STATUS.HACK_SUCCESSFUL) return 'pass';
  if (status === STATUS.WAITING || status === STATUS.JUDGING || status === STATUS.COMPILING || status === STATUS.FETCHED) return 'progress';
  if (status === STATUS.CANCELED || status === STATUS.IGNORED || status === STATUS.FORMAT_ERROR) return 'ignored';
  return 'fail';
}

export function getScoreColor(score: number | string | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(+score)) return '#98a2b3';
  return [
    '#ff4f4f',
    '#ff694f',
    '#f8603a',
    '#fc8354',
    '#fa9231',
    '#f7bb3b',
    '#ecdb44',
    '#e2ec52',
    '#b0d628',
    '#93b127',
    '#25ad40',
  ][Math.min(10, Math.floor((Number(score) || 0) / 10))];
}

export function alphabet(index: number): string {
  let result = '';
  let n = index;
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

/** MongoDB ObjectId contains its creation timestamp in the first 8 hex chars. */
export function objectIdDate(id?: string | null): Date | null {
  if (!id || id.length < 8) return null;
  const seconds = Number.parseInt(id.slice(0, 8), 16);
  if (!Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000);
}

export function safeNumber(value: any, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, '');
}
