import { SendIcon, TrophyIcon, UserIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Empty, Pagination, Tag } from '../components/ui';
import { usePageData, useUserContext } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type {
  Pdoc, UiHints, UserDoc,
} from '../types/hydro';
import { formatDateTime, objectIdDate } from '../utils/contest';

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
  page?: number;
  sid?: string;
  udict?: Record<string, UserDoc>;
  pssdict?: Record<string, { vote?: number }>;
  uiHints?: UiHints;
}

function VoteBox({ solution, canVote, myVote, action }: {
  solution: SolutionDoc;
  canVote: boolean;
  myVote?: number;
  action: string;
}) {
  if (!canVote) {
    return <div className="hx-solution-vote"><b>{solution.vote || 0}</b><span>{t('Votes')}</span></div>;
  }
  return (
    <div className="hx-solution-vote">
      <form method="post" action={action}>
        <input type="hidden" name="operation" value="upvote" />
        <input type="hidden" name="psid" value={solution._id} />
        <button type="submit" className={`hx-solution-vote-btn${myVote === 1 ? ' is-active' : ''}`} title={t('Upvote')}>▲</button>
      </form>
      <b>{solution.vote || 0}</b>
      <form method="post" action={action}>
        <input type="hidden" name="operation" value="downvote" />
        <input type="hidden" name="psid" value={solution._id} />
        <button type="submit" className={`hx-solution-vote-btn${myVote === -1 ? ' is-active' : ''}`} title={t('Downvote')}>▼</button>
      </form>
    </div>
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
  const pid = pdoc.pid || pdoc.docId;
  const action = buildUrl('problem_solution', { pid });

  useDocumentTitle(`${t('Solutions')} - ${pdoc.title}`);

  const canManage = (solution: SolutionDoc) => {
    if (hints?.canDelete) return true;
    return hints?.canDeleteSelf && solution.owner === user?._id;
  };

  return (
    <div className="hx-page hx-solution-page">
      <section className="hx-card hx-solution-head">
        <div>
          <h1 className="hx-page-title">{t('{0} solutions', pscount)}</h1>
          <p className="hx-page-subtitle">
            <Link to="problem_detail" params={{ pid }}>{pdoc.title}</Link>
          </p>
        </div>
        <Link to="problem_detail" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--sm">
          <TrophyIcon className="hx-icon-sm" />{t('Back to problem')}
        </Link>
      </section>

      <div className="hx-solution-layout">
        <div className="hx-solution-main">
          {hints?.canCreate && !sid ? (
            <section className="hx-card hx-solution-editor">
              <h3 className="hx-block-title">{t('Write Your Solution')}</h3>
              <form method="post" action={action} className="hx-solution-form">
                <input type="hidden" name="operation" value="submit" />
                <label className="hx-field">
                  <span>{t('Content')}</span>
                  <textarea name="content" className="hx-textarea" rows={7} required placeholder={t('Write in Markdown...')} />
                </label>
                <button type="submit" className="hx-btn hx-btn--primary">
                  <SendIcon className="hx-icon-sm" />{t('Share')}
                </button>
              </form>
            </section>
          ) : null}

          {!psdocs.length ? (
            <section className="hx-card"><Empty>{t('No solutions so far...')}</Empty></section>
          ) : psdocs.map((solution) => {
            const udoc = udict[solution.owner];
            const pss = pssdict[solution._id] || {};
            const own = solution.owner === user?._id;
            return (
              <article key={solution._id} className="hx-card hx-solution-item">
                <div className="hx-solution-item-head">
                  <VoteBox solution={solution} canVote={!!hints?.canVote} myVote={pss.vote} action={action} />
                  <div className="hx-solution-author">
                    {udoc ? (
                      <Link to="user_detail" params={{ uid: udoc._id || solution.owner }}>
                        <UserIcon className="hx-icon-sm" />{udoc.displayName || udoc.uname}
                      </Link>
                    ) : <span>#{solution.owner}</span>}
                    <span>{formatDateTime(objectIdDate(solution._id))}</span>
                    {own ? <Tag color="teal">{t('You')}</Tag> : null}
                  </div>
                  {canManage(solution) ? (
                    <form
                      method="post"
                      action={action}
                      className="hx-solution-delete"
                      onSubmit={(event) => {
                        // eslint-disable-next-line no-alert
                        if (!window.confirm(t('Delete this solution?'))) event.preventDefault();
                      }}
                    >
                      <input type="hidden" name="operation" value="delete_solution" />
                      <input type="hidden" name="psid" value={solution._id} />
                      <button type="submit" className="hx-link-btn hx-link-btn--danger">{t('Delete')}</button>
                    </form>
                  ) : null}
                </div>
                <Markdown className="hx-solution-content">{solution.content}</Markdown>

                {solution.reply?.length ? (
                  <ul className="hx-solution-replies">
                    {solution.reply.map((reply) => {
                      const replyUser = udict[reply.owner];
                      return (
                        <li key={reply._id}>
                          <div className="hx-solution-reply-head">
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
                  <details className="hx-solution-reply-form">
                    <summary>{t('Reply')}</summary>
                    <form method="post" action={action}>
                      <input type="hidden" name="operation" value="reply" />
                      <input type="hidden" name="psid" value={solution._id} />
                      <textarea name="content" className="hx-textarea" rows={3} required placeholder={t('Write a reply...')} />
                      <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">{t('Reply')}</button>
                    </form>
                  </details>
                ) : null}
              </article>
            );
          })}

          {!sid ? <Pagination current={page} total={pcount} to="problem_solution" params={{ pid }} /> : null}
          {sid ? (
            <Link to="problem_solution" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--block">
              {t('View all {0} solutions', pscount)}
            </Link>
          ) : null}
        </div>

        <aside className="hx-solution-side">
          <section className="hx-card hx-problem-side-card">
            <h3 className="hx-block-title">{t('Problem')}</h3>
            <div className="hx-info-row"><span>{t('ID')}</span><b>{pdoc.pid || pdoc.docId}</b></div>
            <div className="hx-info-row"><span>{t('Title')}</span><b>{pdoc.title}</b></div>
            <div className="hx-info-row"><span>{t('Solutions')}</span><b>{pscount}</b></div>
            <Link to="problem_detail" params={{ pid }} className="hx-btn hx-btn--ghost hx-btn--block">
              {t('Back to problem')}
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
