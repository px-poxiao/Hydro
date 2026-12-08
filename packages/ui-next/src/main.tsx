import 'katex/dist/katex.min.css';
import './styles/index.css';
import './pages';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as api from './api';
import App from './app';
import { PageDataProvider } from './context/page-data';
import { RouterProvider } from './context/router';
import { brandName, initialPage, pluginsUrl } from './globals';
import { installPlugin } from './registry';

document.title = brandName;

declare global {
  interface Window {
    __hydroExports: typeof api;
    __hydroPlugins?: api.PluginDefinition[];
  }
}

window.__hydroExports = api;

async function loadPlugins() {
  let plugins: api.PluginDefinition[] = [];
  if (import.meta.env.DEV) {
    const mod = await import('virtual:hydro-plugins');
    plugins = mod.default || [];
  } else {
    try {
      await import(/* @vite-ignore */ pluginsUrl || '/plugins.js');
      plugins = window.__hydroPlugins || [];
    } catch (e) {
      console.warn('[RJOI] Failed to load plugins:', e);
    }
  }

  for (const plugin of plugins) {
    console.log(`[RJOI] Installing plugin: ${plugin.name}`);
    try {
      installPlugin(plugin);
    } catch (e) {
      console.error(`[RJOI] Failed to install plugin ${plugin.name}:`, e);
    }
  }
}

// eslint-disable-next-line antfu/no-top-level-await
await loadPlugins();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PageDataProvider initial={initialPage}>
      <RouterProvider>
        <App />
      </RouterProvider>
    </PageDataProvider>
  </StrictMode>,
);
