import { Link } from 'react-router';
import type { BillingMetrics, UsageMetrics } from '../../../shared/contracts/metrics';
import { pluralize } from '../../utils/formatMetrics';
import { Badge } from '../ui/Badge';

const DAY_MS = 24 * 60 * 60 * 1000;
const IDLE_DAYS = 14;
const FULL_RATIO = 0.9;

interface AttentionItem {
  key: string;
  congregationId: string;
  name: string;
  tone: 'danger' | 'warning' | 'neutral';
  label: string;
  detail: string;
}

export function findAttentionItems(
  usage: UsageMetrics | null,
  billing: BillingMetrics | null,
  now = Date.now(),
): AttentionItem[] {
  const rows = billing?.congregations ?? [];
  const late = rows.filter(({ situation }) => situation === 'late').map((row): AttentionItem => ({
    key: `late-${row.id}`, congregationId: row.id, name: row.name,
    tone: 'danger', label: 'Pago atrasado', detail: `Plan de $${row.priceMxn} MXN al mes`,
  }));
  const full = rows.filter(({ activeUsers, userLimit }) => activeUsers >= userLimit * FULL_RATIO).map((row): AttentionItem => ({
    key: `full-${row.id}`, congregationId: row.id, name: row.name,
    tone: 'warning', label: 'Plan casi lleno', detail: `${row.activeUsers} de ${row.userLimit} usuarios`,
  }));
  const idle = (usage?.congregations ?? [])
    .filter(({ isActive, lastActivityAt }) => isActive && (lastActivityAt === null || now - lastActivityAt > IDLE_DAYS * DAY_MS))
    .map(({ id, name, lastActivityAt }): AttentionItem => ({
      key: `idle-${id}`, congregationId: id, name,
      tone: 'neutral', label: 'Sin uso',
      detail: lastActivityAt === null
        ? 'Nadie ha entrado todavía'
        : `${pluralize(Math.floor((now - lastActivityAt) / DAY_MS), 'día', 'días')} sin sesiones`,
    }));
  return [...late, ...full, ...idle];
}

export function AttentionList({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) {
    return <p className="form-note">Todo en orden: sin pagos atrasados, planes llenos ni congregaciones sin uso.</p>;
  }
  return (
    <ul className="plain-list">
      {items.map(({ key, congregationId, name, tone, label, detail }) => (
        <li key={key}>
          <div>
            <Link to={`/congregations/${congregationId}`}>{name}</Link>
            <small>{detail}</small>
          </div>
          <Badge tone={tone}>{label}</Badge>
        </li>
      ))}
    </ul>
  );
}
