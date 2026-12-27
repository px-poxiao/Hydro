import { FlagIcon, SearchIcon, TrophyIcon } from '../components/icons';
import { Link } from '../components/link';
import { RecordStatusBadge } from '../components/record-status';
import { Empty, Tag } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData } from '../context/page-data';
import { codeLangs } from '../globals';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type {
  Pdoc, Rdoc, Tdoc, UiHints, UserDoc,
} from '../types/hydro';
import {
  formatDateTime, objectIdDate, ruleText,
  STATUS, STATUS_TEXTS } from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface RecordMainArgs {
  page: number;
  rdocs: Rdoc[];
  tdoc?: Tdoc | null;
  pdict: Record<string, Pdoc>;
  udict: Record<string, UserDoc>;
  all?: boolean;
  allDomain?: boolean;
  filterPid?: string | number;
  filterTid?: string;
  filterUidOrName?: string;
  filterLang?: string;
  filterStatus?: number;
  statistics?: Record<string, number>;
  uiHints?: UiHints;
}

const FILTER_STATUSES = [
  STATUS.WAITING,
  STATUS.ACCEPTED,
  STATUS.WRONG_ANSWER,
  STATUS.TIME_LIMIT_EXCEEDED,
  STATUS.MEMORY_LIMIT_EXCEEDED,
  STATUS.RUNTIME_ERROR,
  STATUS.COMPILE_ERROR,
  STATUS.SYSTEM_ERROR,
  STATUS.CANCELED,
  STATUS.JUDGING,
  STATUS.IGNORED,
];

export default function RecordMain() {
  const args = usePageData().args as unknown as RecordMainArgs;
  const {
    page = 1, rdocs = [], tdoc, pdict = {}, udict = {},
    filterPid = '', filterTid = '', filterUidOrName = '', filterLang = '', filterStatus,
    statistics,
  } = args;
  const buildUrl = useBuildUrl();
  const hasFilter = !!(filterPid || filterTid || filterUidOrName || filterLang || filterStatus !== undefined);
  const baseQuery = {
    uidOrName: filterUidOrName || undefined,
    pid: filterPid || undefined,
    tid: filterTid || undefined,
    lang: filterLang || undefined,
    status: filterStatus !== undefined ? filterStatus : undefined,
  };
  const languages = Object.entries(codeLangs)
    .filter(([, lang]) => !lang.hidden)
    .map(([id, lang]) => ({ id, display: lang.display || id }));

  useDocumentTitle(t('Records'));

  const problemLink = (rdoc: Rdoc) => {
    const pdoc = pdict[rdoc.pid as number];
    if (!pdoc) return <span className="hx-muted">#{rdoc.pid}</span>;
    const problemId = pdoc.pid || pdoc.docId;
    if (!problemId) return <span>{pdoc.title}</span>;
    return (
      <Link
        to="problem_detail"
        params={{ pid: problemId }}
        query={tdoc ? { tid: tdoc.docId } : undefined}
      >
        {pdoc.title}
      </Link>
    );
  };

  return (
    <div className="hx-page hx-record-page">
      <section className="hx-card hx-record-filter">
        <div className="hx-record-filter-head">
          <div>
            <h1 className="hx-page-title"><FlagIcon className="hx-page-title-icon" />{t('Records')}</h1>
            <p className="hx-page-subtitle">
              {tdoc ? `${t('Contest')}: ${tdoc.title}` : t('Latest submissions')}
            </p>
          </div>
          {tdoc ? (
            <Link to="contest_detail" params={{ tid: tdoc.docId }} className="hx-record-contest-link">
              <TrophyIcon className="hx-record-trophy" />{t('Back to contest')}
            </Link>
          ) : null}
        </div>
        <form method="get" action={buildUrl('record_main')} className="hx-record-filter-form">
          <label className="hx-field">
            <span>{t('By Username / UID')}</span>
            <input name="uidOrName" className="hx-input" defaultValue={filterUidOrName} />
          </label>
          <label className="hx-field">
            <span>{t('By Problem')}</span>
            <input name="pid" className="hx-input" defaultValue={filterPid} />
          </label>
          <label className="hx-field">
            <span>{t('By Contest')}</span>
            <input name="tid" className="hx-input" defaultValue={filterTid} />
          </label>
          <label className="hx-field">
            <span>{t('By Language')}</span>
            <select name="lang" className="hx-select" defaultValue={filterLang}>
              <option value="">{t('All Languages')}</option>
              {languages.map((lang) => <option key={lang.id} value={lang.id}>{lang.display}</option>)}
            </select>
          </label>
          <label className="hx-field">
            <span>{t('By Status')}</span>
            <select name="status" className="hx-select" defaultValue={filterStatus !== undefined ? String(filterStatus) : ''}>
              <option value="">{t('All Submissions')}</option>
              {FILTER_STATUSES.map((status) => (
                <option key={status} value={status}>{t(STATUS_TEXTS[status])}</option>
              ))}
            </select>
          </label>
          <div className="hx-record-filter-actions">
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">
              <SearchIcon className="hx-icon-sm" />{t('Filter')}
            </button>
            <Link to="record_main" className="hx-btn hx-btn--ghost hx-btn--sm">{t('Reset')}</Link>
          </div>
        </form>
      </section>

      {tdoc ? (
        <section className="hx-card hx-record-contest">
          <TrophyIcon className="hx-record-trophy" />
          <Link to="contest_detail" params={{ tid: tdoc.docId }}>{tdoc.title}</Link>
          <Tag color="purple">{ruleText(tdoc.rule)}</Tag>
        </section>
      ) : null}

      <section className="hx-card hx-record-list">
        {!rdocs.length ? (
          <Empty>{hasFilter ? t('Oh, there are no tasks that match the filter!') : t('Oh, there is no task in the queue!')}</Empty>
        ) : (
          <div className="hx-table-scroll">
            <table className="hx-table hx-record-table">
              <thead>
                <tr>
                  <th>{t('Status')}</th>
                  <th>{t('Problem')}</th>
                  <th>{t('Submit By')}</th>
                  <th>{t('Time')}</th>
                  <th>{t('Memory')}</th>
                  <th>{t('Language')}</th>
                  <th>{t('Submit At')}</th>
                </tr>
              </thead>
              <tbody>
                {rdocs.map((rdoc) => {
                  const udoc = udict[rdoc.uid as number];
                  return (
                    <tr key={rdoc._id}>
                      <td>
                        <Link to="record_detail" params={{ rid: rdoc._id }}>
                          <RecordStatusBadge status={rdoc.status} score={rdoc.score} showScore />
                        </Link>
                      </td>
                      <td>{problemLink(rdoc)}</td>
                      <td>
                        {udoc ? (
                          <Link to="user_detail" params={{ uid: udoc._id || rdoc.uid }} className={`hx-record-user${rootUserClass(udoc)}`}>
                            <UserName user={udoc} />
                          </Link>
                        ) : <span className="hx-muted">#{rdoc.uid}</span>}
                      </td>
                      <td>{rdoc.time != null ? `${rdoc.time}ms` : '-'}</td>
                      <td>{rdoc.memory != null ? `${Math.round(rdoc.memory / 1024)}MB` : '-'}</td>
                      <td>{codeLangs[rdoc.lang || '']?.display || rdoc.lang || '-'}</td>
                      <td>{formatDateTime(objectIdDate(rdoc._id))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="hx-record-pager">
          {page > 1 ? (
            <Link to="record_main" query={{ ...baseQuery, page: page - 1 }} className="hx-page-btn">上一页</Link>
          ) : <span className="hx-page-btn hx-page-btn--disabled">上一页</span>}
          <span className="hx-record-page-num">{t('Page')} {page}</span>
          {rdocs.length ? (
            <Link to="record_main" query={{ ...baseQuery, page: page + 1 }} className="hx-page-btn">下一页</Link>
          ) : null}
        </div>
      </section>

      {statistics ? (
        <section className="hx-card hx-record-statistics">
          <h3 className="hx-block-title">{t('Statistics')}</h3>
          <div className="hx-record-stats-grid">
            {[
              ['5 Min', statistics.d5min],
              ['1 Hour', statistics.d1h],
              ['Day', statistics.day],
              ['Week', statistics.week],
              ['Month', statistics.month],
              ['Year', statistics.year],
              ['Total', statistics.total],
            ].map(([label, value]) => (
              <div key={String(label)} className="hx-record-stat">
                <span>{t(String(label))}</span>
                <b>{Number(value) || 0}</b>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
