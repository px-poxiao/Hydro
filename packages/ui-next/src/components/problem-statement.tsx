import { useLayoutEffect, useRef } from 'react';
import { t } from '../i18n';

function addCopyButton(code: HTMLElement, container: HTMLElement) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hx-code-copy';
  button.textContent = t('Copy');
  button.setAttribute('aria-live', 'polite');
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.textContent || '');
      button.textContent = t('Copied');
    } catch {
      button.textContent = t('Copy failed');
    }
    setTimeout(() => { button.textContent = t('Copy'); }, 1600);
  };
  container.append(button);
}

function prepareCodeBlocks(root: HTMLElement) {
  const samples = new Map<string, HTMLElement>();
  for (const code of root.querySelectorAll<HTMLElement>('pre > code')) {
    const pre = code.parentElement!;
    const match = code.className.match(/\blanguage-(input|output)(\d+)\b/);
    const block = document.createElement('div');
    pre.replaceWith(block);
    if (!match) {
      block.className = 'hx-statement-code';
      block.append(pre);
      addCopyButton(code, block);
      continue;
    }
    const [, side, number] = match;
    block.className = 'hx-sample';
    const header = document.createElement('div');
    header.className = 'hx-sample-header';
    header.textContent = t(side === 'input' ? 'Input #{0}' : 'Output #{0}', number);
    addCopyButton(code, header);
    block.append(header, pre);
    const input = samples.get(number);
    if (side === 'input') samples.set(number, block);
    else if (input && input.parentElement === block.parentElement) {
      const pair = document.createElement('div');
      pair.className = 'hx-sample-pair';
      input.replaceWith(pair);
      pair.append(input, block);
      samples.delete(number);
    }
  }
}

function prepareCallouts(root: HTMLElement) {
  for (const callout of root.querySelectorAll('.md-block')) {
    const title = callout.querySelector(':scope > .md-block-title');
    const body = callout.querySelector<HTMLElement>(':scope > .md-block-body');
    if (!title || !body) continue;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.className = callout.className;
    details.open = body.style.display !== 'none';
    body.style.removeProperty('display');
    title.querySelector('.toggle-btn')?.remove();
    summary.append(...title.childNodes);
    details.append(summary, body);
    callout.replaceWith(details);
  }
}

export function ProblemStatement({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = ref.current!;
    // Only the server-rendered, sanitized statement enters this container.
    root.innerHTML = html;
    root.querySelectorAll('a.heading-anchor').forEach((anchor) => anchor.remove());
    prepareCodeBlocks(root);
    prepareCallouts(root);
  }, [html]);
  return <div ref={ref} className="hx-markdown hx-statement-content" />;
}
