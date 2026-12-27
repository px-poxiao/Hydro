import {
  ChevronRightIcon, DiscussionIcon, FlagIcon, SearchIcon, TrophyIcon, UsersIcon,
} from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Empty, Tag } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData } from '../context/page-data';
import { brandName } from '../globals';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Pdoc, Tdoc, Tsdoc, UserDoc } from '../types/hydro';
import {
  formatDateTime, formatTimeRange, getContestPhase, ruleText,
} from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface HomeColumn {
  width?: number;
  sections: [string, any][];
}

interface HomeArgs {
  articles?: { id: number, title: string, category: string, recommended: boolean }[];
  contents?: HomeColumn[];
  udict?: Record<string, UserDoc>;
  domain?: {
    name?: string;
    bulletin?: string;
    ui?: { name?: string, description?: string };
    [key: string]: any;
  };
}

type SectionRenderer = (payload: any, context: {
  udict: Record<string, UserDoc>;
  domain: HomeArgs['domain'];
  buildUrl: ReturnType<typeof useBuildUrl>;
}) => React.ReactNode;

function SectionHeader({ title, to, params, query }: {
  title: string;
  to?: string;
  params?: Record<string, string | number>;
  query?: Record<string, string | number>;
}) {
  return (
    <div className="hx-section-head">
      <h2 className="hx-section-title">{title}</h2>
      {to ? (
        <Link to={to} params={params} query={query} className="hx-section-more">
          {t('More')}<ChevronRightIcon className="hx-icon-xs" />
        </Link>
      ) : null}
    </div>
  );
}

function ContestList({ tdocs, tsdict, route }: {
  tdocs: Tdoc[];
  tsdict?: Record<string, Tsdoc>;
  route: string;
}) {
  if (!tdocs?.length) return <Empty>{t('No data')}</Empty>;
  return (
    <ul className="hx-home-list">
      {tdocs.map((tdoc) => {
        const tsdoc = tsdict?.[tdoc.docId];
        const phase = getContestPhase(tdoc, tsdoc);
        return (
          <li key={tdoc.docId} className="hx-home-list-item">
            <span className={`hx-home-dot hx-home-dot--${phase}`} />
            <div className="hx-home-item-main">
              <Link to={route} params={{ tid: tdoc.docId }} className="hx-home-item-title">
                {tdoc.title}
              </Link>
              <div className="hx-home-item-meta">
                <Tag color={tdoc.rule === 'homework' ? 'green' : 'gray'}>{ruleText(tdoc.rule)}</Tag>
                <span>{formatTimeRange(tdoc, tsdoc)}</span>
              </div>
            </div>
            <div className="hx-home-item-side">
              <span><UsersIcon className="hx-icon-xs" />{tdoc.attend || 0}</span>
              {tdoc.rated ? <Tag color="purple">Rated</Tag> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DiscussionList({ ddocs, udict }: { ddocs: any[], udict: Record<string, UserDoc> }) {
  if (!ddocs?.length) return <Empty>{t('No data')}</Empty>;
  return (
    <ul className="hx-home-list">
      {ddocs.map((ddoc) => (
        <li key={ddoc._id} className="hx-home-list-item">
          <span className="hx-home-dot hx-home-dot--discussion">
            <DiscussionIcon className="hx-icon-xs" />
          </span>
          <div className="hx-home-item-main">
            <Link
              to="discussion_detail"
              params={{ did: ddoc._id }}
              hash={ddoc.updateAt ? String(new Date(ddoc.updateAt).getTime()) : undefined}
              className="hx-home-item-title"
            >
              {ddoc.title}
            </Link>
            <div className="hx-home-item-meta">
              <span><UserName user={udict[ddoc.owner]} fallback={`#${ddoc.owner}`} /></span>
              <span>{formatDateTime(ddoc.updateAt)}</span>
            </div>
          </div>
          <div className="hx-home-item-side">
            <span>{ddoc.nReply || 0} {t('Comments')}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function TrainingList({ tdocs, tsdict }: { tdocs: any[], tsdict?: Record<string, Tsdoc> }) {
  if (!tdocs?.length) return <Empty>{t('No data')}</Empty>;
  return (
    <ul className="hx-home-list">
      {tdocs.map((tdoc) => {
        const tsdoc = tsdict?.[tdoc.docId] || {};
        const sections = tdoc.dag ? Object.keys(tdoc.dag).length : 0;
        return (
          <li key={tdoc.docId} className="hx-home-list-item">
            <span className="hx-home-dot hx-home-dot--training"><FlagIcon className="hx-icon-xs" /></span>
            <div className="hx-home-item-main">
              <Link to="training_detail" params={{ tid: tdoc.docId }} className="hx-home-item-title">
                {tdoc.title}
              </Link>
              <div className="hx-home-item-meta">
                <span>{sections} {t('sections')}</span>
                {tsdoc.enroll ? <span>{t('Enrolled')}</span> : null}
              </div>
            </div>
            <div className="hx-home-item-side">
              <span><UsersIcon className="hx-icon-xs" />{tdoc.attend || 0}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ProblemList({ pdocs }: { pdocs: Pdoc[] }) {
  if (!pdocs?.length) return <Empty>{t('No data')}</Empty>;
  return (
    <ul className="hx-home-problem-list">
      {pdocs.map((pdoc) => {
        const pid = pdoc.pid || pdoc.docId;
        return (
          <li key={pdoc.docId || pid}>
            {pid ? (
              <Link to="problem_detail" params={{ pid }}>
                <span className="hx-home-problem-pid">#{pdoc.pid || pdoc.docId}</span>
                {pdoc.title}
              </Link>
            ) : (
              <span className="hx-home-problem-text">
                <span className="hx-home-problem-pid">#?</span>
                {pdoc.title}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function RankingTable({ uids, udict }: { uids: number[], udict: Record<string, UserDoc> }) {
  if (!uids?.length) return <Empty>{t('No data')}</Empty>;
  return (
    <table className="hx-table hx-home-ranking">
      <thead>
        <tr>
          <th style={{ width: 48 }}>{t('Rank')}</th>
          <th>{t('User')}</th>
          <th style={{ width: 70 }}>RP</th>
        </tr>
      </thead>
      <tbody>
        {uids.map((uid, index) => {
          const udoc = udict[uid];
          return (
            <tr key={uid}>
              <td><span className="hx-rank-no">{index + 1}</span></td>
              <td>
                <Link to="user_detail" params={{ uid }} className={`hx-home-user${rootUserClass(udoc)}`}>
                  <UserName user={udoc} fallback={`#${uid}`} />
                </Link>
              </td>
              <td>{Math.round(Number(udoc?.rp) || 0)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ProblemSearch() {
  const buildUrl = useBuildUrl();
  return (
    <form method="get" action={buildUrl('problem_main')} className="hx-home-search">
      <label className="hx-search">
        <SearchIcon className="hx-search-icon" />
        <input name="q" type="text" placeholder={t('Search')} />
      </label>
      <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">{t('Search')}</button>
    </form>
  );
}

function DiscussionNodes({ vnodes }: { vnodes: any }) {
  const nodes = Array.isArray(vnodes) ? vnodes : [];
  if (!nodes.length) return null;
  return (
    <div className="hx-home-nodes">
      {nodes.map((node) => (
        <Link
          key={node._id || node.name || node.title}
          to="discussion_node"
          params={{ type: node.type || 'domain', name: node.name || node._id }}
          className="hx-home-node"
        >
          {node.title || node.name}
        </Link>
      ))}
    </div>
  );
}

const renderers = new Map<string, SectionRenderer>([
  ['bulletin', (_payload, { domain }) => (domain?.bulletin
    ? <Markdown>{domain.bulletin}</Markdown>
    : <Empty>{t('No data')}</Empty>)],
  ['contest', (payload) => (
    <ContestList tdocs={payload?.[0] || []} tsdict={payload?.[1] || {}} route="contest_detail" />
  )],
  ['homework', (payload) => (
    <ContestList tdocs={payload?.[0] || []} tsdict={payload?.[1] || {}} route="homework_detail" />
  )],
  ['training', (payload) => <TrainingList tdocs={payload?.[0] || []} tsdict={payload?.[1] || {}} />],
  ['discussion', (payload, { udict }) => <DiscussionList ddocs={payload?.[0] || []} udict={udict} />],
  ['ranking', (payload, { udict }) => <RankingTable uids={payload || []} udict={udict} />],
  ['recent_problems', (payload) => <ProblemList pdocs={payload?.[0] || []} />],
  ['starred_problems', (payload) => <ProblemList pdocs={payload?.[0] || []} />],
  ['problem_search', () => <ProblemSearch />],
  ['discussion_nodes', (payload) => <DiscussionNodes vnodes={payload} />],
  ['hitokoto', (payload) => (payload ? <blockquote className="hx-blockquote">{String(payload)}</blockquote> : null)],
]);

const SECTION_TITLES: Record<string, string> = {
  bulletin: 'Bulletin',
  contest: 'Contest',
  homework: 'Homework',
  training: 'Training',
  discussion: 'Discussion',
  ranking: 'Ranking',
  recent_problems: 'Recent Problems',
  starred_problems: 'Starred Problems',
  problem_search: 'Search',
  discussion_nodes: 'Discussion',
  hitokoto: 'Hitokoto',
};

const SECTION_LINKS: Record<string, { to: string, query?: Record<string, string> }> = {
  contest: { to: 'contest_main' },
  homework: { to: 'homework_main' },
  training: { to: 'training_main' },
  discussion: { to: 'discussion_main' },
  ranking: { to: 'ranking' },
  recent_problems: { to: 'problem_main', query: { sort: 'recent' } },
  starred_problems: { to: 'problem_main', query: { q: 'starred:true' } },
};

export default function Homepage() {
  const args = usePageData().args as unknown as HomeArgs;
  const contents = args.contents || [];
  const udict = args.udict || {};
  const domain = args.domain || {};
  const buildUrl = useBuildUrl();
  useDocumentTitle(t('Home'));

  return (
    <div className="hx-page hx-home">
      <section className="hx-home-hero">
        <div className="hx-home-hero-main">
          <span className="hx-home-hero-tag"><span className="hx-home-hero-dot" />{t('Welcome')}</span>
          <h1>{brandName}</h1>
          <p>{domain.ui?.description || t('Start solving problems and join the contests.')}</p>
          <div className="hx-home-hero-actions">
            <Link to="problem_main" className="hx-btn hx-btn--primary">
              <FlagIcon className="hx-icon-sm" />{t('Problems')}
            </Link>
            <Link to="contest_main" className="hx-btn hx-btn--ghost">
              <TrophyIcon className="hx-icon-sm" />{t('Contests')}
            </Link>
          </div>
        </div>
        <div className="hx-home-hero-deco" aria-hidden="true" />
      </section>

      {args.articles?.length ? (
        <section className="hx-card hx-home-section">
          <SectionHeader title="专栏文章" to="article_main" />
          {args.articles.map((article) => (
            <Link key={article.id} className="hx-article-home" to="article_detail" params={{ aid: article.id }}>
              <Tag color={article.recommended ? 'orange' : 'blue'}>{article.recommended ? '全站推荐' : article.category}</Tag>
              <span>{article.title}</span>
              <ChevronRightIcon className="hx-icon-sm" />
            </Link>
          ))}
        </section>
      ) : null}
      {!contents.length && !args.articles?.length ? (
        <div className="hx-card"><Empty>{t('No data')}</Empty></div>
      ) : (
        <div className="hx-home-columns">
          {contents.map((column, columnIndex) => (
            <div
              key={columnIndex}
              className="hx-home-column"
              style={{ flexGrow: column.width || 12 }}
            >
              {column.sections.map(([name, payload]) => {
                const render = renderers.get(name);
                if (!render) return null;
                const title = t(SECTION_TITLES[name] || name);
                const link = SECTION_LINKS[name];
                return (
                  <section key={name} className="hx-card hx-home-section">
                    <SectionHeader title={title} to={link?.to} query={link?.query} />
                    <div className="hx-home-section-body">
                      {render(payload, { udict, domain, buildUrl })}
                    </div>
                  </section>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
