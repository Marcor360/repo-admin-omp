import { dashboardCache } from '../utils/adminReadCaches';
import { Router } from 'express';
import { requireOwner } from '../middleware/requireOwner';
import { db } from '../firebaseAdmin';

const router = Router();

router.get('/stats', requireOwner, async (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });
    const database = db;
    const stats = await dashboardCache.getOrLoad('stats', async () => {
      const [totalCongregations, activeCongregations, activeUsers, inactiveUsers] = await Promise.all([
        database.collection('congregations').count().get(),
        database.collection('congregations').where('isActive', '==', true).count().get(),
        database.collection('users').where('isActive', '==', true).count().get(),
        database.collection('users').where('isActive', '==', false).count().get(),
      ]);

      const totalC = totalCongregations.data().count;
      const activeC = activeCongregations.data().count;

      return {
        totalCongregations: totalC,
        activeCongregations: activeC,
        inactiveCongregations: totalC - activeC,
        activeUsers: activeUsers.data().count,
        inactiveUsers: inactiveUsers.data().count
      };
    });
    res.json(stats);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;
