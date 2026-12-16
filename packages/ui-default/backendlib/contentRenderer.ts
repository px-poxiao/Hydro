import type { Renderer, StatementEntry } from 'hydrooj';
import { escape } from 'lodash';
import { ensureTag, xss } from './markdown-it-xss';
import { renderMarkdown } from './renderMarkdown';

export const presetRenderers: Record<string, Renderer> = {
  md: { render: (entry) => renderMarkdown(entry.content) },
  html: { render: (entry) => ensureTag(xss.process(entry.content || '')) },
  pdf: {
    render: (entry, ctx) => {
      const name = entry.file || entry.name;
      const src = `./${ctx.pdoc.docId}/file/${encodeURIComponent(name)}?noDisposition=1${ctx.tid ? `&tid=${ctx.tid}` : ''}`;
      return `<object><embed type="application/pdf" width="100%" style="min-height:100vh;border:none;" src="${escape(src)}"></object>`;
    },
  },
};

export function renderStatement(entry: StatementEntry, ctx: any) {
  const ext = entry.name.split('.').pop();
  const renderer = global.Hydro?.module?.contentRenderer?.[ext] || (ext.toLowerCase() === 'md' ? presetRenderers.md : undefined);
  if (typeof renderer?.render !== 'function') return `<pre>${escape(entry.content || '')}</pre>`;
  return renderer.render(entry, ctx);
}
