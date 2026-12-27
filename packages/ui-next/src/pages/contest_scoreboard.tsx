import { useMemo, useState } from 'react';
import { ContestShell } from '../components/contest/contest-shell';
import { DownloadIcon, SearchIcon, StarIcon } from '../components/icons';
import { Link } from '../components/link';
import { Empty } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData, useUserContext } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type {
  Pdoc, ScoreboardColumn, ScoreboardRow, Tdoc, Tsdoc, UiHints, UserDoc,
} from '../types/hydro';
import { formatDateTime, getScoreColor } from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface ContestScoreboardArgs {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  rows?: ScoreboardRow[];
  udict?: Record<string, UserDoc>;
  pdict?: Record<string, Pdoc>;
  groups?: { name: string, uids: number[] }[];
  availableViews?: Record<string, string>;
  uiHints?: UiHints;
}

type Filter = 'all' | 'star' | 'rank';

function cellText(value: any): string {
  return value === undefined || value === null ? '' : String(value);
}

function cellStyle(cell: ScoreboardColumn): React.CSSProperties | undefined {
  if (!cell.style) return undefined;
  const match = /background(?:-color)?:\s*([^;]+)/i.exec(cell.style);
  return match ? { backgroundColor: match[1].trim() } : undefined;
}

function MultiLine({ value }: { value: any }) {
  const parts = cellText(value).split('\n');
  return <>{parts.map((line, index) => (
    <span key={index}>
      {index ? <br /> : null}
      {line}
    </span>
  ))}</>;
}

export default function ContestScoreboard() {
  const args = usePageData().args as unknown as ContestScoreboardArgs;
  const {
    tdoc, tsdoc, rows = [], udict = {}, pdict = {}, groups = [], availableViews = {}, uiHints,
  } = args;
  const hints = uiHints?.contest;
  const self = useUserContext() as any;
  const buildUrl = useBuildUrl();
  const [filter, setFilter] = useState<Filter>('all');
  const [keyword, setKeyword] = useState('');
  const [groupUids, setGroupUids] = useState<number[] | null>(null);
  const [stars, setStars] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(`ui-next/scoreboard-star/${tdoc.domainId}/${tdoc.docId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useDocumentTitle(`${tdoc.title} - ${t('Scoreboard')}`);

  const header = rows[0] || [];
  const body = rows.slice(1);
  const userIndex = header.findIndex((column) => column.type === 'user');
  const rankIndex = header.findIndex((column) => column.type === 'rank');

  const toggleStar = (uid: number) => {
    setStars((current) => {
      const next = current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid];
      try {
        localStorage.setItem(`ui-next/scoreboard-star/${tdoc.domainId}/${tdoc.docId}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filteredRows = useMemo(() => body.filter((row) => {
    const userCell = userIndex >= 0 ? row[userIndex] : null;
    const uid = userCell?.raw;
    if (filter === 'star' && !stars.includes(uid)) return false;
    if (filter === 'rank' && rankIndex >= 0 && cellText(row[rankIndex]?.value) === '0') return false;
    if (groupUids && !groupUids.includes(uid)) return false;
    if (keyword) {
      const user = udict[uid];
      const haystack = `${cellText(userCell?.value)} ${user?.displayName || ''} ${user?.uname || ''} ${user?.school || ''}`.toLowerCase();
      if (!haystack.includes(keyword.toLowerCase())) return false;
    }
    return true;
  }), [body, filter, keyword, rankIndex, stars, groupUids, udict, userIndex]);

  const canViewRecord = (row: ScoreboardRow) => {
    if (hints?.canViewAllRecord) return true;
    const uid = userIndex >= 0 ? row[userIndex]?.raw : null;
    return uid !== undefined && uid !== null && self?._id === uid;
  };

  const renderCell = (cell: ScoreboardColumn, row: ScoreboardRow, index: number) => {
    const style = cellStyle(cell);
    switch (cell.type) {
      case 'rank': {
        const unranked = cellText(cell.value) === '0';
        return (
          <td key={index} className="hx-rank-cell" style={style}>
            <span className={`hx-rank${unranked ? ' is-unranked' : ''}`}>{unranked ? '*' : cellText(cell.value)}</span>
          </td>
        );
      }
      case 'user': {
        const uid = cell.raw;
        const user = udict[uid];
        const starred = stars.includes(uid);
        return (
          <td key={index} className="hx-rank-user" style={style}>
            <button
              type="button"
              className={`hx-star-btn${starred ? ' is-active' : ''}`}
              onClick={() => toggleStar(uid)}
              title={starred ? t('Unstar') : t('Star')}
            >
              <StarIcon filled={starred} />
            </button>
            {user ? (
              <Link to="user_detail" params={{ uid }} className={`hx-rank-user-name${rootUserClass(user)}`}>
                <UserName user={user} />
              </Link>
            ) : (
              <span className="hx-rank-user-name">{cellText(cell.value)}</span>
            )}
          </td>
        );
      }
      case 'record': {
        const value = cellText(cell.value);
        const content = (
          <span className="hx-rank-score" style={{ color: getScoreColor(cell.score ?? cell.value) }}>{value}</span>
        );
        return (
          <td key={index} className="hx-rank-record" style={style} title={cell.hover}>
            {cell.raw && canViewRecord(row)
              ? <Link to="record_detail" params={{ rid: cell.raw }}>{content}</Link>
              : content}
          </td>
        );
      }
      case 'records': {
        const records = Array.isArray(cell.raw) ? cell.raw : [];
        return (
          <td key={index} className="hx-rank-record" style={style}>
            {records.map((record: any, i: number) => (
              <span key={i}>
                {i ? <br /> : null}
                {record.raw && canViewRecord(row) ? (
                  <Link to="record_detail" params={{ rid: record.raw }}>
                    <span style={{ color: getScoreColor(record.score ?? record.value) }}>{cellText(record.value)}</span>
                  </Link>
                ) : (
                  <span style={{ color: getScoreColor(record.score ?? record.value) }}>{cellText(record.value)}</span>
                )}
              </span>
            ))}
          </td>
        );
      }
      case 'problem': {
        return (
          <td key={index} className="hx-rank-problem" style={style}>
            {cell.raw ? (
              <Link to="problem_detail" params={{ pid: cell.raw }} query={{ tid: tdoc.docId }} title={pdict[cell.raw]?.title}>
                <MultiLine value={cell.value} />
              </Link>
            ) : <MultiLine value={cell.value} />}
          </td>
        );
      }
      default:
        return (
          <td key={index} style={style} title={cell.hover}>
            <MultiLine value={cell.value} />
          </td>
        );
    }
  };

  return (
    <ContestShell
      tdoc={tdoc}
      tsdoc={tsdoc}
      hints={hints}
      active="scoreboard"
      wide
      stats={{ attend: tdoc.attend, problems: tdoc.pids?.length }}
      sidebar={false}
    >
      <div className="hx-scoreboard-toolbar">
        <div className="hx-scoreboard-filters">
          <select className="hx-select hx-select--sm" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
            <option value="all">{t('All Users')}</option>
            <option value="star">{t('Starred Users')}</option>
            <option value="rank">{t('Ranked Users')}</option>
          </select>
          {groups.map((group) => (
            <button
              key={group.name}
              type="button"
              className={`hx-pill${groupUids && groupUids === group.uids ? ' is-active' : ''}`}
              onClick={() => setGroupUids(groupUids === group.uids ? null : group.uids)}
              title={group.name}
            >
              {group.name}
            </button>
          ))}
          <label className="hx-search hx-search--sm">
            <SearchIcon className="hx-search-icon" />
            <input
              type="search"
              value={keyword}
              placeholder={t('Search users...')}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
        </div>
        <div className="hx-scoreboard-actions">
          {Object.entries(availableViews)
            .filter(([id]) => !['default'].includes(id))
            .map(([id, name]) => (
              <a
                key={id}
                className="hx-btn hx-btn--ghost hx-btn--sm"
                target="_blank"
                rel="noopener noreferrer"
                href={buildUrl('contest_scoreboard_view', { tid: tdoc.docId, view: id })}
              >
                <DownloadIcon className="hx-icon-sm" />{name}
              </a>
            ))}
        </div>
      </div>

      {hints?.isLocked ? (
        <blockquote className="hx-blockquote hx-blockquote--note hx-blockquote--inline">
          <p>{hints.isDone ? t('Please wait until contest host unfreeze the scoreboard.') : t('The scoreboard was frozen.')}</p>
        </blockquote>
      ) : null}

      {!rows.length ? <Empty>{t('No data')}</Empty> : (
        <div className="hx-table-scroll hx-scoreboard-scroll">
          <table className="hx-table hx-rank-table">
            <thead>
              <tr>
                {header.map((column, index) => (
                  <th key={index} className={`hx-rank-head hx-rank-head--${column.type}`}>
                    {column.type === 'problem' && column.raw ? (
                      <Link to="problem_detail" params={{ pid: column.raw }} query={{ tid: tdoc.docId }} title={pdict[column.raw]?.title}>
                        <MultiLine value={column.value} />
                      </Link>
                    ) : <MultiLine value={column.value} />}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, index) => renderCell(cell, row, index))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="hx-scoreboard-foot">
        <span>{t('Scoreboard updated at')} {formatDateTime(new Date())}</span>
        <span>{filteredRows.length} / {body.length} {t('users')}</span>
      </div>
    </ContestShell>
  );
}
