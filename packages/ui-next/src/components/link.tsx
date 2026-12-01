import React, { useCallback, useMemo } from 'react';
import { useNavigate } from '../context/router';
import { type UrlParams, useBuildUrl } from '../hooks/use-build-url';

export interface LinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  /** Pre-built href. Use this or `to`, not both. */
  href?: string;
  /** Route name to resolve via the route map. */
  to?: string;
  /** Params for route resolution when `to` is given. */
  params?: UrlParams;
  /** Query string params appended to the resolved URL. */
  query?: Record<string, string | number | undefined | null>;
  /** Optional hash appended to the resolved URL. */
  hash?: string;
}

function isModifiedEvent(e: React.MouseEvent): boolean {
  return e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
}

function buildQuery(query?: Record<string, string | number | undefined | null>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(query || {})) {
    if (value === undefined || value === null || value === '') continue;
    result[key] = String(value);
  }
  return result;
}

export const Link: React.FC<React.PropsWithChildren<LinkProps>> = ({
  href, to, params, query, hash,
  onClick, target, download = false,
  children,
  ...rest
}) => {
  const buildUrl = useBuildUrl();
  const navigate = useNavigate();

  const resolvedHref = useMemo(() => {
    const base = to ? buildUrl(to, params, buildQuery(query)) : (href ?? '#');
    if (!hash || base === '#') return base;
    return `${base}${base.includes('#') ? '' : '#'}${hash.replace(/^#/, '')}`;
  }, [buildUrl, href, to, params, query, hash]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      onClick?.(e);
      if (e.defaultPrevented || isModifiedEvent(e)) return;
      if (target && target !== '_self') return;
      if (download) return;
      if (resolvedHref.startsWith('#')) return;
      const resolved = new URL(resolvedHref, window.location.href);
      if (resolved.pathname === window.location.pathname && resolved.hash) return;
      e.preventDefault();
      navigate(resolvedHref);
    },
    [onClick, resolvedHref, navigate, target, download],
  );

  return (
    <a href={resolvedHref} onClick={handleClick} target={target} download={download} {...rest}>
      {children}
    </a>
  );
};
