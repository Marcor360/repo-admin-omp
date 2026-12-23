import { Router } from 'express';
import { requireOwner } from '../middleware/requireOwner';
import { db } from '../firebaseAdmin';
import { MAX_MAINTENANCE_HOURS, buildMaintenance, getActiveMaintenance, maintenanceRef } from '../domain/maintenance';
import { writeAuditLog } from '../utils/auditLog';

const router = Router();

// GET /api/system/maintenance — obtener estado del mantenimiento
router.get('/maintenance', requireOwner, async (_req, res) => {
  try {
    if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

    const maintenance = await getActiveMaintenance(db);
    if (!maintenance) return res.json({ active: false });

    return res.json({
      active: true,
      activatedAt: maintenance.startedAt,
      expiresAt: maintenance.expiresAt,
      maxHours: MAX_MAINTENANCE_HOURS,
    });
  } catch (error) {
    console.error('Error obteniendo estado de mantenimiento:', error);
    res.status(500).json({ error: 'Error obteniendo estado de mantenimiento' });
  }
});

// POST /api/system/maintenance — activar o desactivar mantenimiento global
router.post('/maintenance', requireOwner, async (req, res) => {
  try {
    if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

    const { active } = req.body;
    if (typeof active !== 'boolean') {
      return res.status(400).json({ error: 'active debe ser un booleano' });
    }

    if (active) {
      await maintenanceRef(db).set(buildMaintenance());
    } else {
      await maintenanceRef(db).delete();
    }

    await writeAuditLog({
      actor: req.userEmail ?? 'superadmin',
      action: active ? 'maintenance_on' : 'maintenance_off',
      target: 'system/maintenance',
    });

    return res.json({
      success: true,
      active,
      message: active
        ? `Mantenimiento activado por máximo ${MAX_MAINTENANCE_HOURS} horas.`
        : 'Mantenimiento desactivado.',
    });
  } catch (error) {
    console.error('Error en mantenimiento:', error);
    res.status(500).json({ error: 'Error gestionando mantenimiento del sistema' });
  }
});

export default router;
