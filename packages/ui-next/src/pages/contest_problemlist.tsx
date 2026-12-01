import { useMemo } from 'react';
import { ContestShell } from '../components/contest/contest-shell';
import { SendIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Badge, Empty } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Pdoc, Rdoc, ScratchDoc, Tdoc, Tsdoc, UiHints, UserDoc } from '../types/hydro';
import {
  alphabet, formatDateTime, getScoreColor,
  objectIdDate, STATUS_SHORT, statusClass,
} from '../utils/contest';
import { isRootUser } from '../utils/user';

interface Tcdoc {
  _id: string;
  owner: number;
  subject: number;
  content: string;
  reply?: { _id: string, content: string }[];
}

interface ContestProblemListArgs {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  pdict: Record<string, Pdoc>;
  psdict: Record<string, ScratchDoc>;
  rdict: Record<string, Rdoc>;
  rdocs: Rdoc[];
  udict?: Record<string, UserDoc>;
  tcdocs: Tcdoc[];
  showScore?: boolean;
  correction?: Record<string, ScratchDoc>;
  canViewRecord?: boolean;
  uiHints?: UiHints;
}

function StatusBadge({ status, score, showScore }: { status?: number, score?: number, showScore?: boolean }) {
  if (status === undefined) return <span className="hx-muted">-</span>;
  return (
    <Badge tone={statusClass(status) === 'pass' ? 'success' : statusClass(status) === 'progress' ? 'info' : 'danger'}>
      {STATUS_SHORT[status] || String(status)}
      {showScore && score !== undefined ? <b className="hx-badge-score" style={{ color: getScoreColor(score) }}>{score}</b> : null}
    </Badge>
  );
}

export default function ContestProblemList() {
  const args = usePageData().args as unknown as ContestProblemListArgs;
  const {
    tdoc, tsdoc, pdict = {}, psdict = {}, rdict = {}, rdocs = [], udict = {}, tcdocs = [],
    showScore = false, correction = {}, canViewRecord = true, uiHints,
  } = args;
  const hints = uiHints?.contest;
  const buildUrl = useBuildUrl();
  useDocumentTitle(`${tdoc.title} - ${t('Problem List')}`);

  const problems = useMemo(() => (tdoc.pids || []).map((pid, index) => {
    const ps = psdict[pid] || {};
    const rdoc = ps.rid ? rdict[ps.rid] : null;
    const score = showScore
      ? ((tdoc.score?.[pid] ?? 100) * (ps.score ?? 0)) / 100
      : (ps.penaltyScore ?? ps.score);
    return {
      pid,
      index,
      letter: alphabet(index),
      pdoc: pdict[pid],
      status: rdoc?.status ?? ps.status,
      score,
      rid: ps.rid,
      correction: correction[pid]?.rid,
    };
  }), [tdoc, pdict, psdict, rdict, showScore, correction]);

  const subjectText = (subject: number) => {
    if (subject === 0) return t('General Issue');
    if (subject === -1) return t('Technical Issue');
    const index = tdoc.pids?.indexOf(subject) ?? -1;
    return `${alphabet(index)}. ${pdict[subject]?.title || ''}`;
  };

  return (
    <ContestShell
      tdoc={tdoc}
      tsdoc={tsdoc}
      hints={hints}
      active="problems"
      stats={{ attend: tdoc.attend, problems: tdoc.pids?.length }}
      ownerName={udict[tdoc.owner]?.displayName || udict[tdoc.owner]?.uname}
      ownerIsRoot={isRootUser(udict[tdoc.owner])}
    >
      <section className="hx-problem-table-wrap">
        <h3 className="hx-block-title">{t('Problem List')}</h3>
        <table className="hx-table hx-problem-table">
          <thead>
            <tr>
              <th style={{ width: 110 }}>{t('Status')}</th>
              <th style={{ width: 64 }}>{t('No.')}</th>
              <th>{t('Problem')}</th>
              <th style={{ width: 78 }}>{t('Score')}</th>
              <th style={{ width: 84 }}>{t('Action')}</th>
            </tr>
          </thead>
          <tbody>
            {problems.map((item) => (
              <tr key={item.pid}>
                <td><StatusBadge status={item.status} score={item.score} showScore={showScore} /></td>
                <td><span className="hx-problem-letter">{item.letter}</span></td>
                <td className="hx-problem-name">
                  <Link to="problem_detail" params={{ pid: item.pid }} query={{ tid: tdoc.docId }}>
                    {item.pdoc?.title || `#${item.pid}`}
                  </Link>
                </td>
                <td>{tdoc.score?.[item.pid] ?? 100}</td>
                <td>
                  <Link
                    to="problem_submit"
                    params={{ pid: item.pid }}
                    query={{ tid: tdoc.docId }}
                    className="hx-btn hx-btn--ghost hx-btn--xs"
                  >
                    {t('Submit')}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="hx-submission-section">
        <h3 className="hx-block-title">{t('Submissions')}</h3>
        {!canViewRecord ? (
          <Empty>{t('According to the contest rules, you cannot view your submission details at current.')}</Empty>
        ) : !rdocs.length ? (
          <Empty>{t('Oh, there is no submission!')}</Empty>
        ) : (
          <div className="hx-table-scroll">
            <table className="hx-table">
              <thead>
                <tr>
                  <th>{t('Status')}</th>
                  <th>{t('Problem')}</th>
                  <th>{t('Score')}</th>
                  <th>{t('Time')}</th>
                  <th>{t('Memory')}</th>
                  <th>{t('Language')}</th>
                  <th>{t('Submit At')}</th>
                </tr>
              </thead>
              <tbody>
                {rdocs.map((rdoc) => {
                  const index = tdoc.pids?.indexOf(rdoc.pid as number) ?? -1;
                  return (
                    <tr key={rdoc._id}>
                      <td>
                        <Link to="record_detail" params={{ rid: rdoc._id }}>
                          <StatusBadge status={rdoc.status} score={rdoc.score} showScore />
                        </Link>
                      </td>
                      <td>
                        <span className="hx-problem-letter hx-problem-letter--sm">{alphabet(index)}</span>
                        {pdict[rdoc.pid as number]?.title || '-'}
                      </td>
                      <td style={{ color: getScoreColor(rdoc.score), fontWeight: 600 }}>{rdoc.score ?? '-'}</td>
                      <td>{rdoc.time != null ? `${rdoc.time}ms` : '-'}</td>
                      <td>{rdoc.memory != null ? `${Math.round(rdoc.memory / 1024)}MB` : '-'}</td>
                      <td>{rdoc.lang || '-'}</td>
                      <td>{formatDateTime(objectIdDate(rdoc._id))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="hx-clarification-section">
        <h3 className="hx-block-title">{t('Contest Clarifications')}</h3>
        {!tcdocs.length ? (
          <Empty>{t('Oh, there is no clarification!')}</Empty>
        ) : (
          <ul className="hx-clarification-list">
            {tcdocs.map((doc) => (
              <li key={doc._id} className="hx-clarification-item">
                <div className="hx-clarification-head">
                  <b>{subjectText(doc.subject)}</b>
                  <span>{doc.owner === 0 ? t('Jury') : `#${doc.owner}`} · {formatDateTime(objectIdDate(doc._id))}</span>
                </div>
                <Markdown className="hx-clarification-body">{doc.content}</Markdown>
                {doc.reply?.length ? (
                  <ul className="hx-clarification-replies">
                    {doc.reply.map((reply) => (
                      <li key={reply._id}>
                        <span className="hx-clarification-reply-label">{t('Jury')} · {formatDateTime(objectIdDate(reply._id))}</span>
                        <Markdown>{reply.content}</Markdown>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {hints?.isAttended && hints?.isOngoing ? (
          <form method="post" action={buildUrl('contest_problemlist', { tid: tdoc.docId })} className="hx-clarification-form">
            <input type="hidden" name="operation" value="clarification" />
            <h4>{t('Send Clarification Request')}</h4>
            <label className="hx-field">
              <span>{t('Subject')}</span>
              <select name="subject" className="hx-select" defaultValue="0">
                <option value="0">{t('General Issue')}</option>
                <option value="-1">{t('Technical Issue')}</option>
                {(tdoc.pids || []).map((pid, index) => (
                  <option key={pid} value={pid}>{alphabet(index)}. {pdict[pid]?.title}</option>
                ))}
              </select>
            </label>
            <label className="hx-field">
              <span>{t('Content')}</span>
              <textarea name="content" className="hx-textarea" rows={4} required />
            </label>
            <button type="submit" className="hx-btn hx-btn--primary">
              <SendIcon className="hx-icon-sm" />{t('Submit')}
            </button>
          </form>
        ) : null}
      </section>
    </ContestShell>
  );
}
