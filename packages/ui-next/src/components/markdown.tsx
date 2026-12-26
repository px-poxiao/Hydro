import { useEffect, useState } from 'react';
import { useBuildUrl } from '../hooks/use-build-url';
import { RenderedMarkdown } from './rendered-markdown';

async function renderMarkdown(source: string, endpoint: string, signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: source, inline: false }),
    });
    if (!res.ok) throw new Error(`markdown render failed: ${res.status}`);
    if (!res.headers.get('content-type')?.includes('text/html')) throw new Error('Invalid Markdown response');
    return await res.text();
  } catch {
    // Graceful degradation: escape text and keep line breaks.
    const escaped = source
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<p>${escaped.replace(/\n/g, '<br>')}</p>`;
  }
}

export interface MarkdownProps {
  preview?: boolean;
  children?: string | null;
  className?: string;
  placeholder?: string;
}

/**
 * Render Hydro markdown using the server side renderer (`POST /markdown`),
 * which keeps math, tables, media and the XSS protection identical to the
 * legacy templates.
 */
export function Markdown({ preview, children, className, placeholder }: MarkdownProps) {
  const source = children || '';
  const builtEndpoint = useBuildUrl()('markdown');
  const endpoint = !builtEndpoint || builtEndpoint === '#' ? '/markdown' : builtEndpoint;
  const [state, setState] = useState(() => ({ source, html: '' }));

  useEffect(() => {
    if (!source) return undefined;
    const controller = new AbortController();
    renderMarkdown(source, endpoint, controller.signal).then((value) => {
      if (!controller.signal.aborted) setState({ source, html: value });
    });
    return () => controller.abort();
  }, [source, endpoint]);

  const html = preview || state.source === source ? state.html : '';

  if (!source) {
    return placeholder ? <p className="hx-muted">{placeholder}</p> : null;
  }

  return <RenderedMarkdown html={html} className={className} />;
}
