import { getScoreColor, STATUS_SHORT, statusClass } from '../utils/contest';
import { Badge } from './ui';

export function RecordStatusBadge({ status, score, showScore = false }: {
  status?: number;
  score?: number | null;
  showScore?: boolean;
}) {
  if (status === undefined || status === null) return <span className="hx-muted">-</span>;
  const kind = statusClass(status);
  return (
    <Badge
      tone={kind === 'pass' ? 'success' : kind === 'progress' ? 'info' : kind === 'ignored' ? 'neutral' : 'danger'}
      title={String(status)}
    >
      {STATUS_SHORT[status] || String(status)}
      {showScore && score !== undefined && score !== null
        ? <b className="hx-badge-score" style={{ color: getScoreColor(score) }}>{score}</b>
        : null}
    </Badge>
  );
}
