import { Suspense, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import DefaultLayout from './components/layout';
import { usePageData } from './context/page-data';
import { defineSlot } from './registry';
import { SlotErrorBoundary } from './registry/error-boundary';
import { store } from './registry/store';

const App = defineSlot('app:root', () => {
  const { name, template, args, url } = usePageData();
  const [fallbackBlocked, setFallbackBlocked] = useState(false);

  const isError = !!(args as Record<string, unknown>).error;

  const [slotName, entry] = useMemo(() => {
    if (isError) {
      return ['page:error', store.getDefault('page:error')] as const;
    }
    const templateName = typeof template === 'string' ? template.replace(/\.html$/, '') : null;
    if (templateName) {
      const templateSlot = `page:${templateName}` as `page:${string}`;
      const templateEntry = store.getDefault(templateSlot);
      if (templateEntry) {
        if (import.meta.env.DEV) {
          console.log(`[ui-next] using template "${templateName}" for page "${name}"`);
        }
        return [templateSlot, templateEntry] as const;
      }
    }
    const slot = `page:${name}` as `page:${string}`;
    if (import.meta.env.DEV) {
      console.log(`[ui-next] using page slot "${slot}"`);
    }
    return [slot, store.getDefault(slot)] as const;
  }, [name, template, isError]);

  const [subscribe, getSnapshot] = useMemo(() => [
    (cb: () => void) => store.subscribe(slotName, cb),
    () => store.getVersion(slotName),
  ], [slotName]);

  useSyncExternalStore(subscribe, getSnapshot);

  // Progressive migration: pages that are not registered in ui-next are
  // still rendered by the legacy ui-default renderer. When an SPA navigation
  // reaches such a page, perform a real navigation so the server can delegate.
  useEffect(() => {
    if (entry) return;
    setFallbackBlocked(false);
    const key = `ui-next/legacy-redirect:${template || name}:${url || ''}`;
    try {
      const last = Number(sessionStorage.getItem(key) || 0);
      if (last && Date.now() - last < 5000) {
        console.error(`[ui-next] page "${template || name}" is not registered and the server did not delegate it.`);
        setFallbackBlocked(true);
        return;
      }
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // sessionStorage may be unavailable; still try a single navigation.
    }
    const target = url || (window.location.pathname + window.location.search);
    const current = window.location.pathname + window.location.search;
    if (target === current) window.location.reload();
    else window.location.replace(target);
  }, [entry, url, template, name]);

  if (!entry) {
    if (fallbackBlocked) {
      const current = `${window.location.pathname}${window.location.search}`;
      const classic = `${current}${current.includes('?') ? '&' : '?'}ui=legacy`;
      return (
        <div className="hx-fallback">
          <div className="hx-fallback-card">
            <h1>页面暂未迁移</h1>
            <p>
              当前页面还没有启用新版界面，预览环境可能没有接入旧版渲染器。
              你可以返回首页，或改用经典界面继续访问。
            </p>
            <div className="hx-fallback-actions">
              <a className="hx-btn hx-btn--primary" href={classic}>打开经典界面</a>
              <a className="hx-btn hx-btn--ghost" href="/">返回首页</a>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="hx-main-loading">
        <div className="hx-spinner" />
        <p>正在切换到经典界面…</p>
      </div>
    );
  }

  const Layout = store.getDefault(`layout:${entry.layout}`) ?? DefaultLayout;
  const { Page } = entry;

  return (
    <SlotErrorBoundary slotName={slotName} label="renderer">
      <Suspense fallback={null}>
        <Layout>
          <Suspense fallback={<div>Loading...</div>}>
            <Page />
          </Suspense>
        </Layout>
      </Suspense>
    </SlotErrorBoundary>
  );
});

export default App;
