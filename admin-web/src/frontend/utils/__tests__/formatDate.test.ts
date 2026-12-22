import { describe, expect, it } from 'vitest';
import { endOfDayIso, toDateInputValue } from '../formatDate';

describe('fechas de vencimiento', () => {
  it('conserva el día elegido al guardar y volver a abrir', () => {
    const seconds = Math.floor(new Date(endOfDayIso('2027-01-31')).getTime() / 1000);

    // Forma en que Express serializa un Timestamp de firebase-admin.
    expect(toDateInputValue({ _seconds: seconds, _nanoseconds: 0 } as never)).toBe('2027-01-31');
  });

  it('vence al terminar el día elegido en hora local', () => {
    expect(new Date(endOfDayIso('2027-01-31'))).toEqual(new Date(2027, 0, 31, 23, 59, 59, 999));
  });

  it('devuelve vacío sin fecha', () => {
    expect(toDateInputValue(null)).toBe('');
  });
});
