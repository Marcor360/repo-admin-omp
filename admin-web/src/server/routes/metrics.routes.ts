import { Router } from 'express';
import { FieldPath, Timestamp, type Firestore } from 'firebase-admin/firestore';
import type { BillingMetrics, PaymentEvent } from '../../shared/contracts/metrics';
import { monthlyTotal, toBillingRow } from '../domain/billingSummary';
import { buildUsageMetrics, usageDates, type UsageDay } from '../domain/usage';
import { adminAuth, db } from '../firebaseAdmin';
import { requireOwner } from '../middleware/requireOwner';
import { usageQuerySchema } from '../schemas/metrics.schemas';
import { readAccountActivity } from '../utils/accountActivity';
import { usageCache } from '../utils/adminReadCaches';
import { countActiveUsers } from '../utils/userCounts';
import { parseOrRespond } from '../utils/validate';

const PAYMENTS_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const router = Router();

// GET /api/metrics/usage?days=7|30|90
router.get('/usage', requireOwner, async (req, res) => {
  const query = parseOrRespond(usageQuerySchema, req.query, res);
  if (!query) return;
  if (!db || !adminAuth) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

  const { days } = query;
  const [database, auth] = [db, adminAuth];
  try {
    res.json(await usageCache.getOrLoad(String(days), async () => {
      const now = Date.now();
      const [congregations, accounts, usageDays] = await Promise.all([
        database.collection('congregations').select('name', 'isActive').get(),
        readAccountActivity(auth, database),
        database.collection('usageDaily').where(FieldPath.documentId(), '>=', usageDates(days, now)[0]).get(),
      ]);
      return buildUsageMetrics({
        days,
        now,
        congregations: congregations.docs.map((doc) => ({
          id: doc.id,
          name: doc.get('name') ?? doc.id,
          isActive: doc.get('isActive') !== false,
        })),
        accounts,
        usageDays: usageDays.docs.map((doc): UsageDay => ({ date: doc.id, hours: doc.get('hours') ?? {} })),
      });
    }));
  } catch (error) {
    console.error('Error calculando el uso:', error);
    res.status(500).json({ error: 'No se pudieron cargar las métricas de uso.' });
  }
});

/** Ascendente y acotada por fecha: usa el índice de grupo que ya existe en OMP. */
async function readPayments(database: Firestore, names: Map<string, string>): Promise<PaymentEvent[]> {
  const snapshot = await database.collectionGroup('billingHistory')
    .where('createdAt', '>=', Timestamp.fromMillis(Date.now() - PAYMENTS_DAYS * DAY_MS))
    .orderBy('createdAt', 'asc')
    .get();
  return snapshot.docs.flatMap((doc): PaymentEvent[] => {
    const event = doc.data();
    const congregationId = doc.ref.parent.parent?.id;
    if (!congregationId || !String(event.type).startsWith('invoice.')) return [];
    return [{
      id: doc.id,
      congregationId,
      congregationName: names.get(congregationId) ?? 'Congregación eliminada',
      status: event.status ?? '',
      amount: event.amount ?? null,
      currency: String(event.currency ?? 'MXN').toUpperCase(),
      invoiceUrl: event.hostedInvoiceUrl ?? null,
      createdAt: (event.createdAt as Timestamp).toMillis(),
    }];
  }).reverse();
}

// GET /api/metrics/billing — planes, ingresos y pagos de los últimos 90 días.
router.get('/billing', requireOwner, async (_req, res) => {
  if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });
  const database = db;
  try {
    const now = Date.now();
    const snapshot = await database.collection('congregations').get();
    const names = new Map<string, string>(snapshot.docs.map((doc) => [doc.id, doc.get('name') ?? doc.id]));
    const [congregations, payments] = await Promise.all([
      Promise.all(snapshot.docs.map(async (doc) => toBillingRow(doc.id, doc.data(), await countActiveUsers(database, doc.id), now))),
      readPayments(database, names),
    ]);
    const metrics: BillingMetrics = {
      monthlyRevenueMxn: monthlyTotal(congregations, 'paying'),
      lateRevenueMxn: monthlyTotal(congregations, 'late'),
      collectedMxn: payments
        .filter(({ status, currency }) => status === 'paid' && currency === 'MXN')
        .reduce((total, { amount }) => total + (amount ?? 0), 0),
      paymentsDays: PAYMENTS_DAYS,
      congregations,
      payments,
    };
    res.json(metrics);
  } catch (error) {
    console.error('Error calculando los pagos:', error);
    res.status(500).json({ error: 'No se pudieron cargar los pagos.' });
  }
});

export default router;
