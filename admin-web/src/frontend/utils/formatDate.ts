import type { Timestamp } from 'firebase/firestore';

type DateValue = Timestamp | Date | null;

function toDate(value?: DateValue): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof (value as any).toDate === 'function') return (value as any).toDate();
  if (typeof (value as any)._seconds === 'number') return new Date((value as any)._seconds * 1000);
  if (typeof (value as any).seconds === 'number') return new Date((value as any).seconds * 1000);
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return null;
}

/** Fecha local en el formato YYYY-MM-DD de <input type="date">. */
export function toDateInputValue(value?: DateValue): string {
  return toDate(value)?.toLocaleDateString('en-CA') ?? '';
}

/** Último instante, en hora local, del día elegido en un <input type="date">. */
export function endOfDayIso(dateInput: string): string {
  return new Date(`${dateInput}T23:59:59.999`).toISOString();
}

export function formatDate(value?: DateValue): string {
  const date = toDate(value);
  if (!date) return 'Sin fecha';

  return new Intl.DateTimeFormat('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
