import { useMemo, useState } from 'react';
import { type Article, type ArticleContent, ArticleStatus, Author, ReviewActions } from '../components/article';
import {
  ChevronDownIcon, ThumbUpIcon,
} from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { SolutionEditor } from '../components/solution-editor';
import { Pagination } from '../components/ui';
import { usePageData, useUserContext } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type {
  Pdoc, UiHints, UserDoc,
} from '../types/hydro';
import { formatDateTime, objectIdDate } from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface SolutionReply {
  _id: string;
  owner: number;
  content: string;
}

interface SolutionDoc {
  _id: string;
  owner: number;
  vote?: number;
  content?: string;
  reply?: SolutionReply[];
}

interface ProblemSolutionArgs {
  pdoc: Pdoc;
  psdocs?: SolutionDoc[];
  pcount?: number;
  pscount?: number;
  columns?: {
    approved: number;
    submitted: number;
    pending: number;
    maxApproved: number;
    maxSubmitted: number;
    admin: boolean;
    posts: Article[];
    pendingPosts: ArticleContent[];
    authors: Record<number, UserDoc>;
  };
  page?: number;
  sid?: string;
  udict?: Record<string, UserDoc>;
  pssdict?: Record<string, { vote?: number }>;
  uiHints?: UiHints;
}

function solutionTitle(solution: SolutionDoc, index: number): string {
  const content = (solution.content || '').replace(/\r/g, '').trim();
  const line = content.split('\n').map((item) => item.trim()).find(Boolean) || '';
  if (!line || line.startsWith('```')) return t('Solution #{0}', index + 1);
  const cleaned = line
    .replace(/^#{1,6}\s*/, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~>]/g, '')
    .trim();
  return cleaned.slice(0, 80) || t('Solution #{0}', index + 1);
}

function VotePill({ solution, canVote, active, action }: {
  solution: SolutionDoc;
  canVote: boolean;
  active?: boolean;
  action: string;
}) {
  const count = Math.max(0, solution.vote || 0);
  if (!canVote) {
    return (
      <span className="hx-sl-like">
        <ThumbUpIcon className="hx-icon-sm" />{count}
      </span>
    );
  }
  return (
    <form method="post" action={action} className="hx-sl-like-form">
      <input type="hidden" name="operation" value="upvote" />
      <input type="hidden" name="psid" value={solution._id} />
      <button type="submit" className={`hx-sl-like${active ? ' is-active' : ''}`} title={t('Upvote')}>
        <ThumbUpIcon className="hx-icon-sm" />{count}
      </button>
    </form>
  );
}

function PendingReview({ post, author, template }: { post: ArticleContent, author: UserDoc, template: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{post.title} · {author.uname}</summary>
      <ReviewActions article={post} template={template} stay />
      {open && <Markdown>{post.body}</Markdown>}
    </details>
  );
}

export default function ProblemSolution() {
  const args = usePageData().args as unknown as ProblemSolutionArgs;
  const {
    pdoc, psdocs = [], pcount = 1, pscount = 0, page = 1, sid,
    udict = {}, pssdict = {}, uiHints,
  } = args;
  const user = useUserContext() as any;
  const hints = uiHints?.solution;
  const buildUrl = useBuildUrl();
  const pid = String(pdoc.pid || pdoc.docId);
  const action = buildUrl('problem_solution', { pid });
  const { columns } = args;
  const [limitError, setLimitError] = useState('');
  const [template, setTemplate] = useState(() => localStorage.getItem('review-template') || '');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const entries = useMemo(() => psdocs.map((solution, index) => ({
    solution,
    title: solutionTitle(solution, index),
  })), [psdocs]);

  const currentEntry = sid
    ? entries.find((entry) => String(entry.solution._id) === String(sid)) || entries[0]
    : null;
  const isDetail = !!sid;
  const isCreating = !isDetail && editorOpen;
  const pageTitle = isDetail
    ? (currentEntry?.title || t('Solutions'))
    : isCreating ? `${t('Create Solution')} · ${pid}` : t('Solutions');

  useDocumentTitle(`${pageTitle} - ${pdoc.title}`);

  const visibleEntries = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return entries;
    return entries.filter(({ solution, title }) => {
      const udoc = udict[solution.owner];
      const author = (udoc?.displayName || udoc?.uname || '').toLowerCase();
      return title.toLowerCase().includes(keyword) || author.includes(keyword);
    });
  }, [entries, search, udict]);

  const visiblePosts = columns?.posts.filter((post) => {
    const author = columns.authors[post.owner];
    return [post.title, author.displayName, author.uname].some((v) => v?.toLowerCase().includes(search.trim().toLowerCase()));
  });
  const full = columns && (columns.approved >= columns.maxApproved || columns.submitted >= columns.maxSubmitted);
  const toggleCollapsed = (id: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const canManage = (solution: SolutionDoc) => {
    if (hints?.canDelete) return true;
    return !!hints?.canDeleteSelf && solution.owner === user?._id;
  };

  const canEdit = (solution: SolutionDoc) => {
    if (hints?.canEdit) return true;
    return !!hints?.canEditSelf && solution.owner === user?._id;
  };

  const authorName = (solution: SolutionDoc) => {
    const udoc = udict[solution.owner];
    return udoc ? (udoc.displayName || udoc.uname) : `#${solution.owner}`;
  };

  return (
    <div className="hx-page hx-solution-page">
      <section className="hx-card hx-sl-head">
        <div className="hx-sl-head-main">
          <h1 className="hx-sl-title">
            {isDetail || isCreating ? pageTitle : `${t('Solutions')} · ${pid}`}
          </h1>
          {!isDetail && !isCreating ? <span className="hx-sl-count">{t('Total {0} solutions', pscount + (columns?.posts.length || 0))}</span> : null}
        </div>
        <div className="hx-sl-actions">
          {isCreating ? (
            <button
              type="button"
              className="hx-btn hx-btn--ghost hx-btn--sm"
              onClick={() => setEditorOpen(false)}
            >
              {t('Back to solutions')}
            </button>
          ) : isDetail ? (
            <Link to="problem_solution" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--sm">
              {t('Back to solution list')}
            </Link>
          ) : (
            <>
              <input
                className="hx-sl-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('Search articles / authors')}
              />
              {hints?.canCreate && columns ? (
                <Link to="article_create" query={{ pid, category: '题解' }} className="hx-btn hx-btn--primary hx-btn--sm">
                  {full ? '保存题解' : '写题解'}
                </Link>
              ) : hints?.canCreate ? (
                <button
                  type="button"
                  className="hx-btn hx-btn--ghost hx-btn--sm"
                  onClick={() => {
                    setEditingId(null);
                    setEditorOpen((value) => !value);
                  }}
                >
                  {t('Create Solution')}
                </button>
              ) : null}
              <Link to="problem_detail" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--sm">
                {t('Back to problem')}
              </Link>
            </>
          )}
        </div>
      </section>

      {columns && (
        <section className="hx-card hx-article-pad hx-articles hx-article-stack">
          <div className="hx-article-meta">
            <strong>题解审核</strong>
            <span>已通过 {columns.approved} / {columns.maxApproved}</span>
            <span>已投稿 {columns.submitted} / {columns.maxSubmitted}</span>
            <span>待审核 {columns.pending}</span>
          </div>
          {full && <p className="hx-muted">本题投稿名额已满，仍可保存题解或单独申请全站推荐。</p>}
          {columns.admin && (
            <>
              <form
                className="hx-article-actions"
                method="post"
                action={buildUrl('article_solution_limits', { pid: pdoc.docId })}
                onSubmit={async (event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  try {
                    const response = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } });
                    if (response.ok && !(await response.json()).error) window.location.reload();
                    else setLimitError('未能保存，请检查上限和管理权限。');
                  } catch { setLimitError('保存结果未确认，请刷新核对。'); }
                }}>
                <label>通过上限 <input name="approved" type="number" min={0} required className="hx-input" defaultValue={columns.maxApproved} /></label>
                <label>投稿上限 <input name="submitted" type="number" min={0} required className="hx-input" defaultValue={columns.maxSubmitted} /></label>
                <button className="hx-btn hx-btn--sm">保存上限</button>
                {limitError && <span role="alert">{limitError}</span>}
              </form>
              {!!columns.pending && (
                <input
                  className="hx-input"
                  placeholder="默认退回意见（选填）"
                  value={template}
                  maxLength={1000}
                  onChange={(event) => {
                    setTemplate(event.target.value);
                    localStorage.setItem('review-template', event.target.value);
                  }} />
              )}
              {columns.pendingPosts.map((post) => (
                <PendingReview key={post.id} post={post} author={columns.authors[post.owner]} template={template} />
              ))}
            </>
          )}
          {visiblePosts?.map((post) => (
            <article key={post.id} className="hx-article-between">
              <div className="hx-article-titleline">
                <ArticleStatus article={post} />
                <Link to="article_detail" params={{ aid: post.id }}>{post.title}</Link>
              </div>
              <div className="hx-article-meta">
                <Author user={columns.authors[post.owner]} />
                <span>{post.likes} 赞 · {post.comments} 评论</span>
              </div>
            </article>
          ))}
        </section>
      )}
      {!isDetail && editorOpen && hints?.canCreate ? (
        <SolutionEditor action={action} onCancel={() => setEditorOpen(false)} />
      ) : null}

      {!isDetail && !isCreating && (pscount > 0 || !visiblePosts?.length) ? (
        <section className="hx-card hx-sl-card">
          {visibleEntries.length ? (
            <div className="hx-sl-list">
              {visibleEntries.map(({ solution, title }) => {
                const own = solution.owner === user?._id;
                const isOpen = !collapsed.has(solution._id);
                const likes = Math.max(0, solution.vote || 0);
                return (
                  <div key={solution._id} className="hx-sl-item">
                    <div className="hx-sl-item-head">
                      <span className="hx-sl-item-title">{title}</span>
                      {own ? <span className="hx-sl-badge hx-sl-badge--mine">{t('My Solution')}</span> : null}
                      <span className="hx-sl-badge hx-sl-badge--public">{t('Public')}</span>
                    </div>
                    <div className="hx-sl-meta">
                      {udict[solution.owner] ? (
                        <Link
                          className={rootUserClass(udict[solution.owner])}
                          to="user_detail"
                          params={{ uid: udict[solution.owner]._id || solution.owner }}>
                          {authorName(solution)}
                        </Link>
                      ) : <span>#{solution.owner}</span>}
                      <span>{formatDateTime(objectIdDate(solution._id))}</span>
                      <span>{t('{0} likes', likes)}</span>
                      {editingId !== solution._id ? (
                        <div className="hx-sl-item-actions">
                          {canEdit(solution) ? (
                            <button
                              type="button"
                              className="hx-sl-edit"
                              onClick={() => {
                                setEditingId(solution._id);
                                setCollapsed((previous) => {
                                  if (!previous.has(solution._id)) return previous;
                                  const next = new Set(previous);
                                  next.delete(solution._id);
                                  return next;
                                });
                              }}
                            >
                              {t('Edit')}
                            </button>
                          ) : null}
                          {canManage(solution) ? (
                            <form
                              method="post"
                              action={action}
                              className="hx-sl-delete"
                              onSubmit={(event) => {
                                // eslint-disable-next-line no-alert
                                if (!window.confirm(t('Delete this solution?'))) event.preventDefault();
                              }}
                            >
                              <input type="hidden" name="operation" value="delete_solution" />
                              <input type="hidden" name="psid" value={solution._id} />
                              <button type="submit">{t('Delete')}</button>
                            </form>
                          ) : null}
                          <button
                            type="button"
                            className={`hx-sl-expand${isOpen ? ' is-open' : ''}`}
                            onClick={() => toggleCollapsed(solution._id)}
                            aria-expanded={isOpen}
                            title={isOpen ? t('Collapse') : t('Expand')}
                          >
                            <ChevronDownIcon />
                          </button>
                        </div>
                      ) : null}
                    </div>
                    {editingId === solution._id ? (
                      <SolutionEditor
                        action={action}
                        onCancel={() => setEditingId(null)}
                        initialContent={solution.content || ''}
                        operation="edit_solution"
                        psid={solution._id}
                        submitLabel={t('Save')}
                        embedded
                      />
                    ) : isOpen ? (
                      <div className="hx-sl-body">
                        {solution.content?.trim()
                          ? <Markdown>{solution.content}</Markdown>
                          : <span className="hx-sl-body-empty">{t('This solution has no content yet.')}</span>}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="hx-sl-empty">
              {search.trim()
                ? t('No solutions match your search.')
                : t('No solutions so far...')}
              {!search.trim() && hints?.canCreate
                ? ` ${t('Click "Create Solution" to write the first one.')}`
                : null}
            </div>
          )}
          {pcount > 1 ? (
            <div className="hx-sl-pagination">
              <Pagination current={page} total={pcount} to="problem_solution" params={{ pid }} />
            </div>
          ) : null}
        </section>
      ) : null}

      {isDetail && currentEntry ? (
        <section className="hx-card hx-sl-article">
          <div className="hx-sl-article-meta">
            <span className="hx-sl-article-pid">{pid}</span>
            {udict[currentEntry.solution.owner] ? (
              <Link
                className={rootUserClass(udict[currentEntry.solution.owner])}
                to="user_detail"
                params={{ uid: udict[currentEntry.solution.owner]._id || currentEntry.solution.owner }}>
                {authorName(currentEntry.solution)}
              </Link>
            ) : <span>#{currentEntry.solution.owner}</span>}
            <span>{formatDateTime(objectIdDate(currentEntry.solution._id))}</span>
            <VotePill
              solution={currentEntry.solution}
              canVote={!!hints?.canVote}
              active={pssdict[currentEntry.solution._id]?.vote === 1}
              action={action}
            />
            {canManage(currentEntry.solution) ? (
              <form
                method="post"
                action={action}
                className="hx-sl-delete"
                onSubmit={(event) => {
                  // eslint-disable-next-line no-alert
                  if (!window.confirm(t('Delete this solution?'))) event.preventDefault();
                }}
              >
                <input type="hidden" name="operation" value="delete_solution" />
                <input type="hidden" name="psid" value={currentEntry.solution._id} />
                <button type="submit">{t('Delete')}</button>
              </form>
            ) : null}
          </div>

          <div className="hx-sl-article-content">
            {currentEntry.solution.content?.trim()
              ? <Markdown>{currentEntry.solution.content}</Markdown>
              : <p className="hx-sl-body-empty">{t('This solution has no content yet.')}</p>}
          </div>

          {currentEntry.solution.reply?.length ? (
            <ul className="hx-sl-replies">
              {currentEntry.solution.reply.map((reply) => {
                const replyUser = udict[reply.owner];
                return (
                  <li key={reply._id}>
                    <div className="hx-sl-reply-head">
                      {replyUser ? (
                        <Link to="user_detail" params={{ uid: replyUser._id || reply.owner }}>{replyUser.displayName || replyUser.uname}</Link>
                      ) : <span>#{reply.owner}</span>}
                      <span>{formatDateTime(objectIdDate(reply._id))}</span>
                    </div>
                    <Markdown>{reply.content}</Markdown>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {hints?.canReply ? (
            <details className="hx-sl-reply-form">
              <summary>{t('Reply')}</summary>
              <form method="post" action={action}>
                <input type="hidden" name="operation" value="reply" />
                <input type="hidden" name="psid" value={currentEntry.solution._id} />
                <textarea name="content" className="hx-textarea" rows={3} required placeholder={t('Write a reply...')} />
                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">{t('Reply')}</button>
              </form>
            </details>
          ) : null}
        </section>
      ) : null}

      {isDetail && !currentEntry ? (
        <section className="hx-card">
          <div className="hx-sl-empty">{t('No solutions so far...')}</div>
        </section>
      ) : null}
    </div>
  );
}
