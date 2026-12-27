import { useState } from 'react';
import { type ArticleContent, ArticleForm, ArticleStatus, Author, ReviewActions } from '../components/article';
import { DiscussionIcon, EditIcon, ThumbUpIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Empty, Pagination } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData } from '../context/page-data';
import { useDocumentTitle } from '../hooks/use-document-title';
import type { UserDoc } from '../types/hydro';
import { formatDateTime } from '../utils/contest';

interface ListArgs {
  categories: string[];
  view: string;
  category: string;
  articles: ArticleContent[];
  author?: number;
  authors: Record<number, UserDoc>;
  current: number;
  pages: number;
  total: number;
  admin: boolean;
  loggedIn: boolean;
}

export default function ArticleMain() {
  const {
    categories, view, category, articles, author, authors, current, pages, total, admin, loggedIn,
  } = usePageData().args as unknown as ListArgs;
  const [template, setTemplate] = useState(() => localStorage.getItem('review-template') || '');
  const [expanded, setExpanded] = useState<number>();
  const tabs = [['all', '全部文章'], ['recommended', '全站推荐']];
  if (loggedIn) tabs.push(['mine', '我的文章'], ['stars', '我的收藏']);
  if (admin) tabs.push(['review', '待审核']);
  const title = author ? `${authors[author].uname} 的专栏` : '专栏文章';
  useDocumentTitle(title);
  return (
    <div className="hx-page hx-articles">
      <section className="hx-card hx-article-filter">
        <div className="hx-article-between">
          <h1>{author ? <><UserName user={authors[author]} /> 的专栏</> : title}<small>{total} 篇</small></h1>
          <Link to={loggedIn ? 'article_create' : 'user_login'} className="hx-btn hx-btn--primary">
            <EditIcon className="hx-icon-sm" />写文章
          </Link>
        </div>
        <nav className="hx-article-tabs">
          {tabs.map(([id, label]) => (
            <Link key={id} to="article_main" query={{ view: id }} className={!author && view === id ? 'active' : ''}>{label}</Link>
          ))}
          {author && <span className="active">个人专栏</span>}
        </nav>
        <nav className="hx-article-categories">
          {['', ...categories].map((item) => (
            <Link
              key={item}
              to="article_main"
              query={{ view, owner: author, category: item || undefined }}
              className={category === item ? 'active' : ''}
            >{item || '全部分类'}</Link>
          ))}
          {view === 'review' && (
            <Link to="article_main" query={{ view, category: 'other' }} className={category === 'other' ? 'active' : ''}>非题解</Link>
          )}
        </nav>
        {view === 'review' && (
          <label className="hx-field">默认退回意见（仅保存在本机）
            <input
              className="hx-input"
              value={template}
              maxLength={1000}
              onChange={(event) => {
                setTemplate(event.target.value);
                localStorage.setItem('review-template', event.target.value);
              }} />
          </label>
        )}
      </section>
      <section className="hx-card">
        {articles.length === 0 && <Empty>{view === 'review' ? '暂无待审核文章' : '暂无文章'}</Empty>}
        {articles.map((article) => (
          <article className="hx-article-row" key={article.id}>
            <div className="hx-article-row-main">
              <div className="hx-article-titleline">
                {view === 'review' && (
                  <button
                    className="hx-link-btn"
                    aria-expanded={article.id === expanded}
                    onClick={() => setExpanded(article.id === expanded ? undefined : article.id)}>
                    {expanded === article.id ? '▾ 收起' : '▸ 展开审核'}
                  </button>
                )}
                <ArticleStatus article={article} />
                <Link to="article_detail" params={{ aid: article.id }}>{article.title}</Link>
              </div>
              <div className="hx-article-meta">
                <Author user={authors[article.owner]} />
                <span>#{article.id}</span>
                <span>{article.category}</span>
                {article.pid && <Link to="problem_detail" params={{ pid: article.pid, domainId: 'system' }}>{article.pid}</Link>}
                <time>{formatDateTime(article.updated)}</time>
              </div>
              {expanded === article.id && (
                <div className="hx-article-stack">
                  <ReviewActions article={article} template={template} stay />
                  <Markdown className="hx-article-body">{article.body}</Markdown>
                </div>
              )}
            </div>
            <div className="hx-article-stats">
              {loggedIn && article.state === 'published' ? (
                <ArticleForm article={article} stay>
                  <button name="action" value={article.liked ? 'unlike' : 'like'} className="hx-link-btn">
                    <ThumbUpIcon className="hx-icon-sm" />{article.liked ? '取消赞' : '点赞'} {article.likes}
                  </button>
                </ArticleForm>
              ) : <span><ThumbUpIcon className="hx-icon-sm" />{article.likes}</span>}
              <span><DiscussionIcon className="hx-icon-sm" />{article.comments}</span>
              {admin && <span className="hx-article-score">置顶量 {article.score}</span>}
            </div>
          </article>
        ))}
      </section>
      <Pagination current={current} total={pages} to="article_main" query={{ view, category, owner: author }} />
    </div>
  );
}
