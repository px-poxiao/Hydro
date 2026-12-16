import { useEffect, useState } from 'react';

export function useMarkdown(source: string, delay = 0) {
  const [html, setHtml] = useState('');
  useEffect(() => {
    if (!source) {
      setHtml('');
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/markdown', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: source }),
          signal: controller.signal,
          redirect: 'error',
        });
        if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Markdown preview failed');
        const result = await response.text();
        if (!controller.signal.aborted) setHtml(result);
      } catch {
        if (!controller.signal.aborted) {
          const pre = document.createElement('pre');
          pre.textContent = source;
          setHtml(pre.outerHTML);
        }
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, delay]);
  return html;
}
