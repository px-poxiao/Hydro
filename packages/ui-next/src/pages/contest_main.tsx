import { useMemo } from 'react';
import { PlusIcon, SearchIcon, TrophyIcon, UsersIcon } from '../components/icons';
import { Link } from '../components/link';
import { Empty, Pagination, Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Tdoc, Tsdoc, UiHints } from '../types/hydro';
import { formatTimeRange, getContestPhase, ruleMeta, ruleText } from '../utils/contest';

interface ContestMainArgs {
  tdocs: Tdoc[];
  tsdict: Record<string, Tsdoc>;
  page: number;
  tpcount: number;
  rule?: string;
  group?: string;
  groups?: string[];
  q?: string;
  uiHints?: UiHints;
}

const RULE_FILTERS = ['', 'ioi', 'oi', 'acm', 'ledo', 'strictioi'];

export default function ContestMain() {
  const data = usePageData();
  const args = data.args as unknown as ContestMainArgs;
  const hints = args.uiHints;
  const buildUrl = useBuildUrl();
  const {
    tdocs = [], tsdict = {}, page = 1, tpcount = 1, rule = '', group = '', groups = [], q = '',
  } = args;

  useDocumentTitle(t('Contests'));

  const baseQuery = useMemo(() => ({ rule: rule || undefined, group: group || undefined, q: q || undefined }), [rule, group, q]);

  return (
    <div className="hx-page">
      <section className="hx-card hx-filter-card">
        <div className="hx-filter-row">
          <span className="hx-filter-label">{t('Rule')}</span>
          {RULE_FILTERS.map((id) => (
            <Link
              key={id || 'all'}
              to="contest_main"
              query={{ ...baseQuery, rule: id || undefined }}
              className={`hx-pill${rule === id ? ' is-active' : ''}`}
            >
              {id ? ruleText(id) : t('All')}
            </Link>
          ))}
        </div>
        {groups.length ? (
          <div className="hx-filter-row">
            <span className="hx-filter-label">{t('Group')}</span>
            <Link
              to="contest_main"
              query={{ ...baseQuery, group: undefined }}
              className={`hx-pill${!group ? ' is-active' : ''}`}
            >
              {t('All')}
            </Link>
            {groups.map((item) => (
              <Link
                key={item}
                to="contest_main"
                query={{ ...baseQuery, group: item }}
                className={`hx-pill${group === item ? ' is-active' : ''}`}
              >
                {item}
              </Link>
            ))}
          </div>
        ) : null}
        <div className="hx-filter-row">
          <span className="hx-filter-label">{t('Search contests')}</span>
          <form id="contest-search-form" method="get" action={buildUrl('contest_main')} className="hx-search-form">
            {rule ? <input type="hidden" name="rule" value={rule} /> : null}
            {group ? <input type="hidden" name="group" value={group} /> : null}
            <label className="hx-search">
              <SearchIcon className="hx-search-icon" />
              <input type="text" name="q" defaultValue={q} placeholder={t('Search contests...')} />
            </label>
          </form>
        </div>
        <div className="hx-filter-foot">
          <span className="hx-filter-total">{t('Total results', tdocs.length)}</span>
          <div className="hx-filter-actions">
            {hints?.canCreateContest ? (
              <Link to="contest_create" className="hx-btn hx-btn--ghost hx-btn--sm">
                <PlusIcon className="hx-icon-sm" />{t('Create Contest')}
              </Link>
            ) : null}
            <Link to="contest_team" className="hx-btn hx-btn--ghost hx-btn--sm">{t('My Teams')}</Link>
            <button type="submit" form="contest-search-form" className="hx-btn hx-btn--primary hx-btn--sm">{t('Search')}</button>
          </div>
        </div>
      </section>

      <section className="hx-card hx-contest-list">
        {!tdocs.length ? (
          <Empty>
            <TrophyIcon className="hx-empty-icon" />
            <p>{t('There are no contests...')}</p>
          </Empty>
        ) : tdocs.map((tdoc) => {
          const tsdoc = tsdict[tdoc.docId];
          const phase = getContestPhase(tdoc, tsdoc);
          const meta = ruleMeta(tdoc.rule);
          const attended = !!tsdoc?.attend;
          const phaseTitle = phase === 'live' ? t('Live') : phase === 'ready' ? t('Ready') : t('Done');
          return (
            <div key={tdoc.docId} className={`hx-contest-item hx-contest-item--${phase}`}>
              <span className={`hx-contest-state hx-contest-state--${phase}`} title={phaseTitle}>
                <TrophyIcon />
              </span>
              <div className="hx-contest-item-main">
                <div className="hx-contest-item-title">
                  <Link to="contest_detail" params={{ tid: tdoc.docId }}>{tdoc.title}</Link>
                  {attended ? <span className="hx-contest-attended">{t('Attended')}</span> : null}
                </div>
                <div className="hx-contest-item-time">{formatTimeRange(tdoc, tsdoc)}</div>
              </div>
              <div className="hx-contest-item-side">
                <div className="hx-contest-item-tags">
                  <Tag color={meta.tag}>{ruleText(tdoc.rule)}</Tag>
                  {tdoc.rated ? <Tag color="purple">Rated</Tag> : null}
                  {phase === 'live' ? <Tag color="green">{t('Live')}</Tag> : null}
                </div>
                <div className="hx-contest-item-meta">
                  <span><UsersIcon className="hx-icon-sm" />{tdoc.attend || 0}</span>
                  <span>{tdoc.pids?.length || 0} {t('problems')}</span>
                </div>
              </div>
            </div>
          );
        })}
        <Pagination current={page} total={tpcount} to="contest_main" query={baseQuery} />
      </section>
    </div>
  );
}
