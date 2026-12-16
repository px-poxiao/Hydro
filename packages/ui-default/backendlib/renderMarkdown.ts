import { load } from 'cheerio';
import { LRUCache } from 'lru-cache';
import markdown from './markdown';
import { ensureTag } from './markdown-it-xss';

const cache = new LRUCache<string, string>({
  max: 1024,
  maxSize: 16 * 1024 * 1024,
  sizeCalculation: (html, key) => (html.length + key.length) * 2,
});
const pending = new Map<string, Promise<string>>();

function formatHtml(html: string, inline: boolean) {
  if (!inline && !html.includes('heading-anchor') && !html.includes('md-block') && !html.includes('@<a ')) return html;
  const $ = load(html, {}, false);
  $('a.heading-anchor').remove();
  if (inline) {
    $(':not(a,span,strong,em,del,code,sub,sup,img,br,b,i,kbd,mark)').each((_, el) => {
      $(el).replaceWith($(el).contents());
    });
    return $.html();
  }
  // Keep native disclosure controls usable in templates and raw HTML responses.
  $('.md-block').each((_, el) => {
    const title = $(el).children('.md-block-title');
    const body = $(el).children('.md-block-body');
    if (!title.length || !body.length) return;
    const details = $('<details>').attr('class', $(el).attr('class'));
    if (body.css('display') !== 'none') details.attr('open', '');
    body.css('display', '');
    title.find('.toggle-btn').remove();
    $(el).replaceWith(details.append($('<summary>').append(title.contents()), body));
  });
  // Luogu parses Hydro's @[pdf](...) directives as an @ followed by a link.
  $('a[href]').each((_, el) => {
    const prev = el.prev;
    if (prev?.type !== 'text' || !prev.data.endsWith('@')) return;
    const service = $(el).text();
    if (!/^(?:pdf|video|youtube|bilibili|url|msoffice|youku|vimeo|vine|prezi)$/i.test(service)) return;
    const href = $(el).attr('href');
    if (!href || /[()\s]/.test(href)) return;
    prev.data = prev.data.slice(0, -1);
    $(el).replaceWith(ensureTag(markdown.renderInline(`@[${service}](${href})`)));
  });
  return $.html();
}

async function render(source: string, inline: boolean, key: string): Promise<string> {
  try {
    const luogu = await import('@luogu-saver-next/markdown-renderer');
    const html = formatHtml(await luogu.renderMarkdown(source), inline);
    cache.set(key, html);
    return html;
  } catch (error) {
    console.warn('Markdown rendering failed, using Hydro', error);
    return ensureTag(inline ? markdown.renderInline(source) : markdown.render(source));
  } finally {
    pending.delete(key);
  }
}

export function renderMarkdown(text: string, inline = false): Promise<string> {
  if (!text) return Promise.resolve('');
  const source = String(text);
  const key = (inline ? 'inline:' : 'block:') + source;
  const cached = cache.get(key);
  if (cached !== undefined) return Promise.resolve(cached);
  if (!pending.has(key)) pending.set(key, render(source, inline, key));
  return pending.get(key)!;
}
