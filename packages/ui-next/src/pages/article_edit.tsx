import { useEffect, useState } from 'react';
import { type ArticleContent, ArticleForm, ReviewNote } from '../components/article';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { usePageData } from '../context/page-data';
import { useDocumentTitle } from '../hooks/use-document-title';

interface EditorArgs {
  article: ArticleContent | null;
  categories: string[];
  fullPid?: string;
}

function Editor({ article, categories, fullPid }: EditorArgs) {
  const query = new URLSearchParams(window.location.search);
  const [pid, setPid] = useState(article?.pid ?? query.get('pid') ?? '');
  const [category, setCategory] = useState(article?.category || query.get('category') || categories[0]);
  const [hidden, setHidden] = useState(!!article?.hidden);
  const [full, setFull] = useState(fullPid);
  const solution = category === '题解' && !!pid.trim();
  const atLimit = solution && pid === full;
  const [text, setText] = useState(article?.body || '');
  const [preview, setPreview] = useState(text);
  useEffect(() => {
    const timer = window.setTimeout(() => setPreview(text), 300);
    return () => window.clearTimeout(timer);
  }, [text]);
  const title = article ? '编辑文章' : '写文章';
  useDocumentTitle(title);
  return (
    <section className="hx-card hx-articles hx-article-pad">
      <ArticleForm article={article || undefined} editor onLimit={() => setFull(pid)} className="hx-article-editor">
        <div className="hx-article-between">
          <h1>{title}</h1>
          <Link to="article_main" query={{ view: 'mine' }}>我的文章</Link>
        </div>
        <ReviewNote note={article?.note} />
        {article?.state === 'published' && <blockquote className="hx-blockquote">保存后文章会暂时下架，重新通过审核后公开。</blockquote>}
        <div className="hx-article-editor-head">
          <label className="hx-field">
            标题<input className="hx-input" name="title" defaultValue={article?.title} placeholder="文章标题" required maxLength={100} />
          </label>
          <label className="hx-field">
            分类
            <select className="hx-select" name="category" value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="hx-field">
            关联题目（选填）
            <input
              className="hx-input"
              name="pid"
              value={pid}
              onChange={(event) => setPid(event.target.value)}
              placeholder="主题库编号，如 P1001"
              maxLength={64} />
          </label>
        </div>
        <div className="hx-article-actions">
          <label className="hx-field">审核后可见性
            <select
              className="hx-select"
              name="visibility"
              onChange={(event) => setHidden(event.target.value === 'hidden')}
              defaultValue={article?.hidden ? 'hidden' : 'public'}>
              <option value="public">公开</option><option value="hidden">隐藏</option>
            </select>
          </label>
          <label className="hx-field">全站推荐
            <select className="hx-select" name="autoLevel" disabled={hidden} defaultValue={article?.autoLevel || ''}>
              <option value="">不申请</option>
              {[1, 2, 3].map((n) => <option key={n} value={n}>审核通过后自动申请 {n} 级推荐</option>)}
            </select>
          </label>
        </div>
        <div className="hx-sl-editor-split">
          <div className="hx-sl-editor-pane">
            <label className="hx-sl-editor-bar" htmlFor="article-body">Markdown</label>
            <textarea
              id="article-body"
              className="hx-sl-editor-textarea"
              name="content"
              required
              maxLength={65535}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="开始写作，支持 Markdown 和 LaTeX…"
            />
          </div>
          <div className="hx-sl-editor-pane">
            <div className="hx-sl-editor-bar">预览</div>
            <div className="hx-sl-editor-preview-body"><Markdown preview placeholder="在这里预览文章">{preview}</Markdown></div>
          </div>
        </div>
        <div className="hx-article-between">
          <span className="hx-muted">{text.length} / 65535</span>
          <div className="hx-article-actions">
            {atLimit && <span>投稿已满，可单独申请全站推荐，不进入本题题解列表。</span>}
            <button name="intent" value="draft" className="hx-btn hx-btn--ghost">{solution ? '保存题解' : '保存文章'}</button>
            {atLimit ? (
              <button name="intent" value="site" disabled={hidden} className="hx-btn">仅申请全站推荐</button>
            ) : <button name="intent" value="submit" className="hx-btn">提交审核</button>}
          </div>
        </div>
      </ArticleForm>
    </section>
  );
}

export default function ArticleEdit() {
  const args = usePageData().args as unknown as EditorArgs;
  return <Editor key={args.article?.id || 'create'} {...args} />;
}
