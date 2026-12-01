import { BookIcon, PlusIcon, SearchIcon } from '../components/icons';
import { Link } from '../components/link';
import { RecordStatusBadge } from '../components/record-status';
import { Empty, Pagination, Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Pdoc, ScratchDoc, UiHints } from '../types/hydro';
import { getScoreColor } from '../utils/contest';

interface ProblemMainArgs {
  page: number;
  pcount: number;
  ppcount: number;
  pcountRelation: 'eq' | 'gte';
  pdocs: Pdoc[];
  psdict: Record<string, ScratchDoc>;
  qs: string;
  sort: string;
  uiHints?: UiHints;
}

export default function ProblemMain() {
  const args = usePageData().args as unknown as ProblemMainArgs;
  const {
    page = 1, pcount = 0, ppcount = 1, pcountRelation = 'eq',
    pdocs = [], psdict = {}, qs = '', sort = 'default', uiHints,
  } = args;
  const hints = uiHints?.problem;
  const loggedIn = !!uiHints?.isLoggedIn;
  const buildUrl = useBuildUrl();
  const baseQuery = { q: qs || undefined, sort: sort !== 'default' ? sort : undefined };

  useDocumentTitle(t('Problems'));

  const countText = pcountRelation === 'eq'
    ? t('{0} problems', pcount)
    : t('Over {0} problems', pcount);

  return (
    <div className="hx-page hx-problem-page">
      <section className="hx-card hx-problem-head">
        <div className="hx-problem-head-main">
          <div>
            <h1 className="hx-page-title"><BookIcon className="hx-page-title-icon" />{t('Problems')}</h1>
            <p className="hx-page-subtitle">{countText}</p>
          </div>
          <form id="problem-search-form" method="get" action={buildUrl('problem_main')} className="hx-problem-search">
            <label className="hx-search">
              <SearchIcon className="hx-search-icon" />
              <input
                name="q"
                type="text"
                defaultValue={qs}
                placeholder={t('Search problems...')}
              />
            </label>
            <select
              name="sort"
              className="hx-select hx-select--sm"
              defaultValue={sort}
              onChange={(event) => event.currentTarget.form?.requestSubmit()}
            >
              <option value="default">{t('sort::default')}</option>
              <option value="recent">{t('sort::recent')}</option>
            </select>
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">{t('Search')}</button>
          </form>
        </div>
      </section>

      <div className="hx-problem-layout">
        <section className="hx-card hx-problem-list-card">
          {!pdocs.length ? (
            <Empty>{t('Sorry, there are no problems in the problem set.')}</Empty>
          ) : (
            <div className="hx-table-scroll">
              <table className="hx-table hx-problem-table-main">
                <thead>
                  <tr>
                    {loggedIn ? <th style={{ width: 96 }}>{t('Status')}</th> : null}
                    <th style={{ width: 82 }}>{t('ID')}</th>
                    <th>{t('Problem')}</th>
                    <th style={{ width: 96 }}>{t('AC')} / {t('Tried')}</th>
                    <th style={{ width: 88 }}>{t('Difficulty')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pdocs.map((pdoc) => {
                    const psdoc = psdict[pdoc.docId];
                    const difficulty = pdoc.difficulty;
                    const pid = pdoc.pid || pdoc.docId;
                    return (
                      <tr key={pdoc.docId}>
                        {loggedIn ? (
                          <td>
                            {psdoc?.rid || psdoc?.status !== undefined
                              ? <RecordStatusBadge status={psdoc.status} />
                              : <span className="hx-muted">-</span>}
                          </td>
                        ) : null}
                        <td className="hx-problem-id">{pid}</td>
                        <td className="hx-problem-name">
                          <Link to="problem_detail" params={{ pid }}>{pdoc.title}</Link>
                          {pdoc.tag?.length ? (
                            <span className="hx-problem-tags">
                              {pdoc.tag.slice(0, 3).map((tag) => <Tag key={tag} color="gray">{tag}</Tag>)}
                            </span>
                          ) : null}
                        </td>
                        <td>{pdoc.nAccept ?? 0} / {pdoc.nSubmit ?? 0}</td>
                        <td>
                          {difficulty !== undefined && difficulty !== null && Number(difficulty) > 0 ? (
                            <span className="hx-difficulty" style={{ color: getScoreColor(Number(difficulty) * 10) }}>
                              {difficulty}
                            </span>
                          ) : <span className="hx-muted">-</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination current={page} total={ppcount} to="problem_main" query={baseQuery} />
        </section>

        <aside className="hx-problem-side">
          {hints?.categories?.length ? (
            <section className="hx-card hx-problem-side-card">
              <h3 className="hx-block-title">{t('Categories')}</h3>
              <div className="hx-category-groups">
                {hints.categories.map(([category, children]) => (
                  <div key={category} className="hx-category-group">
                    <Link to="problem_main" query={{ q: `category:${category}` }} className="hx-category-title">
                      {category}
                    </Link>
                    {children?.length ? (
                      <div className="hx-category-chips">
                        {children.map((child) => (
                          <Link key={child} to="problem_main" query={{ q: `category:${child}` }} className="hx-category-chip">
                            {child}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {hints?.canCreate ? (
            <section className="hx-card hx-problem-side-card">
              <h3 className="hx-block-title">{t('Create Problem')}</h3>
              <Link to="problem_create" className="hx-btn hx-btn--primary hx-btn--block">
                <PlusIcon className="hx-icon-sm" />{t('Create a problem')}
              </Link>
            </section>
          ) : null}

          <section className="hx-card hx-problem-side-card hx-problem-tip">
            <h3 className="hx-block-title">{t('Search tips')}</h3>
            <p>{t('Use keywords to filter the problem set.')}</p>
            <code>category:dp</code>
            <code>difficulty:3</code>
          </section>
        </aside>
      </div>
    </div>
  );
}
