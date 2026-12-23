import { randomInt } from 'node:crypto';

// Sin caracteres que se confundan al dictarla (I, O, l, i, o, 0, 1).
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#!';

export function generateTemporaryPassword(length = 12): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}
