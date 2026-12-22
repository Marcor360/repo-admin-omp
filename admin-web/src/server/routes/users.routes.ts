import { PLAN_USER_LIMITS } from '../../shared/contracts/billing';
import { currentPlanLimit } from '../utils/planLimits';
import { normalizeLegacyPlanKey } from '../utils/planLegacy';
import { invalidateAdminReadsAfterMutation } from '../utils/adminReadCaches';
import { findActiveReferences } from '../utils/userDeletion';
import { isProtectedUser } from '../../shared/contracts/userProtection';
import { Router } from 'express';
import { getLeadershipPosition, LEADERSHIP_LABELS } from '../domain/leadership';
import { requireOwner } from '../middleware/requireOwner';
import { db, adminAuth } from '../firebaseAdmin';
import { FieldValue, FieldPath } from 'firebase-admin/firestore';
import { applyUserActivation, UserUpdateConflict } from '../domain/userActivation';
import { parseOrRespond } from '../utils/validate';
import { congregationIdParamSchema, usersQuerySchema } from '../schemas/congregationDetail.schemas';

const router = Router({ mergeParams: true });
router.use(invalidateAdminReadsAfterMutation);

// GET /api/congregations/:id/users — paginado con cursor (ver usersQuerySchema).
router.get('/', requireOwner, async (req, res) => {
  const params = parseOrRespond(congregationIdParamSchema, req.params, res);
  if (!params) return;
  const query = parseOrRespond(usersQuerySchema, req.query, res);
  if (!query) return;

  try {
    if (!db) return res.status(500).json({ error: 'Firebase Admin no configurado.' });
    const congregationId = params.id;

    let fsQuery: FirebaseFirestore.Query = db.collection('users').where('congregationId', '==', congregationId);

    if (query.status === 'active') {
      fsQuery = fsQuery.where('isActive', '==', true);
    } else if (query.status === 'inactive') {
      fsQuery = fsQuery.where('isActive', '==', false);
    }

    if (query.role) {
      fsQuery = fsQuery.where('role', '==', query.role);
    }

    fsQuery = fsQuery.orderBy(FieldPath.documentId()).limit(query.limit);
    if (query.cursor) {
      fsQuery = fsQuery.startAfter(query.cursor);
    }

    const snapshot = await fsQuery.get();
    const users = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        uid: data.uid,
        displayName: data.displayName,
        name: data.name,
        firstName: data.firstName,
        middleName: data.middleName,
        lastName: data.lastName,
        secondLastName: data.secondLastName,
        email: data.email,
        phone: data.phone,
        gender: data.gender,
        role: data.role || 'Sin rol',
        isActive: data.isActive ?? true,
        isSystemUser: data.isSystemUser ?? false,
        protectedFromDeletion: data.protectedFromDeletion ?? false,
        isPrimaryAdmin: data.isPrimaryAdmin ?? false,
        isRootAdmin: data.isRootAdmin ?? false,
        systemProtected: data.systemProtected ?? false,
        congregationId: data.congregationId,
        congregationDomain: data.congregationDomain,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
        createdBy: data.createdBy,
        updatedBy: data.updatedBy,
      };
    });

    const nextCursor = snapshot.docs.length === query.limit ? snapshot.docs[snapshot.docs.length - 1].id : null;
    res.json({ users, nextCursor });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Error fetching users' });
  }
});

// PATCH /api/congregations/:id/users/:userId
router.patch('/:userId', requireOwner, async (req, res) => {
  try {
    if (!db || !adminAuth) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

    const congregationId = req.params.id as string;
    const userId = req.params.userId as string;

    // Verificar que el usuario existe y pertenece a la congregación
    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const currentData = userDoc.data() as any;
    if (currentData.congregationId !== congregationId) {
      return res.status(403).json({ error: 'El usuario no pertenece a esta congregación.' });
    }

    // Validar campos requeridos
    const { firstName, middleName, lastName, secondLastName, phone, gender, role, isActive } = req.body;

    if (!firstName || typeof firstName !== 'string' || firstName.trim().length === 0) {
      return res.status(400).json({ error: 'El nombre es requerido.' });
    }
    if (!lastName || typeof lastName !== 'string' || lastName.trim().length === 0) {
      return res.status(400).json({ error: 'El apellido paterno es requerido.' });
    }
    if (!role || !['admin', 'supervisor', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Rol inválido. Opciones: admin, supervisor, user.' });
    }
    const leadershipPosition = getLeadershipPosition(currentData);
    if (role !== 'admin' && leadershipPosition) {
      return res.status(409).json({ error: `${LEADERSHIP_LABELS[leadershipPosition]} requiere el rol admin. Asigna antes el cargo a otra persona.` });
    }
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'isActive debe ser un booleano.' });
    }
    if (gender && !['masculino', 'femenino'].includes(gender)) {
      return res.status(400).json({ error: 'Género inválido. Opciones: masculino, femenino.' });
    }

    // Construir displayName automáticamente
    const nameParts = [
      firstName.trim(),
      middleName?.trim(),
      lastName.trim(),
      secondLastName?.trim(),
    ].filter(Boolean);
    const displayName = nameParts.join(' ');

    const updates: Record<string, unknown> = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      displayName,
      role,
      isActive,
      status: isActive ? 'active' : 'inactive',
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: (req as any).userEmail ?? 'superadmin',
    };

    if (middleName !== undefined) updates.middleName = middleName?.trim() || null;
    if (secondLastName !== undefined) updates.secondLastName = secondLastName?.trim() || null;
    if (phone !== undefined) updates.phone = phone?.trim() || null;
    if (gender !== undefined) updates.gender = gender || null;

    const database = db;
    await applyUserActivation(adminAuth, userId, isActive, () => database.runTransaction(async transaction => {
      const user = await transaction.get(userRef);
      if (user.get('congregationId') !== congregationId) throw new UserUpdateConflict('El usuario ya no pertenece a la congregación.');
      if (isActive && user.get('isActive') !== true) {
        const congregation = database.collection('congregations').doc(congregationId);
        const lock = congregation.collection('private').doc('activeUserCapacity');
        await transaction.get(lock);
        const [root, legacy] = await Promise.all([transaction.get(congregation), transaction.get(congregation.collection('private').doc('plan'))]);
        const billing = root.get('billing') ?? {};
        const key = normalizeLegacyPlanKey(billing.planKey ?? root.get('planKey') ?? legacy.get('planKey') ?? legacy.get('planId')) ?? 'omp_80';
        const stored = billing.activeUsersLimit ?? billing.userLimit ?? root.get('activeUsersLimit') ?? root.get('userLimit')
          ?? legacy.get('activeUsersLimit') ?? legacy.get('userLimit');
        const limit = typeof stored === 'number' && Number.isFinite(stored)
          ? Math.max(PLAN_USER_LIMITS.omp_80, currentPlanLimit(Math.floor(stored))) : PLAN_USER_LIMITS[key];
        const query = database.collection('users').where('congregationId', '==', congregationId).where('isActive', '==', true);
        const total = (await transaction.get(query.count())).data().count;
        if (total >= limit) {
          throw new UserUpdateConflict(`La congregación tiene ${total} usuarios activos y su plan permite ${limit}. No quedan lugares disponibles.`);
        }
        transaction.set(lock, { updatedAt: FieldValue.serverTimestamp() });
      }
      transaction.update(userRef, updates);
    }));

    const updated = await userRef.get();
    const data = updated.data() as any;

    res.json({
      id: updated.id,
      uid: data.uid,
      displayName: data.displayName,
      firstName: data.firstName,
      middleName: data.middleName,
      lastName: data.lastName,
      secondLastName: data.secondLastName,
      email: data.email,
      phone: data.phone,
      gender: data.gender,
      role: data.role,
      isActive: data.isActive,
      congregationId: data.congregationId,
      updatedAt: data.updatedAt,
    });
  } catch (error) {
    if (error instanceof UserUpdateConflict) return res.status(409).json({ error: error.message });
    console.error('Error updating user:', error);
    res.status(500).json({ error: 'Error actualizando usuario.' });
  }
});

// PATCH /api/congregations/:id/users/:userId/password
router.patch('/:userId/password', requireOwner, async (req, res) => {
  try {
    if (!db || !adminAuth) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

    const congregationId = req.params.id as string;
    const userId = req.params.userId as string;

    // Verificar que el usuario pertenece a la congregación
    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const currentData = userDoc.data() as any;
    if (currentData.congregationId !== congregationId) {
      return res.status(403).json({ error: 'El usuario no pertenece a esta congregación.' });
    }

    const { password } = req.body;

    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'La contraseña es requerida.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'La contraseña no puede superar los 128 caracteres.' });
    }

    // Cambiar contraseña vía Firebase Admin Auth (no requiere la contraseña actual)
    await adminAuth.updateUser(userId, { password });

    // Registrar en Firestore que la contraseña fue cambiada (audit trail)
    await userRef.update({
      passwordIsTemporary: false,
      passwordChangedAt: FieldValue.serverTimestamp(),
      passwordChangedBy: (req as any).userEmail ?? 'superadmin',
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: (req as any).userEmail ?? 'superadmin',
    });

    res.json({ success: true, message: 'Contraseña actualizada correctamente.' });
  } catch (error: any) {
    console.error('Error changing password:', error);
    const msg = error?.errorInfo?.message || error?.message || 'Error cambiando contraseña.';
    res.status(500).json({ error: msg });
  }
});

// DELETE /api/congregations/:id/users/:userId
router.delete('/:userId', requireOwner, async (req, res) => {
  try {
    if (!db || !adminAuth) return res.status(500).json({ error: 'Firebase Admin no configurado.' });

    const congregationId = req.params.id as string;
    const userId = req.params.userId as string;

    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const currentData = userDoc.data() as any;
    if (currentData.congregationId !== congregationId) {
      return res.status(403).json({ error: 'El usuario no pertenece a esta congregación.' });
    }

    if (isProtectedUser(currentData)) {
      return res.status(409).json({
        error: 'Este usuario está protegido por el sistema y solo se elimina junto con su congregación.',
      });
    }
    const references = await findActiveReferences(db.collection('congregations').doc(congregationId), userId);
    if (references.length > 0) {
      return res.status(409).json({
        error: `El usuario tiene participaciones activas en: ${references.join(', ')}. Reasígnalas en OMP antes de eliminarlo.`,
      });
    }

    // 1. Eliminar de Firebase Auth (si existe)
    try {
      await adminAuth.deleteUser(userId);
    } catch (authErr: any) {
      // Ignorar si el usuario no existe en Auth (auth/user-not-found)
      if (authErr.code !== 'auth/user-not-found') {
        console.error('Error eliminando usuario de Auth:', authErr);
        // Continuamos de todos modos para eliminar el documento en Firestore
      }
    }

    // 2. Eliminar de Firestore
    await userRef.delete();

    res.json({ success: true, message: 'Usuario eliminado correctamente.' });
  } catch (error: any) {
    console.error('Error deleting user:', error);
    const msg = error?.message || 'Error eliminando usuario.';
    res.status(500).json({ error: msg });
  }
});

export default router;

