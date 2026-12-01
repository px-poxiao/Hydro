import type { ReactNode } from 'react';
import { Link } from './link';

export function Tag({ children, color = 'gray', className }: {
  children: ReactNode;
  color?: string;
  className?: string;
}) {
  return <span className={['hx-tag', `hx-tag--${color}`, className].filter(Boolean).join(' ')}>{children}</span>;
}

export function Badge({ children, tone = 'neutral', title }: {
  children: ReactNode;
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary';
  title?: string;
}) {
  return <span className={`hx-badge hx-badge--${tone}`} title={title}>{children}</span>;
}

export function Empty({ children }: { children?: ReactNode }) {
  return <div className="hx-empty">{children}</div>;
}

export function Avatar({ user, size = 32 }: { user?: { uname?: string, avatarUrl?: string, displayName?: string }, size?: number }) {
  const name = user?.displayName || user?.uname || '?';
  if (user?.avatarUrl) {
    return (
      <img
        className="hx-avatar"
        src={user.avatarUrl}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
      />
    );
  }
  return (
    <span className="hx-avatar hx-avatar--fallback" style={{ width: size, height: size, fontSize: Math.max(12, size * 0.42) }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export interface PaginationProps {
  current: number;
  total: number;
  to: string;
  params?: Record<string, string | number>;
  query?: Record<string, string | number | undefined | null>;
}

function pageWindow(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const result: (number | '...')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) result.push('...');
  for (let i = start; i <= end; i++) result.push(i);
  if (end < total - 1) result.push('...');
  result.push(total);
  return result;
}

export function Pagination({ current, total, to, params, query }: PaginationProps) {
  if (total <= 1) return null;
  const pageLink = (page: number, label: ReactNode, disabled = false) => (
    disabled
      ? <span className="hx-page-btn hx-page-btn--disabled">{label}</span>
      : <Link className="hx-page-btn" to={to} params={params} query={{ ...query, page }}>{label}</Link>
  );

  return (
    <nav className="hx-pagination" aria-label="pagination">
      {pageLink(current - 1, '上一页', current <= 1)}
      {pageWindow(current, total).map((item, index) => (
        item === '...'
          ? <span key={`gap-${index}`} className="hx-page-btn hx-page-btn--gap">…</span>
          : (
              <Link
                key={item}
                className={`hx-page-btn${item === current ? ' is-active' : ''}`}
                to={to}
                params={params}
                query={{ ...query, page: item }}
              >
                {item}
              </Link>
            )
      ))}
      {pageLink(current + 1, '下一页', current >= total)}
    </nav>
  );
}
