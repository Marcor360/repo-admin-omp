import { Router } from 'express';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { ActivityEntry } from '../../shared/contracts/metrics';
import { db } from '../firebaseAdmin';
import { requireOwner } from '../middleware/requireOwner';
import { globalActivityQuerySchema } from '../schemas/metrics.schemas';
import { parseOrRespond } from '../utils/validate';

const PAGE_SIZE = 50;

/** Las acciones sobre usuarios guardan el id de la congregación, no su nombre. */
async function readNames(database: Firestore, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const refs = ids.map((id) => database.collection('congregations').doc(id));
  const docs = await database.getAll(...refs, { fieldMask: ['name'] });
  return new Map(docs.filter((doc) => doc.get('name')).map((doc) => [doc.id, doc.get('name')]));
}

const router = Router();

// GET /api/activity?before=<epoch ms> — acciones hechas desde el panel, de la más reciente a la más antigua.
router.get('/', requireOwner, async (req, res) => {
  const query = parseOrRespond(globalActivityQuerySchema, req.query, res);
  if (!query) return;
  if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

  try {
    let page = db.collection('adminAuditLogs').orderBy('createdAt', 'desc').limit(PAGE_SIZE);
    if (query.before) page = page.startAfter(Timestamp.fromMillis(query.before));
    const { docs } = await page.get();
    const unnamed = docs.filter((doc) => doc.get('target') && !doc.get('metadata')?.name).map((doc) => String(doc.get('target')));
    const names = await readNames(db, [...new Set(unnamed)]);
    const entries = docs.map((doc): ActivityEntry => {
      const log = doc.data();
      return {
        id: doc.id,
        actor: log.actor ?? 'desconocido',
        action: log.action ?? 'evento',
        target: log.target ?? '',
        targetName: log.metadata?.name ?? names.get(log.target) ?? null,
        metadata: log.metadata ?? null,
        createdAt: (log.createdAt as Timestamp).toMillis(),
      };
    });
    res.json({ entries, nextBefore: docs.length === PAGE_SIZE ? entries[entries.length - 1].createdAt : null });
  } catch (error) {
    console.error('Error obteniendo la actividad:', error);
    res.status(500).json({ error: 'No se pudo cargar la actividad.' });
  }
});

export default router;
