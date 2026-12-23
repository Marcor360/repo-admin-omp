import { describe, expect, it } from 'vitest';
import { formatDay, formatHour, formatRelative, pluralize } from '../formatMetrics';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 23, 12);

describe('formatRelative', () => {
  it.each([
    [null, 'Nunca'],
    [NOW, 'Ahora mismo'],
    [NOW - HOUR / 2, 'hace 30 minutos'],
    [NOW - 3 * HOUR, 'hace 3 horas'],
    [NOW - 24 * HOUR, 'ayer'],
    [NOW - 21 * 24 * HOUR, 'hace 3 semanas'],
  ])('%s se lee «%s»', (millis, expected) => {
    expect(formatRelative(millis, NOW)).toBe(expected);
  });
});

it('formatea horas y días sin correrlos de zona', () => {
  expect([0, 9, 12, 19].map(formatHour)).toEqual(['12 a. m.', '9 a. m.', '12 p. m.', '7 p. m.']);
  expect(formatDay('2026-12-01')).toBe('1 dic');
});

it('usa el singular solo con uno', () => {
  expect([0, 1, 2].map((count) => pluralize(count, 'sesión', 'sesiones'))).toEqual(['0 sesiones', '1 sesión', '2 sesiones']);
});
