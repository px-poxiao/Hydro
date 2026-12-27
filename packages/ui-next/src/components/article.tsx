import { type FormEvent, type ReactNode, useState } from 'react';
import { useBuildUrl } from '../hooks/use-build-url';
import { t } from '../i18n';
import type { UserDoc } from '../types/hydro';
import { rootUserClass } from '../utils/user';
import { Link } from './link';
import { Avatar } from './ui';
import { UserName } from './user-name';

export interface Article {
  id: number;
  title: string;
  category: string;
  owner: number;
  pid: string;
  updated: string;
  recommended: boolean;
  hidden?: boolean;
  score?: number;
  likes: number;
  comments: number;
  state: 'draft' | 'pending' | 'returned' | 'published';
}

export interface ArticleContent extends Article {
  body: string;
  revision: number;
  autoLevel?: number;
  base?: number;
  recommendLevel?: number;
  ticketId?: string;
  canApply?: boolean;
  note: string;
  liked: boolean;
  starred: boolean;
}

export function ArticleStatus({ article }: { article: Article }) {
  const labels = { draft: '草稿', pending: '待审核', returned: '退回修改', published: '已发布' };
  if (article.hidden && article.state === 'published') return <span className="hx-article-label">已隐藏</span>;
  if (article.recommended) return <span className="hx-article-label recommended">全站推荐</span>;
  if (article.state === 'published') return null;
  return <span className={`hx-article-label ${article.state}`}>{labels[article.state]}</span>;
}

export function Author({ user }: { user: UserDoc }) {
  return (
    <Link className={`hx-article-author${rootUserClass(user)}`} to="article_main" query={{ owner: user._id }}>
      <Avatar user={user} size={22} /><UserName user={user} />
    </Link>
  );
}

export function ArticleForm({ article, children, editor, ticket, stay, onLimit, className = '' }: {
  article?: ArticleContent;
  children: ReactNode;
  editor?: boolean;
  stay?: boolean;
  onLimit?: () => void;
  ticket?: boolean;
  className?: string;
}) {
  const build = useBuildUrl();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const route = editor ? (article ? 'article_edit' : 'article_create') : 'article_detail';
  const action = ticket ? build('ticket_create') : build(route, article ? { aid: article.id } : {});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    // eslint-disable-next-line no-alert
    if (data.get('action') === 'delete' && !window.confirm('确认删除这篇文章？')) return;
    // eslint-disable-next-line no-alert
    if (data.get('action') === 'deleteComment' && !window.confirm('确认删除这条评论？')) return;
    setError('');
    setBusy(true);
    try {
      const response = await fetch(action, { method: 'POST', headers: { Accept: 'application/json' }, body: data, redirect: 'error' });
      const result = await response.json();
      if (result.error || !response.ok) {
        const field = result.error?.params?.[0];
        if (field === 'solutionLimit') onLimit?.();
        if (field === 'commentId') setError('评论已删除或已超过三分钟的删除期限。');
        else if (field === 'autoLevel') setError('隐藏文章不能申请全站推荐，请调整可见性或取消申请。');
        else if (field === 'solutionLimit') setError('本题投稿名额已满，请先保存题解，或改为仅申请全站推荐。');
        else if (field === 'solutionBusy') setError('正在处理同题的其他投稿，请稍后再试。');
        else if (field === 'duplicateArticle') setError('这篇文章已有待处理的申请，刷新后可查看工单。');
        else if (field === 'articleState' || field === 'articleId') setError('文章状态已变化，请刷新后重试。');
        else if (ticket && field === 'content') setError('请填写申请理由。');
        else if (field === 'pid') setError('请输入主题库中存在且公开的题目编号。');
        else if (field === 'revision') setError('文章已更新，请保留你的修改并刷新后重试。');
        else if (field === 'content') setError('请填写正文、评论或退回意见，内容不能全为空格。');
        else setError(result.error?.message ? t(result.error.message, ...(result.error.params || [])) : '操作失败，请重试。');
        return;
      }
      if (stay) {
        window.location.reload();
        return;
      }
      const destination = ticket ? result.url : data.get('action') === 'delete' ? build('article_main')
        : result.id && build('article_detail', { aid: result.id });
      if (!destination || destination === '#') setError('请检查登录状态和权限后再试。');
      else window.location.assign(destination);
    } catch {
      setError('操作结果未确认，请检查网络后重试。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form action={action} method="post" onSubmit={submit}>
      {article && <input type="hidden" name="revision" value={article.revision} />}
      <fieldset disabled={busy} className={`hx-article-fields ${className}`}>{children}</fieldset>
      {error && <p role="alert" className="hx-article-error">{error}</p>}
    </form>
  );
}

export function ReviewNote({ note }: { note?: string }) {
  const [open, setOpen] = useState(false);
  if (!note) return null;
  return (
    <div className="hx-review-note">
      <button type="button" className="hx-link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>ⓘ 退回意见</button>
      <p hidden={!open}>{note}</p>
    </div>
  );
}

export function ReviewActions({ article, template = '', stay }: { article: ArticleContent, template?: string, stay?: boolean }) {
  const [note, setNote] = useState<string>();
  return (
    <ArticleForm article={article} stay={stay} className="hx-article-stack">
      <textarea
        className="hx-textarea"
        name="content"
        rows={2}
        maxLength={1000}
        placeholder="退回意见（选填）"
        value={note ?? template}
        onChange={(event) => setNote(event.target.value)} />
      <div className="hx-article-actions">
        <button name="action" value="return" className="hx-btn hx-btn--ghost hx-btn--sm">退回修改</button>
        <button name="action" value="approve" className="hx-btn hx-btn--sm">审核通过</button>
      </div>
    </ArticleForm>
  );
}
