import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../src/server/firebaseAdmin';
import { writeAuditLog } from '../src/server/utils/auditLog';

const APPLY = process.argv.includes('--apply');
const LEGACY_REASON = 'Mantenimiento de sistema';

/**
 * Cierra un mantenimiento del modelo anterior (`settings/maintenance`), que
 * apagaba cada congregación. Solo reactiva las que ese mantenimiento apagó.
 */
async function main(): Promise<void> {
  if (!db) {
    console.error('Firebase Admin no configurado (revisa FIREBASE_* / ADC).');
    process.exit(1);
  }

  const legacyRef = db.collection('settings').doc('maintenance');
  const legacy = await legacyRef.get();
  if (!legacy.exists) {
    console.log('No hay mantenimiento anterior pendiente.');
    return;
  }

  const previousStates: Record<string, boolean> = legacy.data()?.previousStates ?? {};
  const turnedOff = await db.collection('congregations').where('deactivationReason', '==', LEGACY_REASON).get();
  const toRestore = turnedOff.docs.filter((doc) => doc.data().isActive === false && previousStates[doc.id] === true);

  console.log(`Congregaciones a reactivar: ${toRestore.length}`);
  toRestore.forEach((doc) => console.log(`  ${doc.data().name ?? doc.id} (${doc.id})`));

  if (!APPLY) {
    console.log('\nDry-run (por defecto). No se escribió nada. Usa --apply para aplicar los cambios.');
    return;
  }

  for (const doc of toRestore) {
    await doc.ref.update({
      isActive: true,
      lifecycleStatus: 'active',
      deactivationReason: FieldValue.delete(),
      pauseReason: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await writeAuditLog({
      actor: 'scripts/migrate-maintenance.ts',
      action: 'migrate_maintenance',
      target: doc.id,
    });
  }
  await legacyRef.delete();

  console.log('\nMantenimiento anterior cerrado. Cada cambio quedó en adminAuditLogs.');
}

main().catch((error) => {
  console.error('Error cerrando el mantenimiento anterior:', error);
  process.exit(1);
});
