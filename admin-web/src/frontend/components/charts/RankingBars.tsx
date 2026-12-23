import { Link } from 'react-router';

export interface RankingItem {
  id: string;
  name: string;
  value: number;
  to: string;
}

interface RankingBarsProps {
  items: RankingItem[];
  formatValue: (value: number) => string;
}

export function RankingBars({ items, formatValue }: RankingBarsProps) {
  const max = Math.max(...items.map(({ value }) => value), 1);
  return (
    <ol className="ranking">
      {items.map(({ id, name, value, to }) => (
        <li key={id}>
          <div className="ranking-row">
            <Link to={to}>{name}</Link>
            <span>{formatValue(value)}</span>
          </div>
          <div className="ranking-track" aria-hidden="true">
            <span style={{ width: `${(value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
