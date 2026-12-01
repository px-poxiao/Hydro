import { compile } from 'path-to-regexp';
import { useCallback } from 'react';
import { useUiContext } from '@/context/page-data';
import { useRouteMap } from './use-route-map';

export type UrlParamValue = string | number | undefined | null;
export interface UrlParams {
  [key: string]: UrlParamValue;
}

function normalizeParams(params: UrlParams): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    result[key] = String(value);
  }
  return result;
}

export function useBuildUrl() {
  const routeMap = useRouteMap();
  const ui = useUiContext();
  const domainId = ui?.domainId;

  const getPrefix = useCallback((id?: string) => {
    if (!domainId) return '';
    const domain = ui?.domain || {};
    id ||= domainId;
    const domainHost: string[] = Array.isArray(domain.host) ? domain.host : (domain.host ? [domain.host] : []);
    const currentHost = window.location.host;
    return id === (domainHost.includes(currentHost) ? domainId : 'system') ? '' : `/d/${id}`;
  }, [domainId, ui?.domain]);

  return useCallback((name: string, params: UrlParams = {}, searchParams: Record<string, string> = {}): string => {
    const pattern = routeMap[name];
    if (!pattern) {
      console.warn(`[Hydro] Unknown route: ${name}`);
      return '#';
    }

    const { domainId: paramDomainId, ...routeParams } = normalizeParams(params);

    try {
      const prefix = getPrefix(paramDomainId);
      const path = compile(pattern)(routeParams);
      const search = new URLSearchParams(searchParams).toString();
      if (prefix) return `${prefix}${path}${search ? `?${search}` : ''}`;
      return `${path}${search ? `?${search}` : ''}`;
    } catch (e) {
      console.error(`[Hydro] Failed to build URL for route "${name}":`, e);
      return '#';
    }
  }, [routeMap, getPrefix]);
}
