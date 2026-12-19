/* eslint-disable max-len */
import { useMemo, useState } from 'react';
import { SendIcon, TrophyIcon } from '../components/icons';
import { Link } from '../components/link';
import { Empty, Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Tdoc, UiHints } from '../types/hydro';

interface ContestEditArgs {
  tdoc?: Tdoc;
  rules: Record<string, string>;
  duration?: number;
  pids?: string;
  beginAt?: string;
  uiHints?: UiHints;
  ticketType?: string;
  canSetTicketType?: boolean;
}

const pad = (value: number) => String(value).padStart(2, '0');

function splitDate(value?: string) {
  const date = value ? new Date(value) : new Date();
  const source = Number.isNaN(date.getTime()) ? new Date() : date;
  return {
    date: `${source.getFullYear()}-${pad(source.getMonth() + 1)}-${pad(source.getDate())}`,
    time: `${pad(source.getHours())}:${pad(source.getMinutes())}`,
  };
}

function validateHours(input: HTMLInputElement) {
  input.setCustomValidity(input.valueAsNumber <= 0 ? t('Duration must be positive') : '');
}

function endAtText(date: string, time: string, hours: number): string {
  const start = new Date(`${date}T${time}:00`);
  if (Number.isNaN(start.getTime())) return '-';
  const end = new Date(start.getTime() + (Number(hours) || 0) * 3600 * 1000);
  return `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())} ${pad(end.getHours())}:${pad(end.getMinutes())}`;
}

export default function ContestEdit() {
  const args = usePageData().args as unknown as ContestEditArgs;
  const {
    tdoc, rules = {}, duration: initialDuration = 2, pids = '', beginAt, uiHints,
    ticketType: initialTicketType = 'normal', canSetTicketType = false,
  } = args;
  const hints = uiHints?.contestEdit;
  const isCreate = !tdoc;
  const buildUrl = useBuildUrl();
  const initialBegin = splitDate(beginAt || tdoc?.beginAt);
  const initialLock = tdoc?.lockAt && tdoc.endAt
    ? Math.max(0, Math.round((new Date(tdoc.endAt).getTime() - new Date(tdoc.lockAt).getTime()) / 60000))
    : '';

  const [rule, setRule] = useState(tdoc?.rule || Object.keys(rules)[0] || 'acm');
  const [ticketType, setTicketType] = useState(initialTicketType || 'normal');
  const [title, setTitle] = useState(tdoc?.title || '');
  const [beginDate, setBeginDate] = useState(initialBegin.date);
  const [beginTime, setBeginTime] = useState(initialBegin.time);
  const [duration, setDuration] = useState(String(initialDuration ?? 2));
  const [problemIds, setProblemIds] = useState(pids || tdoc?.pids?.join(',') || '');
  const [content, setContent] = useState(tdoc?.content || '');
  const [maintainer, setMaintainer] = useState((tdoc?.maintainer || []).join(', '));
  const [permission, setPermission] = useState(
    tdoc?.assign?.length ? 'assign' : (hints?.invitationCode ? 'invite' : 'public'),
  );
  const [assign, setAssign] = useState((tdoc?.assign || []).join(', '));
  const [code, setCode] = useState(hints?.invitationCode || '');
  const [langs, setLangs] = useState((tdoc?.langs || []).join(', '));
  const [rated, setRated] = useState(tdoc?.rated ?? true);
  const [autoHide, setAutoHide] = useState(hints?.canAutoHide ? (tdoc?.autoHide ?? true) : false);
  const [allowViewCode, setAllowViewCode] = useState(tdoc?.allowViewCode ?? true);
  const [allowPrint, setAllowPrint] = useState(tdoc?.allowPrint ?? false);
  const [allowTeam, setAllowTeam] = useState(tdoc?.allowTeam ?? false);
  const [keepScoreboardHidden, setKeepScoreboardHidden] = useState(tdoc?.keepScoreboardHidden ?? false);
  const [lock, setLock] = useState(initialLock ? String(initialLock) : '');
  const [contestDuration, setContestDuration] = useState(tdoc?.duration ? String(tdoc.duration) : '');

  const action = isCreate
    ? buildUrl('contest_create')
    : buildUrl('contest_edit', { tid: tdoc?.docId || '' });
  const files = hints?.files || [];
  const endText = useMemo(() => endAtText(beginDate, beginTime, Number(duration)), [beginDate, beginTime, duration]);
  const ruleSettings = {
    lock: ['acm', 'ioi', 'strictioi'].includes(rule),
    flexible: ['oi', 'ioi', 'ledo', 'strictioi'].includes(rule),
    keepHidden: ['oi', 'strictioi'].includes(rule),
  };

  useDocumentTitle(isCreate ? t('Create Contest') : `${t('Edit Contest')} - ${tdoc?.title || ''}`);

  return (
    <div className="hx-page hx-edit-page">
      <section className="hx-card hx-edit-head">
        <div>
          <h1 className="hx-page-title">{isCreate ? t('Create Contest') : t('Edit Contest')}</h1>
          <p className="hx-page-subtitle">{isCreate ? t('Create a new contest.') : tdoc?.title}</p>
        </div>
        {!isCreate ? (
          <Link to="contest_detail" params={{ tid: tdoc?.docId }} className="hx-btn hx-btn--ghost hx-btn--sm">
            <TrophyIcon className="hx-icon-sm" />{t('Back to contest')}
          </Link>
        ) : null}
      </section>

      <form method="post" action={action} className="hx-edit-layout">
        <div className="hx-edit-main">
          <section className="hx-card hx-edit-section">
            <h3 className="hx-block-title">{t('Basic Info')}</h3>
            <div className="hx-edit-grid">
              <label className="hx-field">
                <span>{t('Rule')}</span>
                <select name="rule" className="hx-select" value={rule} onChange={(event) => setRule(event.target.value)}>
                  {Object.entries(rules).map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
                </select>
              </label>
              <label className="hx-field">
                <span>比赛类型</span>
                <select
                  name="ticketType"
                  className="hx-select"
                  value={ticketType}
                  disabled={!canSetTicketType}
                  onChange={(event) => setTicketType(event.target.value)}
                >
                  <option value="normal">普通比赛</option>
                  <option value="rjoi">RJOI 公开赛</option>
                  <option value="official">官方比赛</option>
                </select>
              </label>
              <label className="hx-field hx-edit-span-3">
                <span>{t('Title')}</span>
                <input name="title" className="hx-input" value={title} onChange={(event) => setTitle(event.target.value)} required />
              </label>
              <label className="hx-field">
                <span>{t('Begin Date')}</span>
                <input name="beginAtDate" type="date" className="hx-input" value={beginDate} onChange={(event) => setBeginDate(event.target.value)} required />
              </label>
              <label className="hx-field">
                <span>{t('Begin Time')}</span>
                <input name="beginAtTime" type="time" className="hx-input" value={beginTime} onChange={(event) => setBeginTime(event.target.value)} required />
              </label>
              <label className="hx-field">
                <span>{t('Duration (hours)')}</span>
                <input name="duration" type="number" min="0" step="any" onInput={(event) => validateHours(event.currentTarget)} className="hx-input" value={duration} onChange={(event) => setDuration(event.target.value)} required />
              </label>
              <label className="hx-field">
                <span>{t('End Time')}</span>
                <input className="hx-input" value={endText} readOnly disabled />
              </label>
              <label className="hx-field hx-edit-field-full">
                <span>{t('Problem IDs')}</span>
                <input name="pids" className="hx-input" value={problemIds} onChange={(event) => setProblemIds(event.target.value)} placeholder={t('Separated with comma')} />
              </label>
              <label className="hx-field hx-edit-field-full">
                <span>{t('Description')}</span>
                <textarea name="content" className="hx-textarea" rows={8} value={content} onChange={(event) => setContent(event.target.value)} />
              </label>
            </div>
          </section>

          <section className="hx-card hx-edit-section">
            <h3 className="hx-block-title">{t('Permission Control')}</h3>
            <div className="hx-edit-grid">
              <label className="hx-field hx-edit-span-2">
                <span>{t('Contest Maintainer')}</span>
                <input name="maintainer" className="hx-input" value={maintainer} onChange={(event) => setMaintainer(event.target.value)} placeholder={t('UID, separated with comma')} />
              </label>
              <label className="hx-field hx-edit-span-2">
                <span>{t('Permission Control')}</span>
                <select className="hx-select" value={permission} onChange={(event) => setPermission(event.target.value)}>
                  <option value="public">{t('Public')}</option>
                  <option value="invite">{t('Require Invitation Code')}</option>
                  <option value="assign">{t('Assign User or Group')}</option>
                </select>
              </label>
              {permission === 'assign' ? (
                <label className="hx-field hx-edit-field-full">
                  <span>{t('Assign')}</span>
                  <input name="assign" className="hx-input" value={assign} onChange={(event) => setAssign(event.target.value)} placeholder={t('Group / UID')} />
                </label>
              ) : null}
              {permission === 'invite' ? (
                <label className="hx-field hx-edit-field-full">
                  <span>{t('Invitation Code')}</span>
                  <input name="code" className="hx-input" value={code} onChange={(event) => setCode(event.target.value)} placeholder={t('(leave blank if none)')} />
                </label>
              ) : null}
            </div>
          </section>

          <section className="hx-card hx-edit-section">
            <h3 className="hx-block-title">{t('Contest Settings')}</h3>
            <div className="hx-edit-grid">
              <label className="hx-field hx-edit-field-full">
                <span>{t('Submission language limit')}</span>
                <input name="langs" className="hx-input" value={langs} onChange={(event) => setLangs(event.target.value)} placeholder={t('Separated with comma')} />
              </label>
              <label className="hx-checkbox hx-edit-checkbox"><input type="checkbox" name="rated" checked={rated} onChange={(event) => setRated(event.target.checked)} /><span>{t('Rated')}</span></label>
              <label className="hx-checkbox hx-edit-checkbox">
                <input type="checkbox" name="autoHide" checked={autoHide} disabled={!hints?.canAutoHide} onChange={(event) => setAutoHide(event.target.checked)} />
                <span>{t('Auto hide problems during the contest')}</span>
              </label>
              <label className="hx-checkbox hx-edit-checkbox"><input type="checkbox" name="allowViewCode" checked={allowViewCode} onChange={(event) => setAllowViewCode(event.target.checked)} /><span>{t('Allow View Code')}</span></label>
              <label className="hx-checkbox hx-edit-checkbox"><input type="checkbox" name="allowPrint" checked={allowPrint} onChange={(event) => setAllowPrint(event.target.checked)} /><span>{t('Allow Print')}</span></label>
              <label className="hx-checkbox hx-edit-checkbox">
                <input type="checkbox" name="allowTeam" checked={allowTeam} disabled={!!tdoc?.allowTeam} onChange={(event) => setAllowTeam(event.target.checked)} />
                <span>{t('Allow Team')}</span>
              </label>
              {ruleSettings.keepHidden ? (
                <label className="hx-checkbox hx-edit-checkbox"><input type="checkbox" name="keepScoreboardHidden" checked={keepScoreboardHidden} onChange={(event) => setKeepScoreboardHidden(event.target.checked)} /><span>{t('Keep Scoreboard Hidden')}</span></label>
              ) : null}
              {ruleSettings.lock ? (
                <label className="hx-field">
                  <span>{t('Lock (minutes)')}</span>
                  <input name="lock" type="number" min="0" className="hx-input" value={lock} onChange={(event) => setLock(event.target.value)} placeholder={t('(leave blank if none)')} />
                </label>
              ) : null}
              {ruleSettings.flexible ? (
                <label className="hx-field">
                  <span>{t('Flexible Duration')}</span>
                  <input name="contestDuration" type="number" min="0" step="any" onInput={(event) => validateHours(event.currentTarget)} className="hx-input" value={contestDuration} onChange={(event) => setContestDuration(event.target.value)} placeholder={t('(leave blank if none)')} />
                </label>
              ) : null}
            </div>
          </section>

          <div className="hx-edit-actions">
            <Link to={isCreate ? 'contest_main' : 'contest_detail'} params={isCreate ? undefined : { tid: tdoc?.docId }} className="hx-btn hx-btn--ghost">{t('Cancel')}</Link>
            <button type="submit" name="operation" value="update" className="hx-btn hx-btn--primary">
              <SendIcon className="hx-icon-sm" />{isCreate ? t('Create') : t('Update')}
            </button>
          </div>
        </div>

        <aside className="hx-edit-side">
          {!isCreate && files.length ? (
            <section className="hx-card hx-edit-section">
              <h3 className="hx-block-title">{t('Files')}</h3>
              <ul className="hx-edit-file-list">
                {files.map((file) => (
                  <li key={file.name}><a href={file.url}>{file.name}</a></li>
                ))}
              </ul>
            </section>
          ) : null}
          {!isCreate && hints?.canDelete ? (
            <section className="hx-card hx-edit-section">
              <h3 className="hx-block-title">{t('Danger Zone')}</h3>
              <p className="hx-muted hx-edit-danger-note">{t('Deleting a contest cannot be undone.')}</p>
              <button type="submit" name="operation" value="delete" className="hx-btn hx-btn--ghost hx-link-btn--danger hx-btn--block">{t('Delete Contest')}</button>
            </section>
          ) : null}
          {tdoc ? <Tag color="gray">{t('Contest')}: {tdoc.docId}</Tag> : <Empty>{t('A contest will be created after saving.')}</Empty>}
        </aside>
      </form>
    </div>
  );
}
