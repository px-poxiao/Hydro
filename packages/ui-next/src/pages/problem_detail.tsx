import { useMemo } from 'react';
import {
  CheckIcon, EditIcon, FileIcon, FlagIcon, SendIcon, StarIcon, TrophyIcon,
} from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { RecordStatusBadge } from '../components/record-status';
import { Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type {
  Pdoc, ScratchDoc, Tdoc, Tsdoc, UiHints, UserDoc,
} from '../types/hydro';
import {
  alphabet, getScoreColor, ruleText,
} from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface StatementEntry {
  name?: string;
  lang?: string;
  content?: string;
  file?: string;
  render?: any;
}

interface ProblemDetailArgs {
  pdoc: Pdoc;
  udoc?: UserDoc;
  psdoc?: ScratchDoc | null;
  owner_udoc?: UserDoc | null;
  tdoc?: Tdoc | null;
  tsdoc?: Tsdoc | null;
  mode: 'normal' | 'contest' | 'view' | 'correction' | 'none';
  statements?: StatementEntry[];
  stmtLangs?: string[];
  preferredLang?: string;
  activeLang?: string;
  stmtFiles?: string[];
  solutionCount?: number;
  discussionCount?: number;
  uiHints?: UiHints;
}

const LANG_NAMES: Record<string, string> = {
  zh: '中文',
  en: 'English',
  ja: '日本語',
};

function langName(lang?: string): string {
  if (!lang) return '';
  return LANG_NAMES[lang] || LANG_NAMES[lang.split('_')[0]] || lang;
}

function pickStatement(args: ProblemDetailArgs, lang: string, file?: string | null) {
  const statements = args.statements || [];
  if (statements.length) {
    let candidates = statements.filter((entry) => entry.lang === lang);
    if (!candidates.length) candidates = statements.filter((entry) => entry.lang?.startsWith(lang));
    if (!candidates.length) candidates = statements;
    const entry = (file && candidates.find((item) => item.name === file)) || candidates[0];
    if (entry) {
      if (typeof entry.render === 'string') return { html: entry.render };
      if (entry.render?.html) return { html: entry.render.html };
      if (entry.content) return { markdown: entry.content };
    }
  }

  const content = args.pdoc?.content;
  if (!content) return {};
  if (args.pdoc.html) return { html: content };
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const value = parsed[lang] || parsed[lang?.split('_')[0]] || Object.values(parsed)[0];
      if (typeof value === 'string') return { markdown: value };
    }
    if (Array.isArray(parsed)) {
      const value = parsed.find((item: any) => item?.lang === lang) || parsed[0];
      if (typeof value === 'string') return { markdown: value };
      if (value?.content) return { markdown: value.content };
    }
  } catch {
    // Legacy markdown content.
  }
  return { markdown: content };
}

function problemType(config: any): string {
  const type = typeof config === 'string' ? 'unknown' : config?.type || 'default';
  const map: Record<string, string> = {
    default: t('Traditional'),
    objective: t('Objective'),
    submit_answer: t('Submit Answer'),
    remote_judge: t('Remote Judge'),
    unknown: t('Unknown'),
  };
  return map[type] || type;
}

export default function ProblemDetail() {
  const pageData = usePageData();
  const args = pageData.args as unknown as ProblemDetailArgs;
  const {
    pdoc, udoc, psdoc, tdoc, tsdoc, mode = 'normal',
    stmtLangs = [], activeLang = '', stmtFiles = [], owner_udoc, uiHints,
  } = args;
  const hints = uiHints?.problem;
  const buildUrl = useBuildUrl();
  const pid = pdoc.pid || pdoc.docId;
  const tid = tdoc?.docId;
  const config = pdoc.config;
  const isContest = !!tdoc;
  const contestIndex = tdoc?.pids?.indexOf(pdoc.docId) ?? -1;
  const modeAllowsSubmit = !isContest || mode === 'contest' || mode === 'correction';

  const query = useMemo(() => {
    try {
      return new URL(pageData.url, window.location.origin).searchParams;
    } catch {
      return new URLSearchParams();
    }
  }, [pageData.url]);
  const currentFile = query.get('file');
  const statement = useMemo(
    () => pickStatement(args, activeLang || stmtLangs[0] || '', currentFile),
    [args, activeLang, stmtLangs, currentFile],
  );

  useDocumentTitle(pdoc.title);

  const submitQuery: Record<string, string> = isContest && modeAllowsSubmit && tid ? { tid } : {};
  const detailQuery: Record<string, string> = isContest && tid ? { tid } : {};
  const info = (config && typeof config === 'object') ? config : {};
  const timeText = info.timeMin !== undefined
    ? (info.timeMin === info.timeMax ? `${info.timeMin}ms` : `${info.timeMin}~${info.timeMax}ms`)
    : '';
  const memoryText = info.memoryMin !== undefined
    ? (info.memoryMin === info.memoryMax ? `${info.memoryMin}MiB` : `${info.memoryMin}~${info.memoryMax}MiB`)
    : '';
  const detailHref = buildUrl('problem_detail', { pid }, detailQuery);
  const showStar = !isContest && uiHints?.isLoggedIn;
  const status = psdoc?.status;

  return (
    <div className="hx-page hx-problem-detail-page">
      <section className="hx-card hx-problem-detail-head">
        <div className="hx-problem-detail-title-row">
          <div className="hx-problem-detail-title">
            <span className="hx-problem-detail-index">
              {isContest && contestIndex >= 0 ? alphabet(contestIndex) : `#${pid}`}
            </span>
            <h1>{pdoc.title}</h1>
            {status !== undefined ? <RecordStatusBadge status={status} score={psdoc?.score} showScore /> : null}
            {showStar ? (
              <form method="post" action={detailHref} className="hx-problem-star-form">
                <input type="hidden" name="operation" value="star" />
                <input type="hidden" name="star" value={psdoc?.star ? 'false' : 'true'} />
                <button type="submit" className={`hx-star-btn${psdoc?.star ? ' is-active' : ''}`} title={psdoc?.star ? t('Unstar') : t('Star')}>
                  <StarIcon filled={!!psdoc?.star} />
                </button>
              </form>
            ) : null}
          </div>
          {isContest && tdoc?.pids?.length ? (
            <div className="hx-contest-problem-nav">
              <Link to="contest_problemlist" params={{ tid }} className="hx-contest-problem-nav-home">
                <TrophyIcon className="hx-icon-sm" />{t('Problem List')}
              </Link>
              {tdoc.pids.map((problemId, index) => {
                const problemStatus = tsdoc?.detail?.[problemId]?.status;
                const cls = problemStatus === 1 ? 'pass' : problemStatus ? 'fail' : '';
                return (
                  <Link
                    key={problemId}
                    to="problem_detail"
                    params={{ pid: problemId }}
                    query={{ tid }}
                    className={`hx-contest-problem-nav-item${cls ? ` is-${cls}` : ''}${problemId === pdoc.docId ? ' is-active' : ''}`}
                  >
                    {alphabet(index)}
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>
        <div className="hx-problem-meta">
          {!isContest ? <span>{t('ID')}: {pdoc.docId}</span> : null}
          <Tag color="gray">{problemType(config)}</Tag>
          {timeText ? <span>{timeText}</span> : null}
          {memoryText ? <span>{memoryText}</span> : null}
          {pdoc.tag?.map((tag) => <Tag key={tag} color="teal">{tag}</Tag>)}
          {isContest && tdoc ? (
            <span className="hx-problem-contest-ref">
              <Link to="contest_detail" params={{ tid }}>{tdoc.title}</Link>
              <Tag color="purple">{ruleText(tdoc.rule)}</Tag>
            </span>
          ) : null}
        </div>
      </section>

      <div className="hx-problem-detail-layout">
        <section className="hx-card hx-problem-statement">
          {stmtLangs.length > 1 ? (
            <div className="hx-statement-tabs">
              {stmtLangs.map((lang) => (
                <Link
                  key={lang}
                  to="problem_detail"
                  params={{ pid }}
                  query={{ ...detailQuery, lang }}
                  className={`hx-statement-tab${lang === activeLang ? ' is-active' : ''}`}
                >
                  {langName(lang)}
                </Link>
              ))}
            </div>
          ) : null}
          {stmtFiles.length > 1 ? (
            <div className="hx-statement-tabs hx-statement-tabs--files">
              {stmtFiles.map((file) => (
                <Link
                  key={file}
                  to="problem_detail"
                  params={{ pid }}
                  query={{ ...detailQuery, lang: activeLang, file }}
                  className={`hx-statement-tab${(currentFile || stmtFiles[0]) === file ? ' is-active' : ''}`}
                >
                  {file}
                </Link>
              ))}
            </div>
          ) : null}

          {isContest && (mode === 'view' || mode === 'correction') ? (
            <blockquote className="hx-blockquote hx-blockquote--note">
              <p>{mode === 'view'
                ? t('You cannot submit for this problem because the contest is ended.')
                : t('The contest is ended. New submissions will be treated as correction submissions.')}</p>
            </blockquote>
          ) : null}

          {typeof config === 'string' ? (
            <blockquote className="hx-blockquote hx-blockquote--warn"><p>{config}</p></blockquote>
          ) : null}
          {config?.langs && !config.langs.length ? (
            <blockquote className="hx-blockquote hx-blockquote--warn">
              <p>{t('No submission language available for this problem.')}</p>
            </blockquote>
          ) : null}

          {statement.html ? (
            <div className="hx-markdown" dangerouslySetInnerHTML={{ __html: statement.html }} />
          ) : statement.markdown ? (
            <Markdown className="hx-problem-statement-body">{statement.markdown}</Markdown>
          ) : (
            <div className="hx-empty">
              <p>{t('The statement is not available in the new UI yet.')}</p>
              <a className="hx-btn hx-btn--ghost hx-btn--sm" href="?ui=legacy">{t('Open classic UI')}</a>
            </div>
          )}
        </section>

        <aside className="hx-problem-detail-side">
          <section className="hx-card hx-problem-side-card">
            <h3 className="hx-block-title">{t('Actions')}</h3>
            <div className="hx-problem-actions">
              {hints?.canSubmit && modeAllowsSubmit ? (
                <Link to="problem_submit" params={{ pid }} query={submitQuery} className="hx-btn hx-btn--primary hx-btn--block">
                  <SendIcon className="hx-icon-sm" />{t('Submit')}
                </Link>
              ) : null}
              {isContest && mode !== 'contest' ? (
                <Link to="problem_detail" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--block">
                  <FlagIcon className="hx-icon-sm" />{t('Open in Problem Set')}
                </Link>
              ) : null}
              {hints?.canViewDiscussion ? (
                <Link to="discussion_node" params={{ type: 'problem', name: pdoc.docId }} className="hx-side-nav-link">
                  <FlagIcon className="hx-icon-sm" />{t('Discussion')}{args.discussionCount !== undefined ? ` (${args.discussionCount})` : ''}
                </Link>
              ) : null}
              {hints?.canViewSolution ? (
                <Link to="problem_solution" params={{ pid }} className="hx-side-nav-link">
                  <CheckIcon className="hx-icon-sm" />{t('Solutions')}{args.solutionCount !== undefined ? ` (${args.solutionCount})` : ''}
                </Link>
              ) : null}
              <Link to="problem_files" params={{ pid }} className="hx-side-nav-link">
                <FileIcon className="hx-icon-sm" />{t('Files')}
              </Link>
              <Link to="problem_statistics" params={{ pid }} className="hx-side-nav-link">
                <TrophyIcon className="hx-icon-sm" />{t('Statistics')}
              </Link>
              {hints?.canEdit ? (
                <Link to="problem_edit" params={{ pid }} className="hx-side-nav-link">
                  <EditIcon className="hx-icon-sm" />{t('Edit')}
                </Link>
              ) : null}
              {hints?.canRejudge && !isContest ? (
                <form method="post" action={detailHref}>
                  <input type="hidden" name="operation" value="rejudge" />
                  <button type="submit" className="hx-side-nav-link hx-side-nav-button">
                    <FlagIcon className="hx-icon-sm" />{t('Rejudge all submissions')}
                  </button>
                </form>
              ) : null}
            </div>
          </section>

          <section className="hx-card hx-problem-side-card">
            <h3 className="hx-block-title">{t('Information')}</h3>
            <div className="hx-info-row"><span>{t('Type')}</span><b>{problemType(config)}</b></div>
            {timeText ? <div className="hx-info-row"><span>{t('Time Limit')}</span><b>{timeText}</b></div> : null}
            {memoryText ? <div className="hx-info-row"><span>{t('Memory Limit')}</span><b>{memoryText}</b></div> : null}
            <div className="hx-info-row">
              <span>{t('Uploaded By')}</span>
              <b>
                {owner_udoc || udoc ? (
                  <Link to="user_detail" params={{ uid: (owner_udoc || udoc)!._id }} className={`hx-info-user${rootUserClass(owner_udoc || udoc)}`}>
                    {(owner_udoc || udoc)!.displayName || (owner_udoc || udoc)!.uname}
                  </Link>
                ) : '-'}
              </b>
            </div>
            {!isContest ? (
              <>
                <div className="hx-info-row"><span>{t('Tried')}</span><b>{pdoc.nSubmit ?? 0}</b></div>
                <div className="hx-info-row"><span>{t('Accepted')}</span><b>{pdoc.nAccept ?? 0}</b></div>
                {pdoc.difficulty ? (
                  <div className="hx-info-row">
                    <span>{t('Difficulty')}</span>
                    <b style={{ color: getScoreColor(Number(pdoc.difficulty) * 10) }}>{pdoc.difficulty}</b>
                  </div>
                ) : null}
              </>
            ) : null}
            {status !== undefined ? (
              <div className="hx-info-row"><span>{t('Status')}</span><b><RecordStatusBadge status={status} score={psdoc?.score} showScore /></b></div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
