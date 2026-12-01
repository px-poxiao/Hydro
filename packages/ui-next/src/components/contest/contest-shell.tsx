import { useState } from 'react';
import { useUserContext } from '../../context/page-data';
import { useBuildUrl } from '../../hooks/use-build-url';
import { useNow } from '../../hooks/use-now';
import { t } from '../../i18n';
import type { ContestHints, Tdoc, Tsdoc } from '../../types/hydro';
import {
  formatDateTime, formatDuration, formatTimeRange,
  getCountdown, ruleText, splitCountdown,
} from '../../utils/contest';
import {
  CalendarIcon, CheckIcon, ClockIcon, DiscussionIcon,
  EditIcon, FlagIcon, PrintIcon, SettingsIcon, TrophyIcon, UsersIcon,
} from '../icons';
import { Link } from '../link';
import { Badge, Tag } from '../ui';

export type ContestTab = 'desc' | 'problems' | 'scoreboard';

export function ContestHeader({
  tdoc,
  hints,
  active,
  stats,
}: {
  tdoc: Tdoc;
  hints?: ContestHints;
  active: ContestTab;
  stats?: { attend?: number, problems?: number };
}) {
  const params = { tid: tdoc.docId };
  const statusTone = hints?.isOngoing ? 'success' : hints?.isDone ? 'neutral' : 'info';
  const statusText = hints?.isOngoing ? t('Live') : hints?.isDone ? t('Done') : t('Ready');
  const canProblems = hints?.canViewProblems ?? true;
  const canScoreboard = hints?.canViewScoreboard ?? true;

  const tab = (key: ContestTab, label: string, to: string, enabled: boolean) => {
    if (!enabled) {
      return <span className="hx-contest-tab is-disabled" title={t('Not available')}>{label}</span>;
    }
    return (
      <Link
        to={to}
        params={params}
        className={`hx-contest-tab${active === key ? ' is-active' : ''}`}
      >
        {label}
      </Link>
    );
  };

  return (
    <section className="hx-card hx-contest-head">
      <div className="hx-contest-head-top">
        <div className="hx-contest-title-wrap">
          <h2 className="hx-contest-title">{tdoc.title}</h2>
          <div className="hx-contest-subtitle">
            <Badge tone={statusTone as any}>{statusText}</Badge>
            <Tag color="gray">{ruleText(tdoc.rule)}</Tag>
            {tdoc.rated ? <Tag color="purple">Rated</Tag> : null}
            {hints?.isAttended ? <Badge tone="success"><CheckIcon className="hx-badge-icon" />{t('Attended')}</Badge> : null}
          </div>
        </div>
        <div className="hx-contest-stats">
          <div className="hx-contest-stat">
            <span>{t('Partic.')}</span>
            <b>{stats?.attend ?? tdoc.attend ?? 0}</b>
          </div>
          <div className="hx-contest-stat">
            <span>{t('Problems')}</span>
            <b>{stats?.problems ?? tdoc.pids?.length ?? 0}</b>
          </div>
        </div>
      </div>
      <div className="hx-contest-tabs">
        {tab('desc', t('Description'), 'contest_detail', true)}
        {tab('problems', t('Problem List'), 'contest_problemlist', canProblems)}
        {tab('scoreboard', t('Scoreboard'), 'contest_scoreboard', canScoreboard)}
        <div className="hx-contest-tabs-spacer" />
        {hints?.canManage ? (
          <>
            <Link to="contest_edit" params={params} className="hx-contest-tab-action">
              <EditIcon className="hx-icon-sm" />{t('Edit Contest')}
            </Link>
            <Link to="contest_manage" params={params} className="hx-contest-tab-action">
              <SettingsIcon className="hx-icon-sm" />{t('Contest Management')}
            </Link>
          </>
        ) : null}
      </div>
    </section>
  );
}

function CountdownCard({ tdoc, tsdoc, hints }: {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  hints?: ContestHints;
}) {
  const now = useNow(1000, true);
  const countdown = getCountdown(tdoc, tsdoc, now);
  const parts = splitCountdown(countdown.remaining);
  const action = useBuildUrl()('contest_detail', { tid: tdoc.docId });
  const [teamVuid, setTeamVuid] = useState('');

  let text: React.ReactNode = null;
  if (countdown.phase === 'ready') {
    text = <>{'离开始还有 '}{parts.map((part, index) => (
      <span key={`${part.unit}-${index}`} className="hx-countdown-part"><b>{part.value}</b>{part.unit}</span>
    ))}</>;
  } else if (countdown.phase === 'live') {
    text = <>{'离结束还有 '}{parts.map((part, index) => (
      <span key={`${part.unit}-${index}`} className="hx-countdown-part"><b>{part.value}</b>{part.unit}</span>
    ))}</>;
  } else {
    text = <span className="hx-muted">{t('Contest has ended')}</span>;
  }

  return (
    <section className="hx-card hx-side-card">
      <div className="hx-countdown">{text}</div>
      {hints?.isOngoing ? (
        <div className="hx-progress" title={`${Math.round(countdown.progress * 100)}%`}>
          <span style={{ width: `${Math.round(countdown.progress * 100)}%` }} />
        </div>
      ) : null}
      <div className="hx-signup-area">
        {hints?.isAttended ? (
          <div className="hx-signup-done"><CheckIcon className="hx-icon-sm" />{t('Attended')}</div>
        ) : hints?.isDone ? (
          <div className="hx-muted">{t('Contest has ended')}</div>
        ) : !hints?.isLoggedIn ? (
          <Link to="user_login" className="hx-btn hx-btn--primary hx-btn--block">{t('Login to Attend Contest')}</Link>
        ) : hints?.canAttend ? (
          <form method="post" action={action} className="hx-attend-form">
            <input type="hidden" name="operation" value="attend" />
            {hints.allowTeam && hints.teamOptions?.length ? (
              <label className="hx-field">
                <span>{t('Participation mode')}</span>
                <select
                  className="hx-select"
                  value={teamVuid}
                  onChange={(event) => setTeamVuid(event.target.value)}
                >
                  <option value="">{t('Personal Participation')}</option>
                  {hints.teamOptions.map((team) => (
                    <option key={team._id} value={team._id}>{team.displayName}</option>
                  ))}
                </select>
                {teamVuid ? <input type="hidden" name="vuid" value={teamVuid} /> : null}
              </label>
            ) : null}
            {hints.requiresCode ? (
              <label className="hx-field">
                <span>{t('Invitation code')}</span>
                <input name="code" type="text" className="hx-input" autoComplete="off" required />
              </label>
            ) : null}
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--block">{t('Attend Contest')}</button>
          </form>
        ) : (
          <div className="hx-muted">{t('No permission to attend')}</div>
        )}
        {hints?.isOngoing && hints?.isAttended ? (
          <form
            method="post"
            action={action}
            className="hx-early-end"
            onSubmit={(event) => {
              // eslint-disable-next-line no-alert
              if (!window.confirm(t('Confirm end contest early? You will not be able to submit after this.'))) {
                event.preventDefault();
              }
            }}
          >
            <input type="hidden" name="operation" value="early_end" />
            <button type="submit" className="hx-link-btn hx-link-btn--danger">{t('End Contest Early')}</button>
          </form>
        ) : null}
      </div>
    </section>
  );
}

export function ContestInfoCard({ tdoc, tsdoc, ownerName, ownerIsRoot }: {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  ownerName?: string;
  ownerIsRoot?: boolean;
}) {
  return (
    <section className="hx-card hx-side-card">
      <div className="hx-info-row"><span>{t('Contest ID')}</span><b>{tdoc.docId}</b></div>
      <div className="hx-info-row">
        <span>{t('Contest host')}</span>
        <b className={ownerIsRoot ? 'hx-user-root' : undefined}>{ownerName || `#${tdoc.owner}`}</b>
      </div>
      <div className="hx-info-row"><span>{t('Rule')}</span><b><Tag color="gray">{ruleText(tdoc.rule)}</Tag></b></div>
      <div className="hx-info-row"><span>{t('Start at')}</span><b>{formatDateTime(tsdoc?.startAt || tdoc.beginAt)}</b></div>
      <div className="hx-info-row"><span>{t('End at')}</span><b>{formatDateTime(tsdoc?.endAt || tdoc.endAt)}</b></div>
      <div className="hx-info-row"><span>{t('Duration')}</span><b>{formatDuration(tdoc)}</b></div>
    </section>
  );
}

export function ContestNavCard({ tdoc, hints }: { tdoc: Tdoc, hints?: ContestHints }) {
  const params = { tid: tdoc.docId };
  const user = useUserContext() as any;
  return (
    <section className="hx-card hx-side-card hx-side-nav">
      {hints?.canViewProblems ? (
        <Link to="contest_problemlist" params={params} className="hx-side-nav-link">
          <FlagIcon className="hx-icon-sm" />{t('Problem List')}
        </Link>
      ) : null}
      {hints?.canViewScoreboard ? (
        <Link to="contest_scoreboard" params={params} className="hx-side-nav-link">
          <TrophyIcon className="hx-icon-sm" />{t('Scoreboard')}
        </Link>
      ) : null}
      <Link to="discussion_node" params={{ type: 'contest', name: tdoc.docId }} className="hx-side-nav-link">
        <DiscussionIcon className="hx-icon-sm" />{t('Discussion')}
      </Link>
      {hints?.canViewAllRecord ? (
        <Link to="record_main" query={{ tid: tdoc.docId }} className="hx-side-nav-link">
          <FlagIcon className="hx-icon-sm" />{t('All Submissions')}
        </Link>
      ) : null}
      {hints?.canViewSelfRecord ? (
        <Link to="record_main" query={{ tid: tdoc.docId, uidOrName: user?._id }} className="hx-side-nav-link">
          <FlagIcon className="hx-icon-sm" />{t('My Submissions')}
        </Link>
      ) : null}
      {tdoc.allowPrint && (hints?.isAttended || hints?.canManage) ? (
        <Link to="contest_print" params={params} className="hx-side-nav-link">
          <PrintIcon className="hx-icon-sm" />{t('Print')}
        </Link>
      ) : null}
      {hints?.canManage ? (
        <>
          <Link to="contest_edit" params={params} className="hx-side-nav-link">
            <EditIcon className="hx-icon-sm" />{t('Edit Contest')}
          </Link>
          <Link to="contest_manage" params={params} className="hx-side-nav-link">
            <SettingsIcon className="hx-icon-sm" />{t('Contest Management')}
          </Link>
        </>
      ) : null}
    </section>
  );
}

export function ContestShell({
  tdoc,
  tsdoc,
  hints,
  active,
  wide,
  stats,
  ownerName,
  ownerIsRoot,
  children,
  sidebar = true,
}: {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  hints?: ContestHints;
  active: ContestTab;
  wide?: boolean;
  stats?: { attend?: number, problems?: number };
  ownerName?: string;
  ownerIsRoot?: boolean;
  children: React.ReactNode;
  sidebar?: boolean;
}) {
  return (
    <div className="hx-contest-page">
      <ContestHeader tdoc={tdoc} hints={hints} active={active} stats={stats} />
      <div className={`hx-contest-body${wide ? ' is-wide' : ''}`}>
        <div className="hx-card hx-contest-main">{children}</div>
        {sidebar ? (
          <aside className="hx-contest-side">
            <CountdownCard tdoc={tdoc} tsdoc={tsdoc} hints={hints} />
            <ContestInfoCard tdoc={tdoc} tsdoc={tsdoc} ownerName={ownerName} ownerIsRoot={ownerIsRoot} />
            <ContestNavCard tdoc={tdoc} hints={hints} />
          </aside>
        ) : null}
      </div>
    </div>
  );
}

export function ContestMetaLine({ tdoc, tsdoc }: { tdoc: Tdoc, tsdoc?: Tsdoc | null }) {
  return (
    <div className="hx-contest-meta">
      <span><CalendarIcon className="hx-icon-sm" />{formatTimeRange(tdoc, tsdoc)}</span>
      <span><ClockIcon className="hx-icon-sm" />{formatDuration(tdoc)}</span>
      <span><UsersIcon className="hx-icon-sm" />{tdoc.attend || 0} {t('participants')}</span>
    </div>
  );
}
