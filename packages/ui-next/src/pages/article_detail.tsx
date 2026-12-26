import { type ArticleContent, ArticleForm, ArticleStatus, Author, ReviewActions, ReviewNote } from '../components/article';
import { EditIcon, StarIcon, ThumbUpIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Pagination } from '../components/ui';
import { usePageData, useUiHints } from '../context/page-data';
import { useDocumentTitle } from '../hooks/use-document-title';
import type { UserDoc } from '../types/hydro';
import { formatDateTime } from '../utils/contest';

interface DetailArgs {
  article: ArticleContent;
  admin: boolean;
  editable: boolean;
  loggedIn: boolean;
  authors: Record<number, UserDoc>;
  page: number;
  pages: number;
  replies: { _id: string, owner: number, content: string, created: string, pinned?: boolean, canDelete: boolean }[];
}

function RecommendationLevel({ level }: { level?: number }) {
  return (
    <label className="hx-field">
      推荐等级
      <select name={level ? 'value' : 'pinAmount'} className="hx-select" defaultValue={level ?? 2}>
        {[1, 2, 3].map((n) => <option key={n} value={n}>{n} 级{level !== undefined && ` · 基础置顶量 ${10 * n}`}</option>)}
      </select>
    </label>
  );
}

function Management({ article }: { article: ArticleContent }) {
  if (article.state === 'pending') {
    return (
      <section className="hx-card hx-article-pad">
        <h2 className="hx-block-title">文章审核</h2>
        <ReviewActions article={article} />
      </section>
    );
  }
  if (article.state !== 'published') return null;
  return (
    <section className="hx-card hx-article-pad hx-article-stack">
      <h2 className="hx-block-title">推荐管理</h2>
      <ArticleForm article={article} className="hx-article-stack">
        <RecommendationLevel level={article.recommendLevel ?? 2} />
        <div className="hx-article-actions">
          <button className="hx-btn hx-btn--sm" name="action" value="recommend" disabled={article.hidden}>全站推荐</button>
          {article.recommended && <button className="hx-btn hx-btn--sm hx-btn--ghost" name="action" value="withdraw">撤销推荐</button>}
        </div>
      </ArticleForm>
      <ArticleForm article={article} className="hx-article-stack">
        <label className="hx-field">
          基础置顶量
          <input type="number" min="0" max="999999" step="0.01" name="value" required className="hx-input" defaultValue={article.base} />
        </label>
        <div className="hx-article-actions">
          <button className="hx-btn hx-btn--sm hx-btn--ghost" name="action" value="weight">保存</button>
          <button className="hx-btn hx-btn--sm hx-btn--ghost" name="action" value="increment" formNoValidate>置顶量 +1</button>
        </div>
      </ArticleForm>
      <ArticleForm article={article} className="hx-article-actions">
        <select name="value" className="hx-select" aria-label="宏流增量">
          {[100, 300, 500, 1000].map((n) => <option value={n} key={n}>+{n}</option>)}
        </select>
        <button name="action" value="boost" className="hx-btn hx-btn--sm hx-btn--ghost">给予宏流</button>
      </ArticleForm>
    </section>
  );
}

export default function ArticleDetail() {
  const { article, authors, editable, loggedIn, admin, replies, page, pages } = usePageData().args as unknown as DetailArgs;
  useDocumentTitle(article.title);
  const hints = useUiHints();
  const published = article.state === 'published';
  const editActions = (
    <ArticleForm article={article} className="hx-article-actions">
      <Link className="hx-btn hx-btn--sm hx-btn--ghost" to="article_edit" params={{ aid: article.id }}>
        <EditIcon className="hx-icon-sm" />编辑
      </Link>
      {['draft', 'returned'].includes(article.state) && <button className="hx-btn hx-btn--sm" name="action" value="submit">提交审核</button>}
      {published && (
        <button name="action" value={article.hidden ? 'show' : 'hide'} className="hx-btn hx-btn--sm hx-btn--ghost">
          {article.hidden ? '公开' : '隐藏'}
        </button>
      )}
      <button name="action" value="delete" className="hx-link-btn hx-link-btn--danger">删除文章</button>
    </ArticleForm>
  );
  return (
    <div key={article.id} className={admin ? 'hx-articles hx-article-layout' : 'hx-articles'}>
      <div className="hx-page">
        <article className="hx-card hx-article-pad">
          <div className="hx-article-meta">
            <Link to="article_main">专栏文章</Link> / <Link to="article_main" query={{ category: article.category }}>{article.category}</Link>
            <span>#{article.id}</span><ArticleStatus article={article} />
          </div>
          <h1 className="hx-article-title">{article.title}</h1>
          <div className="hx-article-meta">
            <Author user={authors[article.owner]} /><time>{formatDateTime(article.updated)}</time>
            {article.pid && <Link to="problem_detail" params={{ pid: article.pid, domainId: 'system' }}>关联题目 {article.pid}</Link>}
          </div>
          <ReviewNote note={article.note} />
          <Markdown className="hx-article-body">{article.body}</Markdown>
          {loggedIn && published && (
            <ArticleForm article={article} className="hx-article-actions">
              <button className={`hx-btn hx-btn--sm ${article.liked ? '' : 'hx-btn--ghost'}`} name="action" value={article.liked ? 'unlike' : 'like'}>
                <ThumbUpIcon className="hx-icon-sm" />{article.liked ? '已点赞' : '点赞'} {article.likes}
              </button>
              <button className="hx-btn hx-btn--sm hx-btn--ghost" name="action" value={article.starred ? 'unstar' : 'star'}>
                <StarIcon className="hx-icon-sm" filled={article.starred} />{article.starred ? '已收藏' : '收藏'}
              </button>
              {hints?.canDiscuss && (
                <Link
                  className="hx-btn hx-btn--sm hx-btn--ghost"
                  to="discussion_create"
                  params={{ type: 'node', name: '文章讨论' }}
                  query={{ articleId: article.id }}>
                  发起讨论
                </Link>
              )}
            </ArticleForm>
          )}
        </article>
        {editable && !admin && <section className="hx-card hx-article-pad">{editActions}</section>}
        {published && article.ticketId && (
          <section className="hx-card hx-article-pad">
            <Link to="ticket_detail" params={{ tid: article.ticketId }}>
              {article.recommended ? '撤销推荐' : '全站推荐'}申请处理中，查看工单 →
            </Link>
          </section>
        )}
        {published && article.canApply && (
          <section className="hx-card hx-article-pad">
            <h2 className="hx-block-title">{article.recommended ? '申请撤销全站推荐' : '申请全站推荐'}</h2>
            <ArticleForm article={article} ticket className="hx-article-stack">
              <input type="hidden" name="operation" value="create" />
              <input type="hidden" name="type" value={article.recommended ? 'article_unrecommend' : 'article_recommend'} />
              <input type="hidden" name="articleId" value={article.id} />
              <input type="hidden" name="title" value={`${article.recommended ? '申请撤销全站推荐' : '申请全站推荐'} · 专栏 #${article.id}`} />
              {!article.recommended && <RecommendationLevel />}
              <textarea className="hx-textarea" name="content" required rows={3} placeholder="请填写申请理由，提交后可在工单中查看进度" />
              <button className="hx-btn hx-btn--sm" type="submit">提交工单</button>
            </ArticleForm>
          </section>
        )}
        {published && (
          <section className="hx-card hx-article-pad">
            <h2 className="hx-block-title">评论 · {article.comments}</h2>
            {loggedIn ? (
              <ArticleForm article={article} className="hx-article-stack">
                <textarea name="content" className="hx-textarea" required rows={3} maxLength={4000} placeholder="写下你的评论，支持 Markdown" />
                <button name="action" value="comment" className="hx-btn hx-btn--sm">发表评论</button>
              </ArticleForm>
            ) : <Link to="user_login">登录后发表评论</Link>}
            {replies.map((reply) => (
              <div className="hx-article-reply" key={reply._id}>
                <div className="hx-article-meta">
                  {reply.pinned && <span className="hx-article-label recommended">置顶</span>}
                  <Author user={authors[reply.owner]} />{formatDateTime(reply.created)}
                  {(reply.canDelete || admin) && (
                    <ArticleForm article={article} stay className="hx-article-actions">
                      <input type="hidden" name="commentId" value={reply._id} />
                      {admin && (
                        <button name="action" className="hx-link-btn" value={reply.pinned ? 'unpinComment' : 'pinComment'}>
                          {reply.pinned ? '取消置顶' : '置顶'}
                        </button>
                      )}
                      <button className="hx-link-btn hx-link-btn--danger" name="action" value="deleteComment">删除评论</button>
                    </ArticleForm>
                  )}
                </div>
                <Markdown>{reply.content}</Markdown>
              </div>
            ))}
            <Pagination current={page} total={pages} to="article_detail" params={{ aid: article.id }} />
          </section>
        )}
      </div>
      {admin && (
        <aside className="hx-page">
          <section className="hx-card hx-article-pad hx-article-stack">
            <div className="hx-article-between"><b>置顶量</b><strong className="hx-article-score">{article.score}</strong></div>
            <Link to="article_main" query={{ owner: article.owner }}>查看作者专栏</Link>
            {editable && editActions}
          </section>
          <Management article={article} />
        </aside>
      )}
    </div>
  );
}
