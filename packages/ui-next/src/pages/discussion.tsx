import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { DiscussionIcon, EditIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Avatar, Empty, Pagination } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData, useUiHints } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { UserDoc } from '../types/hydro';
import { formatDateTime } from '../utils/contest';
import { rootUserClass } from '../utils/user';

const boards = ['讨论版', '主题讨论', '文章讨论'];
const node = (name: string) => ({ type: 'node', name });

interface Post {
  docId: string;
  serial?: number;
  parentType: number;
  parentId: string | number;
  owner: number;
  title: string;
  content: string;
  updateAt: string;
  views: number;
  nReply: number;
  pin: boolean;
  pinWeight?: number;
  highlight: boolean;
  lock?: boolean;
  articleId?: number;
}
interface Reply {
  _id: string;
  owner: number;
  content: string;
  reply?: Reply[];
}
interface Reference {
  id: number;
  title: string;
  author: UserDoc;
}
interface DiscussionData {
  type?: string;
  name?: string;
  vnode: { title?: string };
  vndict: Record<number, Record<string, { title: string }>>;
  ddocs: Post[];
  ddoc: Post;
  drdocs: Reply[];
  udict: Record<number, UserDoc>;
  articleRef?: Reference;
  page: number;
  pcount: number;
  dpcount: number;
}

function Person({ user }: { user?: UserDoc }) {
  if (!user) return <span>未知用户</span>;
  return (
    <Link to="user_detail" params={{ uid: user._id }} className={`hx-article-author${rootUserClass(user)}`}>
      <Avatar user={user} size={22} /><UserName user={user} />
    </Link>
  );
}

function Board({ name }: { name: string }) {
  return <span className="hx-board" data-board={name}>{name}</span>;
}

function BoardList({ data }: { data: DiscussionData }) {
  const { type, name, vnode, vndict, ddocs, page, dpcount, udict } = data;
  const hints = useUiHints();
  const selected = type && name ? { type, name } : undefined;
  const active = selected ? vnode.title || name : '全部类型';
  const title = selected ? active || '讨论区' : '讨论区';
  useDocumentTitle(title);
  return (
    <div className="hx-articles hx-discussion-grid">
      <nav className="hx-card hx-boards" aria-label="讨论类型">
        <Link to="discussion_main" className={!selected ? 'active' : ''}><DiscussionIcon className="hx-icon-sm" />全部类型</Link>
        {boards.map((board) => (
          <Link key={board} to="discussion_node" params={node(board)} className={type === 'node' && name === board ? 'active' : ''}>
            <Board name={board} />
          </Link>
        ))}
      </nav>
      <section className="hx-card">
        <header className="hx-article-between hx-article-pad">
          <h1>{title}</h1>
          {(hints?.canDiscuss || !hints?.isLoggedIn) && (
            <Link
              className="hx-btn hx-btn--primary"
              to={hints?.isLoggedIn ? 'discussion_create' : 'user_login'}
              params={hints?.isLoggedIn ? selected || node(boards[0]) : undefined}>
              <EditIcon className="hx-icon-sm" />{hints?.isLoggedIn ? '发起讨论' : '登录后发帖'}
            </Link>
          )}
        </header>
        {!ddocs.length && <Empty>这里还没有讨论</Empty>}
        {ddocs.map((post) => (
          <article className="hx-article-row" key={post.docId}>
            <div className="hx-article-row-main">
              <div className="hx-article-titleline">
                {post.pin && <span className="hx-article-label recommended">置顶</span>}
                {post.highlight && <span className="hx-article-label pending">精选</span>}
                <Link to="discussion_detail" params={{ did: post.docId }}>{post.title}</Link>
              </div>
              <div className="hx-article-meta">
                <Person user={udict[post.owner]} />
                {post.serial && <span>#{post.serial}</span>}
                <Board name={vndict[post.parentType]?.[post.parentId]?.title || '其他讨论'} />
                {post.articleId && <span>专栏 #{post.articleId}</span>}
                <time>{formatDateTime(post.updateAt)}</time>
              </div>
            </div>
            <div className="hx-article-stats">
              <span>{post.views} 浏览</span>
              <span title="回复"><DiscussionIcon className="hx-icon-sm" />{post.nReply}</span>
            </div>
          </article>
        ))}
        <Pagination current={page} total={dpcount} to={selected ? 'discussion_node' : 'discussion_main'} params={selected} />
      </section>
    </div>
  );
}

function DiscussionForm({ action, children, redirect }: { action: string, children: ReactNode, redirect?: string }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    if (data.has('articleId') && !String(data.get('title')).trim()) {
      data.set('title', `关于专栏 #${data.get('articleId')} 的讨论`);
    }
    // eslint-disable-next-line no-alert
    if (data.get('operation') === 'delete' && !window.confirm('确认删除这篇讨论和所有回复？')) return;
    setError('');
    setBusy(true);
    try {
      const response = await fetch(action, { method: 'POST', body: data, headers: { Accept: 'application/json' }, redirect: 'error' });
      const result = await response.json();
      if (!response.ok || result.error) {
        const field = result.error?.params?.[0];
        if (field === 'articleId') setError('请填写已公开的专栏文章编号。');
        else if (field === 'title') setError('请检查标题是否有效。');
        else if (field === 'content') setError('请检查正文是否为空或过长。');
        else setError(result.error?.message ? t(result.error.message, ...(result.error.params || [])) : '提交失败，请重试。');
      } else if (redirect || result.did) {
        window.location.assign(redirect || result.url);
      } else setError('提交未确认，请检查登录状态。');
    } catch {
      setError('无法确认提交结果，请检查网络。');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} method="post" action={action}>
      <fieldset className="hx-article-fields hx-article-stack" disabled={busy}>{children}</fieldset>
      {error && <p role="alert" className="hx-article-error">{error}</p>}
    </form>
  );
}

function ArticleInfo({ info }: { info: Reference }) {
  return (
    <div className="hx-article-meta hx-discussion-ref">
      <Link to="article_detail" params={{ aid: info.id }}>专栏 #{info.id} · {info.title}</Link>
      <Link to="user_detail" params={{ uid: info.author._id }} className={rootUserClass(info.author)}>
        <UserName user={info.author} />
      </Link>UID {info.author._id}
    </div>
  );
}

function Editor({ data }: { data: DiscussionData }) {
  const { type, name, vnode, ddoc } = data;
  const hints = useUiHints();
  const title = ddoc ? '编辑讨论' : '发起讨论';
  const build = useBuildUrl();
  const [board, setBoard] = useState(name || boards[0]);
  const [aid, setAid] = useState(() => new URLSearchParams(window.location.search).get('articleId') || '');
  const [info, setInfo] = useState<Reference | null>();
  const [text, setText] = useState(ddoc?.content || '');
  const [preview, setPreview] = useState(text);
  const standard = !ddoc && type === 'node' && boards.includes(board);
  const reference = standard && board === '文章讨论';
  useDocumentTitle(title);
  useEffect(() => {
    const timer = window.setTimeout(() => setPreview(text), 300);
    return () => window.clearTimeout(timer);
  }, [text]);
  useEffect(() => {
    if (!reference || !/^[1-9]\d*$/.test(aid)) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(build('article_reference', { aid }), { signal: controller.signal, headers: { Accept: 'application/json' } });
        const result = await res.json();
        if (!controller.signal.aborted) setInfo(res.ok && result.author ? result : null);
      } catch {
        if (!controller.signal.aborted) setInfo(null);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [reference, aid, build]);
  return (
    <section className="hx-card hx-articles hx-article-pad">
      <DiscussionForm action={ddoc ? build('discussion_edit', { did: ddoc.docId }) : build('discussion_create', { type, name: board })}>
        <div className="hx-article-between">
          <h1>{title}</h1>
          {ddoc ? <Link to="discussion_detail" params={{ did: ddoc.docId }}>返回原帖</Link> : <Link to="discussion_main">返回讨论区</Link>}
        </div>
        {ddoc ? <input type="hidden" name="operation" value="update" /> : standard ? (
          <div className="hx-article-categories">
            {boards.map((item) => (
              <button
                type="button"
                aria-pressed={item === board}
                key={item}
                className={item === board ? 'active' : ''}
                onClick={() => setBoard(item)}>
                <Board name={item} />
              </button>
            ))}
          </div>
        ) : <Board name={vnode.title || board} />}
        {reference && (
          <>
            <label className="hx-field">
              专栏文章编号
              <input
                className="hx-input"
                inputMode="numeric"
                required
                name="articleId"
                pattern="[1-9][0-9]*"
                placeholder="例如 1"
                value={aid}
                onChange={(event) => { setInfo(undefined); setAid(event.target.value); }} />
            </label>
            {info && info.id === Number(aid) && <ArticleInfo info={info} />}
            {info === null && <p className="hx-article-error">无法读取文章，请确认编号正确且文章已公开。</p>}
          </>
        )}
        <label className="hx-field">
          {reference ? '标题（选填）' : board === '主题讨论' ? '主题' : '标题'}
          <input
            className="hx-input"
            name="title"
            defaultValue={ddoc?.title}
            required={!reference}
            maxLength={100}
            placeholder="用一句话概括讨论内容" />
        </label>
        <div className="hx-sl-editor-split">
          <div className="hx-sl-editor-pane">
            <label className="hx-sl-editor-bar" htmlFor="discussion-content">Markdown</label>
            <textarea
              id="discussion-content"
              name="content"
              required
              maxLength={65535}
              className="hx-sl-editor-textarea"
              placeholder="写下你的想法，支持 Markdown 和 LaTeX…"
              value={text}
              onChange={(event) => setText(event.target.value)} />
          </div>
          <div className="hx-sl-editor-pane">
            <div className="hx-sl-editor-bar">预览</div>
            <div className="hx-sl-editor-preview-body"><Markdown preview placeholder="在这里预览讨论内容">{preview}</Markdown></div>
          </div>
        </div>
        <div className="hx-article-between">
          <div className="hx-article-actions">
            {hints?.canPinDiscussion && <label><input type="checkbox" name="pin" value="1" defaultChecked={ddoc?.pin} /> 置顶
              <input className="hx-input" type="number" min={1} max={999999} aria-label="置顶量" name="pinWeight" defaultValue={ddoc?.pinWeight || 1} />
            </label>}
            {hints?.canHighlightDiscussion && (
              <label><input type="checkbox" name="highlight" value="1" defaultChecked={ddoc?.highlight} /> 精选</label>
            )}
          </div>
          <button className="hx-btn hx-btn--primary" disabled={reference && info?.id !== Number(aid)}>
            {ddoc ? '保存修改' : '发布讨论'}
          </button>
        </div>
      </DiscussionForm>
    </section>
  );
}

function ReplyForm({ action, parent }: { action: string, parent?: string }) {
  return (
    <DiscussionForm action={action} redirect={parent ? window.location.href : action}>
      <input type="hidden" name="operation" value={parent ? 'tail_reply' : 'reply'} />
      {parent && <input type="hidden" name="drid" value={parent} />}
      <textarea name="content" className="hx-textarea" required maxLength={65535} rows={parent ? 2 : 4} placeholder="写下回复，支持 Markdown" />
      <button className="hx-btn hx-btn--sm">发送回复</button>
    </DiscussionForm>
  );
}

function Detail({ data }: { data: DiscussionData }) {
  const { ddoc: post, drdocs, udict, articleRef, vnode, page, pcount } = data;
  const hints = useUiHints();
  const build = useBuildUrl();
  const params = { did: post.docId };
  const action = build('discussion_detail', params);
  const [answer, setAnswer] = useState<string>();
  useDocumentTitle(post.title);
  return (
    <div className="hx-page hx-articles">
      <article className="hx-card hx-article-pad">
        <div className="hx-article-between">
          <div className="hx-article-meta">
            <Link to="discussion_main">讨论区</Link> /
            <Link to="discussion_node" params={{ type: data.type, name: post.parentId }}>
              <Board name={vnode.title || '其他讨论'} />
            </Link>
            {post.serial && <span>#{post.serial}</span>}
          </div>
          <div className="hx-article-actions">
            {hints?.canEditDiscussion && <Link to="discussion_edit" params={params}>编辑讨论</Link>}
            {hints?.canDeleteDiscussion && (
              <DiscussionForm action={build('discussion_edit', params)} redirect={build('discussion_main')}>
                <input type="hidden" name="operation" value="delete" />
                <button className="hx-link-btn hx-link-btn--danger">删除讨论</button>
              </DiscussionForm>
            )}
            {hints?.canLockDiscussion && (
              <DiscussionForm action={action} redirect={action}>
                <input type="hidden" name="operation" value="set_lock" />
                <input type="hidden" name="lock" value={post.lock ? 'false' : 'true'} />
                <button className="hx-btn hx-btn--ghost hx-btn--sm">{post.lock ? '允许回复' : '锁定讨论'}</button>
              </DiscussionForm>
            )}
          </div>
        </div>
        <h1 className="hx-article-title">
          {post.pin && <span className="hx-article-label recommended">📌 置顶</span>} {post.title}
        </h1>
        <div className="hx-article-meta">
          <Person user={udict[post.owner]} />
          <time>最近活动 {formatDateTime(post.updateAt)}</time>
          <span>{post.views} 浏览</span>
        </div>
        {post.articleId && (articleRef ? <ArticleInfo info={articleRef} /> : <p className="hx-muted">关联文章暂不可见</p>)}
        <Markdown className="hx-article-body">{post.content}</Markdown>
      </article>
      <section className="hx-card hx-article-pad">
        <h2 className="hx-block-title">回复 · {post.nReply}</h2>
        {post.lock && <p className="hx-muted">讨论已锁定</p>}
        {hints?.canReply ? <ReplyForm action={action} />
          : !hints?.isLoggedIn && <Link to="user_login">登录后回复</Link>}
        {drdocs.map((reply) => (
          <div key={reply._id} className="hx-article-reply" id={reply._id}>
            <div className="hx-article-meta">
              <Person user={udict[reply.owner]} />
              {hints?.canReply && (
                <button
                  className="hx-link-btn hx-answer-toggle"
                  aria-expanded={answer === reply._id}
                  onClick={() => setAnswer(answer === reply._id ? undefined : reply._id)}>
                  {answer === reply._id ? '取消回复' : '回复'}
                </button>
              )}
              {reply.owner === post.owner && <span className="hx-article-label pending">楼主</span>}
            </div>
            <Markdown>{reply.content}</Markdown>
            {reply.reply?.map((child) => (
              <div key={child._id} id={child._id} className="hx-discussion-ref">
                <Person user={udict[child.owner]} />
                <Markdown>{child.content}</Markdown>
              </div>
            ))}
            {answer === reply._id && <ReplyForm action={action} parent={reply._id} />}
          </div>
        ))}
        <Pagination current={page} total={pcount} to="discussion_detail" params={params} />
      </section>
    </div>
  );
}

export default function Discussion() {
  const { template, args, url } = usePageData();
  const data = args as unknown as DiscussionData;
  if (template === 'discussion_create.html' || template === 'discussion_edit.html') return <Editor data={data} key={url} />;
  if (template === 'discussion_detail.html') return <Detail data={data} key={data.ddoc.docId} />;
  return <BoardList data={data} />;
}
