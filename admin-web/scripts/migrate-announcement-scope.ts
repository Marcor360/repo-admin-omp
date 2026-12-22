import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from '../src/server/firebaseAdmin';
import { writeAuditLog } from '../src/server/utils/auditLog';

const APPLY = process.argv.includes('--apply');

async function main(): Promise<void> {
  if (!db) {
    console.error('Firebase Admin no configurado (revisa FIREBASE_* / ADC).');
    process.exit(1);
  }

  const snapshot = await db.collection('systemAnnouncements').get();
  const pending = snapshot.docs.filter((doc) => doc.data().scope === undefined);
  const now = Date.now();

  console.log(`Avisos evaluados: ${snapshot.size}`);
  console.log(`Avisos a completar con scope="global": ${pending.length}\n`);

  for (const doc of pending) {
    const { title, active, endsAt } = doc.data();
    const expired = endsAt instanceof Timestamp && endsAt.toMillis() < now;
    const effect = active === true && !expired ? 'SE MOSTRARÁ en OMP' : 'no se mostrará (inactivo o vencido)';
    console.log(`  ${title} (${doc.id}): ${effect}`);
  }

  if (!APPLY) {
    console.log('\nDry-run (por defecto). No se escribió nada. Usa --apply para aplicar los cambios.');
    return;
  }

  for (const doc of pending) {
    // La precondición evita pisar un aviso editado en el panel tras la lectura.
    await doc.ref.update(
      { scope: 'global', congregationIds: [], updatedAt: FieldValue.serverTimestamp() },
      { lastUpdateTime: doc.updateTime },
    );

    await writeAuditLog({
      actor: 'scripts/migrate-announcement-scope.ts',
      action: 'migrate_announcement_scope',
      target: doc.id,
      metadata: { title: doc.data().title ?? null, to: 'global' },
    });
  }

  console.log(`\nMigración aplicada a ${pending.length} aviso(s). Cada cambio quedó en adminAuditLogs.`);
}

main().catch((error) => {
  console.error('Error en la migración de avisos:', error);
  process.exit(1);
});
