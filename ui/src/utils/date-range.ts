import type { DateRange } from '@/types';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses `YYYY-MM-DD` as a local date, rejecting impossible days. */
function parseLocalDate(value: string): Date | undefined {
  const match = DATE.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return undefined;
  }
  return date;
}

function isDate(value: string): boolean {
  return parseLocalDate(value) !== undefined;
}

/** Parses the `start~end` form used in the URL; anything malformed means no range. */
export function parseDateRange(value: string): DateRange | undefined {
  const [start = '', end = '', ...rest] = value.split('~');
  if (rest.length || !isDate(start) || !isDate(end) || start > end) return undefined;
  return { start, end };
}

export function stringifyDateRange(range?: DateRange): string {
  return range ? `${range.start}~${range.end}` : '';
}

export function formatDateRange(range: DateRange): string {
  return range.start === range.end ? range.start : `${range.start} ~ ${range.end}`;
}

/** Converts local dates to instants: from the start day's midnight to the day after the end. */
export function dateRangeBounds(range: DateRange): {
  createdAfter: string;
  createdBefore: string;
} {
  const start = parseLocalDate(range.start)!;
  const end = parseLocalDate(range.end)!;
  end.setDate(end.getDate() + 1);
  return {
    createdAfter: start.toISOString(),
    createdBefore: end.toISOString(),
  };
}
