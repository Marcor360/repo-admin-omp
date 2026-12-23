const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relativeFormat = new Intl.RelativeTimeFormat('es-MX', { numeric: 'auto' });
const moneyFormat = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** «hace 5 minutos», «ayer», «hace 3 semanas». */
export function formatRelative(millis: number | null, now = Date.now()): string {
  if (millis === null) return 'Nunca';
  const elapsed = now - millis;
  if (elapsed < MINUTE) return 'Ahora mismo';
  if (elapsed < HOUR) return relativeFormat.format(-Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return relativeFormat.format(-Math.floor(elapsed / HOUR), 'hour');
  if (elapsed < 14 * DAY) return relativeFormat.format(-Math.floor(elapsed / DAY), 'day');
  if (elapsed < 60 * DAY) return relativeFormat.format(-Math.floor(elapsed / (7 * DAY)), 'week');
  return relativeFormat.format(-Math.floor(elapsed / (30 * DAY)), 'month');
}

export function formatMoney(amount: number): string {
  return `${moneyFormat.format(amount)} MXN`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
