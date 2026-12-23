import { Router } from 'express';
import { FieldPath, type Firestore, type Query, type QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { db } from '../firebaseAdmin';
import { requireOwner } from '../middleware/requireOwner';
import { globalUsersQuerySchema, type GlobalUsersQuery } from '../schemas/user.schemas';
import { toUserDto } from '../utils/userDto';
import { parseOrRespond } from '../utils/validate';

const PAGE_SIZE = 50;
const SEARCH_LIMIT = 300;
const LAST_CHARACTER = '\uf8ff';

const router = Router();

const equalityFilters = ({ congregationId, status, role }: GlobalUsersQuery): [string, unknown][] =>
  ([
    ['congregationId', congregationId],
    ['isActive', status && status === 'active'],
    ['role', role],
  ] as [string, unknown][]).filter(([, value]) => value !== undefined);

const capitalize = (text: string) =>
  text.toLocaleLowerCase('es').replace(/(^|\s)\p{L}/gu, (match) => match.toLocaleUpperCase('es'));

const normalize = (text: unknown) =>
  String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Una congregación cabe en una consulta (270 como máximo): se busca en cualquier parte del texto. */
async function searchCongregation(database: Firestore, search: string, congregationId: string) {
  const { docs } = await database.collection('users').where('congregationId', '==', congregationId).get();
  const term = normalize(search);
  return {
    docs: docs.filter((doc) => normalize(`${doc.get('displayName')} ${doc.get('email')}`).includes(term)),
    truncated: false,
  };
}

/** Entre todas, Firestore solo busca por el inicio del texto y distingue mayúsculas. */
async function searchEverywhere(database: Firestore, search: string) {
  const startsWith = (field: string, text: string) => database.collection('users')
    .where(field, '>=', text).where(field, '<=', text + LAST_CHARACTER).limit(SEARCH_LIMIT).get();
  const snapshots = await Promise.all([
    startsWith('email', search.toLowerCase()),
    ...[...new Set([search, capitalize(search)])].map((name) => startsWith('displayName', name)),
  ]);
  const matches = new Map<string, QueryDocumentSnapshot>(
    snapshots.flatMap(({ docs }) => docs).map((doc) => [doc.id, doc]),
  );
  return { docs: [...matches.values()], truncated: snapshots.some(({ size }) => size === SEARCH_LIMIT) };
}

// GET /api/users — usuarios de todas las congregaciones.
router.get('/', requireOwner, async (req, res) => {
  const query = parseOrRespond(globalUsersQuerySchema, req.query, res);
  if (!query) return;
  if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

  try {
    const filters = equalityFilters(query);
    if (query.search) {
      // Los demás filtros se aplican después para no exigir un índice por combinación.
      const { docs, truncated } = await (query.congregationId
        ? searchCongregation(db, query.search, query.congregationId)
        : searchEverywhere(db, query.search));
      const matches = docs.filter((doc) => filters.every(([field, value]) => doc.get(field) === value));
      return res.json({ users: matches.map(toUserDto), nextCursor: null, truncated });
    }

    let page = filters
      .reduce<Query>((current, [field, value]) => current.where(field, '==', value), db.collection('users'))
      .orderBy(FieldPath.documentId())
      .limit(PAGE_SIZE);
    if (query.cursor) page = page.startAfter(query.cursor);
    const { docs } = await page.get();
    res.json({ users: docs.map(toUserDto), nextCursor: docs.length === PAGE_SIZE ? docs[docs.length - 1].id : null, truncated: false });
  } catch (error) {
    console.error('Error consultando usuarios:', error);
    res.status(500).json({ error: 'No se pudieron cargar los usuarios.' });
  }
});

export default router;
