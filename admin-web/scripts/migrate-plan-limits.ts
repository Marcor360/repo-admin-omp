import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../src/server/firebaseAdmin';
import { writeAuditLog } from '../src/server/utils/auditLog';
import { retiredLimitUpdates } from '../src/server/utils/planLimits';

const APPLY = process.argv.includes('--apply');

const PLAN_FIELDS = ['activeUsersLimit', 'userLimit'];
const CONGREGATION_FIELDS = ['billing.activeUsersLimit', 'billing.userLimit', ...PLAN_FIELDS];

async function main(): Promise<void> {
  if (!db) {
    console.error('Firebase Admin no configurado (revisa FIREBASE_* / ADC).');
    process.exit(1);
  }

  const database = db;
  const { docs } = await database.collection('congregations').select('name').get();
  let changed = 0;

  for (const { id, ref } of docs) {
    const planRef = ref.collection('private').doc('plan');

    // Transacción: un webhook de Stripe puede cambiar el plan mientras corre.
    const change = await database.runTransaction(async (transaction) => {
      const [congregation, plan] = await transaction.getAll(ref, planRef);
      const updates = {
        congregation: retiredLimitUpdates((field) => congregation.get(field), CONGREGATION_FIELDS),
        privatePlan: retiredLimitUpdates((field) => plan.get(field), PLAN_FIELDS),
      };

      if (APPLY) {
        const updatedAt = FieldValue.serverTimestamp();
        if (Object.keys(updates.congregation).length) transaction.update(ref, { ...updates.congregation, updatedAt });
        if (Object.keys(updates.privatePlan).length) transaction.update(planRef, { ...updates.privatePlan, updatedAt });
      }
      return { name: String(congregation.get('name') ?? id), updates };
    });

    const { congregation, privatePlan } = change.updates;
    if (!Object.keys(congregation).length && !Object.keys(privatePlan).length) continue;

    changed += 1;
    console.log(`  ${change.name} (${id}): ${JSON.stringify(change.updates)}`);

    if (APPLY) {
      await writeAuditLog({
        actor: 'scripts/migrate-plan-limits.ts',
        action: 'migrate_plan_limits',
        target: id,
        metadata: { congregationName: change.name, ...change.updates },
      });
    }
  }

  console.log(`\nCongregaciones evaluadas: ${docs.length}`);
  console.log(`Congregaciones ${APPLY ? 'migradas' : 'a migrar'}: ${changed}`);
  if (!APPLY) console.log('Dry-run (por defecto). No se escribió nada. Usa --apply para aplicar los cambios.');
}

main().catch((error) => {
  console.error('Error en la migración de límites:', error);
  process.exit(1);
});
