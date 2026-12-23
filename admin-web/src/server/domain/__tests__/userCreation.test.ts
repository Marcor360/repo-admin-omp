import { describe, expect, it } from 'vitest';
import { newUserSchema } from '../../schemas/user.schemas';
import { emailCandidates } from '../userCreation';

const firstCandidates = (user: Parameters<typeof emailCandidates>[0], count: number) => {
  const candidates = emailCandidates(user, 'norte.com');
  return Array.from({ length: count }, () => candidates.next().value);
};

describe('emailCandidates', () => {
  it('quita acentos y espacios, luego prueba con segundo nombre y números', () => {
    expect(firstCandidates({ firstName: 'José', middleName: 'Ángel', lastName: 'de la Peña' }, 4)).toEqual([
      'josedelapena@norte.com', 'joseangeldelapena@norte.com', 'josedelapena2@norte.com', 'josedelapena3@norte.com',
    ]);
  });

  it('usa un nombre genérico si no quedan letras', () => {
    expect(firstCandidates({ firstName: '李', lastName: '王' }, 1)).toEqual(['usuario@norte.com']);
  });
});

describe('newUserSchema', () => {
  it('omite los opcionales vacíos y descarta campos que no conoce', () => {
    expect(newUserSchema.parse({ firstName: ' Ana ', lastName: 'Ruiz', phone: '', role: 'user', isSystemUser: true }))
      .toEqual({ firstName: 'Ana', lastName: 'Ruiz', role: 'user' });
  });
});
