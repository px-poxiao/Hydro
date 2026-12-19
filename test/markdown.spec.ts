import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderMarkdown } from '../packages/ui-default/backendlib/renderMarkdown';

test('Markdown uses the same renderer for blocks and inline text without sharing their cache entries', async () => {
    const text = '**正文** $x^2$';
    const pending = renderMarkdown(text);
    assert.equal(renderMarkdown(text), pending);
    const block = await pending;
    assert.match(block, /^<p><strong>正文<\/strong>/);
    assert.match(block, /class="katex"/);
    const inline = await renderMarkdown(text, true);
    assert.match(inline, /^<strong>正文<\/strong>/);
    assert.doesNotMatch(inline, /<p>/);
    assert.equal(await renderMarkdown(text), block);
    assert.match(await renderMarkdown('**修改后**'), /<strong>修改后<\/strong>/);
});

test('Markdown headings, highlighted code, disclosures and HTML filtering', async () => {
    const html = await renderMarkdown([
        '## 标题', '~~~cpp\nint a;\n~~~', ':::info\n内容\n:::',
        '<script>bad()</script>', '<img src="a" onerror="bad()">',
    ].join('\n\n'));
    assert.match(html, /<h2 id="标题">标题<\/h2>/);
    assert.match(html, /class="shiki /);
    assert.match(html, /<details class="md-block info">/);
    assert.doesNotMatch(html, /heading-anchor|heading-pin-icon|<script|onerror/);
});

test('KaTeX uses the UI stylesheet sizing classes for subscripts and superscripts', async () => {
    const html = await renderMarkdown('$a_1, a_n, x^2, a_{i_j}$');
    assert.match(html, /katex-sizing reset-size6 size3/);
    assert.match(html, /katex-sizing reset-size3 size1/);
});
