import '../styles.css';

import type { FormEvent } from 'react';
import {
    Avatar, Empty, Link, Markdown, React, useBuildUrl, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import {
    CATEGORY_META, CONTEST_DIFFICULTY_CHOICES, CONTEST_DIV_META, CONTEST_DIV_OPTIONS, CONTEST_KIND_META,
    CONTEST_KIND_OPTIONS, ContestKind,
    COOLDOWN_OPTIONS, DIFFICULTY_LABELS, OFFICIAL_CONTEST_KINDS, parseAssigneeText, statusesFor, statusMeta,
    TICKET_TYPE_META, TICKET_TYPES, TicketType, USER_PERMISSION_ITEMS, userPermissionGroup,
    userPermissionLabel } from '../../shared';

interface TicketReply {
    _id: string;
    uid: number;
    content: string;
    status?: string;
    statuses?: string[];
    silent?: boolean;
    createdAt?: string;
}

interface TicketStatusHistoryEntry {
    _id?: string;
    uid: number;
    to?: string[];
    text?: string;
    admin?: boolean;
    createdAt?: string;
}

function rootUserClass(user?: { role?: string } | null) {
    return user?.role === 'root' ? ' hx-user-root' : '';
}

function isAssigneeSystemReply(reply: TicketReply) {
    return !!reply.silent && !!parseAssigneeText(reply.content);
}

type UserLookup = Record<string, { role?: string }>;

function renderAssigneeName(name: string, users: UserLookup) {
    const user = users[name.toLowerCase()];
    return <span className={`hx-ticket-assignee-name${rootUserClass(user)}`}>{name}</span>;
}

function renderAssigneeText(text: string, users: UserLookup) {
    const parsed = parseAssigneeText(text);
    if (!parsed) return <span>{text}</span>;
    if (parsed.kind === 'changed') {
        return (
            <span>
                将工单责任人从 {renderAssigneeName(parsed.from, users)} 变更为 {renderAssigneeName(parsed.to, users)}。
            </span>
        );
    }
    if (parsed.kind === 'assigned') {
        return <span>将工单责任人设置为 {renderAssigneeName(parsed.to, users)}。</span>;
    }
    return <span>取消工单责任人（原责任人：{renderAssigneeName(parsed.from, users)}）。</span>;
}

interface TicketDetailData {
    _id: string;
    type: TicketType;
    title: string;
    content: string;
    owner: number;
    status: string;
    statuses?: string[];
    pinned: boolean;
    reminded?: boolean;
    contestChanged?: boolean;
    assignee?: number | null;
    replies?: TicketReply[];
    statusHistory?: TicketStatusHistoryEntry[];
    createdAt?: string;
    updatedAt?: string;
    contest?: any;
    article?: any;
    user?: any;
}

interface TicketDetailArgs {
    tdoc: TicketDetailData;
    udict?: Record<string, { uname?: string, displayName?: string, role?: string }>;
    avatarUrls?: Record<string, string>;
    isAdmin?: boolean;
    isOwner?: boolean;
    recommend?: { pin?: number } | null;
    targetState?: {
        revoked?: { key: string, until?: string | null }[];
        grants?: string[];
        nextAppealAt?: string | null;
    } | null;
    applicantState?: {
        revoked?: { key: string, until?: string | null }[];
        grants?: string[];
        nextAppealAt?: string | null;
    } | null;
}

function permissionLabel(key: string) {
    return userPermissionLabel(key);
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

function formatRelativeTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const diff = Date.now() - date.getTime();
    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / (60 * 1000)))} 分钟前`;
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`;
    if (diff < 30 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / (24 * 60 * 60 * 1000))} 天前`;
    return formatTime(value);
}

export default function TicketDetail() {
    const { useState, useEffect, useRef } = React;
    const [editing, setEditing] = useState(false);
    const [editContestKind, setEditContestKind] = useState<ContestKind>('official');
    const [toast, setToast] = useState('');
    const [statusPickerOpen, setStatusPickerOpen] = useState(false);
    const [statusMenuUp, setStatusMenuUp] = useState(false);
    const [statusMenuMaxHeight, setStatusMenuMaxHeight] = useState(280);
    useEffect(() => {
        const timer = toast ? setTimeout(() => setToast(''), 2500) : null;
        return () => {
            if (timer) clearTimeout(timer);
        };
    }, [toast]);
    const { args } = usePageData();
    const {
        tdoc, udict = {}, avatarUrls = {}, isAdmin = false, isOwner = false, recommend, targetState,
        applicantState,
    } = args as unknown as TicketDetailArgs;
    const [replyStatuses, setReplyStatuses] = useState<string[]>([]);
    const [notifyOwner, setNotifyOwner] = useState(!isOwner);
    const statusPickerRef = useRef<HTMLDivElement>(null);
    const usersByName: UserLookup = {};
    for (const user of Object.values(udict)) {
        if (user?.uname) usersByName[user.uname.toLowerCase()] = user;
    }
    const buildUrl = useBuildUrl();
    useDocumentTitle(`${tdoc.title} - 工单`);
    useEffect(() => {
        if (!statusPickerOpen) return undefined;
        const closeOnOutside = (event: MouseEvent) => {
            if (!statusPickerRef.current?.contains(event.target as Node)) setStatusPickerOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutside);
        return () => document.removeEventListener('mousedown', closeOnOutside);
    }, [statusPickerOpen]);
    if (!tdoc) return <Empty>工单不存在。</Empty>;
    const toggleEditing = () => {
        if (!editing) setEditContestKind((tdoc.contest?.kind as ContestKind) || 'official');
        setEditing((value) => !value);
    };

    const typeMeta = TICKET_TYPE_META[tdoc.type];
    const isContestOwner = isOwner && tdoc.type === 'contest';
    const isArticleOwner = isOwner && typeMeta.category === 'article';
    const canEditTicket = isAdmin || isContestOwner || isArticleOwner;
    const contestFieldsLocked = isContestOwner && !isAdmin && !['applying', 'waiting'].includes(tdoc.status);
    const categoryMeta = CATEGORY_META[typeMeta.category];
    const currentStatuses = tdoc.statuses?.length ? tdoc.statuses : [tdoc.status];
    const statusHistory = tdoc.statusHistory || [];
    const replyActivities: (
        | { kind: 'status', at: number, order: number, entry: TicketStatusHistoryEntry }
        | { kind: 'reply', at: number, order: number, reply: TicketReply }
    )[] = [];
    for (const [index, reply] of (tdoc.replies || []).entries()) {
        const text = String(reply.content || '').trim();
        if (!text) continue;
        const at = reply.createdAt ? new Date(reply.createdAt).getTime() : 0;
        if (isAssigneeSystemReply(reply)) {
            replyActivities.push({
                kind: 'status',
                at,
                order: statusHistory.length + index,
                entry: {
                    _id: reply._id,
                    uid: reply.uid,
                    text,
                    admin: true,
                    createdAt: reply.createdAt,
                },
            });
            continue;
        }
        replyActivities.push({
            kind: 'reply',
            at,
            order: statusHistory.length + index,
            reply,
        });
    }
    const activityItems: typeof replyActivities = [
        ...statusHistory.map((entry, index) => ({
            kind: 'status' as const,
            at: entry.createdAt ? new Date(entry.createdAt).getTime() : 0,
            order: index,
            entry,
        })),
        ...replyActivities,
    ].sort((a, b) => a.at - b.at || a.order - b.order);
    const owner = udict[String(tdoc.owner)];
    const ownerName = owner?.displayName || owner?.uname || `#${tdoc.owner}`;
    const assignee = tdoc.assignee ? udict[String(tdoc.assignee)] : null;
    const assigneeName = tdoc.assignee
        ? (assignee?.displayName || assignee?.uname || `#${tdoc.assignee}`)
        : '暂无';
    const typeDisplay = (() => {
        if (tdoc.type === 'contest' && tdoc.contest?.kind) {
            const kind = CONTEST_KIND_META[tdoc.contest.kind as keyof typeof CONTEST_KIND_META];
            return kind ? `${categoryMeta.label} - ${kind.label}` : categoryMeta.label;
        }
        return categoryMeta.label === typeMeta.label
            ? typeMeta.label
            : `${categoryMeta.label} - ${typeMeta.label}`;
    })();
    const contestKindMeta = tdoc.type === 'contest' && tdoc.contest?.kind
        ? CONTEST_KIND_META[tdoc.contest.kind as ContestKind]
        : null;
    const contestKindOptions = tdoc.type === 'contest' && tdoc.contest?.kind
        && !CONTEST_KIND_OPTIONS.includes(tdoc.contest.kind as ContestKind)
        ? [tdoc.contest.kind as ContestKind, ...CONTEST_KIND_OPTIONS]
        : CONTEST_KIND_OPTIONS;
    const contestDivMeta = tdoc.type === 'contest' && tdoc.contest?.div
        ? CONTEST_DIV_META[tdoc.contest.div]
        : null;
    const typeColor = contestKindMeta?.color || categoryMeta.color;
    const action = buildUrl('ticket_detail', { tid: String(tdoc._id) });
    const allowedStatuses = statusesFor(tdoc.type);
    const openStatusPicker = () => {
        if (statusPickerOpen) {
            setStatusPickerOpen(false);
            return;
        }
        const trigger = statusPickerRef.current?.querySelector(
            '.hx-ticket-status-picker-trigger',
        ) as HTMLElement | null;
        if (trigger) {
            const rect = trigger.getBoundingClientRect();
            const spaceAbove = rect.top - 12;
            const spaceBelow = window.innerHeight - rect.bottom - 12;
            const preferredHeight = Math.min(280, (allowedStatuses.length + 1) * 36 + 16);
            const openUp = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
            setStatusMenuUp(openUp);
            setStatusMenuMaxHeight(Math.min(280, Math.max(80, openUp ? spaceAbove : spaceBelow)));
        }
        setStatusPickerOpen(true);
    };
    const toggleReplyStatus = (status: string) => {
        let next: string[];
        if (replyStatuses.includes(status)) {
            next = replyStatuses.filter((item) => item !== status);
        } else if (status === 'waiting_update') {
            next = [...replyStatuses, status];
        } else {
            next = [...replyStatuses.filter((item) => item === 'waiting_update'), status];
        }
        setReplyStatuses(next);
        if (isAdmin && isOwner) setNotifyOwner(next.length > 0);
    };
    const handleReplySubmit = (event: FormEvent<HTMLFormElement>) => {
        const form = event.currentTarget;
        const contentField = form.elements.namedItem('content') as HTMLTextAreaElement | null;
        const statusField = form.elements.namedItem('status') as HTMLInputElement | null;
        const text = contentField?.value.trim() || '';
        if (text) {
            setToast('已提交回复，正在跳转…');
            return;
        }
        const nextStatuses = (statusField?.value || '').split(',').filter(Boolean);
        const statusChanged = nextStatuses.length > 0 && (
            nextStatuses.length !== currentStatuses.length
            || nextStatuses.some((item) => !currentStatuses.includes(item))
        );
        if (statusChanged) {
            // 仅改变状态时省略 content 字段，服务端会将其视为无评论的状态变更。
            if (contentField) contentField.disabled = true;
            setToast('已提交状态变更，正在跳转…');
            return;
        }
        event.preventDefault();
        if (contentField) {
            contentField.setCustomValidity('请填写回复内容，或选择不同的状态后再提交。');
            contentField.reportValidity();
            window.setTimeout(() => contentField.setCustomValidity(''), 1000);
        }
    };

    const infoSections = (
        <>
            {tdoc.contest ? (
                <div className="hx-ticket-content-subsection">
                    <dl className="hx-ticket-info-grid">
                        <dt>投稿类型</dt>
                        <dd style={contestKindMeta ? { color: contestKindMeta.color } : undefined}>
                            {contestKindMeta?.label || tdoc.contest.kind}
                        </dd>
                        {OFFICIAL_CONTEST_KINDS.includes(tdoc.contest.kind) ? (
                            <>
                                <dt>难度组别</dt>
                                <dd style={contestDivMeta ? { color: contestDivMeta.color } : undefined}>
                                    {tdoc.contest.div}
                                </dd>
                            </>
                        ) : (
                            <>
                                <dt>难度范围</dt>
                                <dd style={contestKindMeta ? { color: contestKindMeta.color } : undefined}>
                                    {DIFFICULTY_LABELS[tdoc.contest.difficultyMin]} ~ {DIFFICULTY_LABELS[tdoc.contest.difficultyMax]}
                                </dd>
                            </>
                        )}
                        {tdoc.contest.relatedContestId ? (
                            <>
                                <dt>关联比赛编号</dt>
                                <dd>{tdoc.contest.relatedContestId}</dd>
                            </>
                        ) : null}
                        {tdoc.contest.contactWx ? (
                            <>
                                <dt>微信</dt>
                                <dd>{tdoc.contest.contactWx}</dd>
                            </>
                        ) : null}
                        {tdoc.contest.contactQq ? (
                            <>
                                <dt>QQ</dt>
                                <dd>{tdoc.contest.contactQq}</dd>
                            </>
                        ) : null}
                    </dl>
                </div>
            ) : null}

            {tdoc.article ? (
                <div className="hx-ticket-content-subsection">
                    <dl className="hx-ticket-info-grid">
                        <dt>文章编号</dt>
                        <dd>{tdoc.article.docId}</dd>
                        <dt>作者</dt>
                        <dd>
                            <span className={rootUserClass(udict[String(tdoc.article.owner)]).trim() || undefined}>
                                {udict[String(tdoc.article.owner)]?.displayName
                                    || tdoc.article.ownerUname
                                    || udict[String(tdoc.article.owner)]?.uname
                                    || `#${tdoc.article.owner}`}
                            </span>
                            （ID: {tdoc.article.owner}）
                        </dd>
                        {tdoc.article.title ? (
                            <>
                                <dt>文章标题</dt>
                                <dd>{tdoc.article.title}</dd>
                            </>
                        ) : null}
                        {tdoc.article.pinAmount ? (
                            <>
                                <dt>申请置顶状态</dt>
                                <dd>{tdoc.article.pinAmount}（通过后置顶量 {tdoc.article.pinAmount * 10}）</dd>
                            </>
                        ) : null}
                        <dt>当前全站推荐</dt>
                        <dd>{recommend ? `已推荐（置顶量 ${recommend.pin}）` : '未推荐'}</dd>
                    </dl>
                </div>
            ) : null}

            {tdoc.user ? (
                <div className="hx-ticket-content-subsection">
                    <dl className="hx-ticket-info-grid">
                        <dt>关联用户</dt>
                        <dd>
                            <span className={rootUserClass(udict[String(tdoc.user.targetUid)]).trim() || undefined}>
                                {udict[String(tdoc.user.targetUid)]?.displayName
                                    || tdoc.user.targetUname
                                    || udict[String(tdoc.user.targetUid)]?.uname
                                    || `#${tdoc.user.targetUid}`}
                            </span>
                            （ID: {tdoc.user.targetUid}）
                        </dd>
                        <dt>申请用户状态</dt>
                        <dd>
                            {(tdoc.user.permissions || []).length ? (
                                <ul className="hx-ticket-user-changes">
                                    {(tdoc.user.permissions || []).map((change: any) => (
                                        <li key={change.key}>
                                            {change.mode === 'add' ? '添加' : '撤销'}：{permissionLabel(change.key)}
                                            {change.mode === 'revoke' ? `（${change.days ? `${change.days} 天` : '永久'}）` : ''}
                                        </li>
                                    ))}
                                    {tdoc.user.closeAllTickets ? <li>将该用户所有已发布工单设置为已关闭</li> : null}
                                </ul>
                            ) : '无权限变更申请'}
                        </dd>
                        {targetState ? (
                            <>
                                <dt>当前撤销项</dt>
                                <dd>
                                    {(targetState.revoked || []).length
                                        ? targetState.revoked!.map((item) => (
                                            `${permissionLabel(item.key)}${item.until ? `（至 ${formatTime(item.until)}）` : '（永久）'}`
                                        )).join('；')
                                        : '无'}
                                </dd>
                                <dt>当前已添加项</dt>
                                <dd>
                                    {(targetState.grants || []).length
                                        ? targetState.grants!.map((key) => permissionLabel(key)).join('；')
                                        : '无'}
                                </dd>
                            </>
                        ) : null}
                    </dl>
                </div>
            ) : null}
        </>
    );

    return (
        <div className="hx-page hx-ticket-detail-page">
            <div className="hx-ticket-back">
                <Link to="ticket_main">← 返回工单列表</Link>
            </div>

            <header className="hx-ticket-detail-head">
                <div className="hx-ticket-detail-title-row">
                    <span className="hx-ticket-title-wrap">
                        <h1 className="hx-ticket-detail-title">{tdoc.title}</h1>
                        {tdoc.reminded ? (
                            <span className="hx-ticket-title-dot" title="已提醒管理" />
                        ) : null}
                        {tdoc.contestChanged ? (
                            <span
                                className="hx-ticket-title-dot hx-ticket-change-dot"
                                style={{ right: tdoc.reminded ? '-20px' : '-9px' }}
                                title="有改动"
                            />
                        ) : null}
                    </span>
                </div>
                {isAdmin || (isOwner && tdoc.type === 'contest' && !tdoc.reminded) ? (
                    <div className="hx-ticket-admin-actions">
                        {isAdmin ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="pin" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">
                                    {tdoc.pinned ? '取消挂起置顶' : '挂起置顶'}
                                </button>
                            </form>
                        ) : null}
                        {isAdmin && tdoc.reminded ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="cancel_remind" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">取消提醒</button>
                            </form>
                        ) : null}
                        {isAdmin && tdoc.contestChanged ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="cancel_change" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">取消改动</button>
                            </form>
                        ) : null}
                        {isAdmin ? (
                            <>
                                <form method="post" action={action} className="hx-ticket-assign-form">
                                    <input type="hidden" name="operation" value="assign" />
                                    <input
                                        name="assignee"
                                        className="hx-input"
                                        placeholder="用户名或 ID"
                                        required
                                        defaultValue={assignee ? (assignee.uname || `#${tdoc.assignee}`) : ''}
                                    />
                                    <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">分配责任人</button>
                                </form>
                                {tdoc.assignee ? (
                                    <form method="post" action={action}>
                                        <input type="hidden" name="operation" value="assign" />
                                        <input type="hidden" name="assignee" value="0" />
                                        <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">取消责任</button>
                                    </form>
                                ) : null}
                            </>
                        ) : null}
                        {isOwner && tdoc.type === 'contest' && !tdoc.reminded ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="remind" />
                                <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">提醒管理</button>
                            </form>
                        ) : null}
                    </div>
                ) : null}
            </header>

            <div className="hx-ticket-detail-grid">
                <main className="hx-ticket-detail-main">
                    <section className="hx-card hx-ticket-content">
                        <div className="hx-ticket-description-head">
                            <h2 className="hx-ticket-section-title">工单描述</h2>
                            {canEditTicket ? (
                                <button
                                    type="button"
                                    className="hx-ticket-edit-toggle"
                                    onClick={toggleEditing}
                                >
                                    {editing ? '取消编辑' : '编辑'}
                                </button>
                            ) : null}
                        </div>
                        {canEditTicket && editing ? (
                            <form method="post" action={action} className="hx-ticket-form hx-ticket-edit-form">
                                <input type="hidden" name="operation" value="edit" />
                                <div className="hx-ticket-field">
                                    <label htmlFor="ticket-edit-title">工单标题</label>
                                    <input
                                        id="ticket-edit-title"
                                        name="title"
                                        className="hx-input"
                                        maxLength={120}
                                        required
                                        defaultValue={tdoc.title}
                                    />
                                </div>
                                <div className="hx-ticket-field">
                                    <label htmlFor="ticket-edit-type">工单类型</label>
                                    <select
                                        id="ticket-edit-type"
                                        name="type"
                                        className="hx-select"
                                        defaultValue={tdoc.type}
                                    >
                                        {TICKET_TYPE_META[tdoc.type].category === 'contest' ? (
                                            <option value={tdoc.type}>{TICKET_TYPE_META[tdoc.type].label}</option>
                                        ) : TICKET_TYPES
                                            .filter((item) => TICKET_TYPE_META[item].category === TICKET_TYPE_META[tdoc.type].category)
                                            .map((item) => (
                                                <option key={item} value={item}>{TICKET_TYPE_META[item].label}</option>
                                            ))}
                                    </select>
                                </div>
                                {tdoc.contest ? (
                                    <div className="hx-ticket-field hx-ticket-contest-edit">
                                        <label>比赛信息</label>
                                        <div className="hx-ticket-perm-grid">
                                            <div className="hx-ticket-perm-group">
                                                <label htmlFor="ticket-edit-contest-kind">投稿类型</label>
                                                <select
                                                    id="ticket-edit-contest-kind"
                                                    name="contestKind"
                                                    className="hx-select"
                                                    value={editContestKind}
                                                    disabled={contestFieldsLocked}
                                                    style={{ color: CONTEST_KIND_META[editContestKind]?.color }}
                                                    onChange={(event) => setEditContestKind(event.target.value as ContestKind)}
                                                >
                                                    {contestKindOptions.map((kind) => (
                                                        <option
                                                            key={kind}
                                                            value={kind}
                                                            style={{
                                                                color: CONTEST_KIND_META[kind].color,
                                                                backgroundColor: CONTEST_KIND_META[kind].bg,
                                                            }}
                                                        >
                                                            {CONTEST_KIND_META[kind].label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            {OFFICIAL_CONTEST_KINDS.includes(editContestKind) ? (
                                                <div className="hx-ticket-perm-group">
                                                    <label htmlFor="ticket-edit-contest-div">难度组别</label>
                                                    <select
                                                        id="ticket-edit-contest-div"
                                                        name="contestDiv"
                                                        className="hx-select"
                                                        defaultValue={tdoc.contest.div || 'Div.1'}
                                                        disabled={contestFieldsLocked}
                                                    >
                                                        {CONTEST_DIV_OPTIONS.map((div) => (
                                                            <option
                                                                key={div}
                                                                value={div}
                                                                style={CONTEST_DIV_META[div] ? {
                                                                    color: CONTEST_DIV_META[div].color,
                                                                    backgroundColor: CONTEST_DIV_META[div].bg,
                                                                } : undefined}
                                                            >
                                                                {div}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="hx-ticket-perm-group">
                                                        <label htmlFor="ticket-edit-contest-min">难度下限</label>
                                                        <select
                                                            id="ticket-edit-contest-min"
                                                            name="difficultyMin"
                                                            className="hx-select"
                                                            defaultValue={tdoc.contest.difficultyMin || 1}
                                                            disabled={contestFieldsLocked}
                                                        >
                                                            {CONTEST_DIFFICULTY_CHOICES.map((level) => (
                                                                <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div className="hx-ticket-perm-group">
                                                        <label htmlFor="ticket-edit-contest-max">难度上限</label>
                                                        <select
                                                            id="ticket-edit-contest-max"
                                                            name="difficultyMax"
                                                            className="hx-select"
                                                            defaultValue={tdoc.contest.difficultyMax || 5}
                                                            disabled={contestFieldsLocked}
                                                        >
                                                            {CONTEST_DIFFICULTY_CHOICES.map((level) => (
                                                                <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </>
                                            )}
                                            <div className="hx-ticket-perm-group">
                                                <label htmlFor="ticket-edit-contest-wx">微信（选填）</label>
                                                <input
                                                    id="ticket-edit-contest-wx"
                                                    name="contactWx"
                                                    className="hx-input"
                                                    defaultValue={tdoc.contest.contactWx || ''}
                                                    maxLength={120}
                                                />
                                            </div>
                                            <div className="hx-ticket-perm-group">
                                                <label htmlFor="ticket-edit-contest-qq">QQ（选填）</label>
                                                <input
                                                    id="ticket-edit-contest-qq"
                                                    name="contactQq"
                                                    className="hx-input"
                                                    defaultValue={tdoc.contest.contactQq || ''}
                                                    maxLength={120}
                                                />
                                            </div>
                                            <div className="hx-ticket-perm-group">
                                                <label htmlFor="ticket-edit-contest-related">关联比赛编号（选填）</label>
                                                <input
                                                    id="ticket-edit-contest-related"
                                                    name="relatedContestId"
                                                    className="hx-input"
                                                    defaultValue={tdoc.contest.relatedContestId || ''}
                                                    maxLength={120}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ) : null}
                                {tdoc.article ? (
                                    <>
                                        <div className="hx-ticket-field">
                                            <label htmlFor="ticket-edit-article-id">关联文章编号</label>
                                            <input
                                                id="ticket-edit-article-id"
                                                name="articleId"
                                                className="hx-input"
                                                defaultValue={tdoc.article.docId}
                                            />
                                            <p className="hx-ticket-hint">更换编号并保存后，会自动更新文章标题和作者。</p>
                                        </div>
                                        {tdoc.type === 'article_recommend' ? (
                                            <div className="hx-ticket-field">
                                                <label htmlFor="ticket-edit-pin-amount">置顶量</label>
                                                <select
                                                    id="ticket-edit-pin-amount"
                                                    name="pinAmount"
                                                    className="hx-select"
                                                    defaultValue={String(tdoc.article.pinAmount || 1)}
                                                >
                                                    <option value="1">1（通过后自动置顶量 10）</option>
                                                    <option value="2">2（通过后自动置顶量 20）</option>
                                                    <option value="3">3（通过后自动置顶量 30）</option>
                                                </select>
                                            </div>
                                        ) : null}
                                    </>
                                ) : null}
                                {tdoc.user ? (
                                    <div className="hx-ticket-field">
                                        <label htmlFor="ticket-edit-target">关联用户</label>
                                        <input
                                            id="ticket-edit-target"
                                            name="targetUname"
                                            className="hx-input"
                                            defaultValue={tdoc.user.targetUname || ''}
                                            placeholder="输入用户名或用户 ID"
                                        />
                                        <input type="hidden" name="targetUid" value={tdoc.user.targetUid} />
                                        <div className="hx-ticket-perm-grid">
                                            <div className="hx-ticket-perm-group">
                                                <h3 className="hx-ticket-perm-title">撤销</h3>
                                                {USER_PERMISSION_ITEMS.map((item) => {
                                                    const current = (tdoc.user.permissions || []).find(
                                                        (change: any) => userPermissionGroup(change.key)?.key === item.key
                                                            && change.mode === 'revoke',
                                                    );
                                                    return (
                                                        <div key={item.key} className="hx-ticket-perm-line">
                                                            <span className="hx-ticket-permission-name">{item.label}</span>
                                                            <input
                                                                type="number"
                                                                name={`revoke:${item.key}`}
                                                                min={0}
                                                                max={3650}
                                                                className="hx-input hx-ticket-days-input"
                                                                placeholder="天数（0 为永久）"
                                                                defaultValue={current ? String(current.days || 0) : ''}
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            <div className="hx-ticket-perm-group">
                                                <h3 className="hx-ticket-perm-title">授予</h3>
                                                <div className="hx-ticket-permission-checks">
                                                    {USER_PERMISSION_ITEMS.map((item) => {
                                                        const current = (tdoc.user.permissions || []).find(
                                                            (change: any) => userPermissionGroup(change.key)?.key === item.key
                                                                && change.mode === 'add',
                                                        );
                                                        return (
                                                            <label key={item.key} className="hx-ticket-check">
                                                                <input
                                                                    type="checkbox"
                                                                    name="permissionKeys"
                                                                    value={item.key}
                                                                    defaultChecked={!!current}
                                                                />
                                                                {item.label}
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ) : null}
                                <div className="hx-ticket-field">
                                    <label htmlFor="ticket-edit-content">工单内容</label>
                                    <textarea
                                        id="ticket-edit-content"
                                        name="content"
                                        className="hx-textarea"
                                        rows={4}
                                        required
                                        defaultValue={tdoc.content}
                                    />
                                </div>
                                <div className="hx-ticket-edit-actions">
                                    <button
                                        type="button"
                                        className="hx-btn hx-btn--ghost hx-btn--sm"
                                        onClick={() => setEditing(false)}
                                    >
                                        取消
                                    </button>
                                    <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">保存修改</button>
                                </div>
                            </form>
                        ) : null}
                        <div className="hx-ticket-content-body">
                            <Markdown>{tdoc.content}</Markdown>
                        </div>
                    </section>

                    {activityItems.length > 0 ? (
                        <div className="hx-ticket-reply-list">
                            {activityItems.map((activity) => {
                                if (activity.kind === 'status') {
                                    const { entry } = activity;
                                    const actor = udict[String(entry.uid)];
                                    const actorName = actor?.displayName || actor?.uname || `#${entry.uid}`;
                                    const toList = entry.to || [];
                                    return (
                                        <div
                                            key={String(entry._id || `status-${activity.order}`)}
                                            className="hx-ticket-status-activity"
                                        >
                                            <Avatar
                                                user={{
                                                    ...(actor || {}),
                                                    avatarUrl: avatarUrls[String(entry.uid)],
                                                }}
                                                size={32}
                                            />
                                            <div className="hx-ticket-status-activity-body">
                                                <div className="hx-ticket-status-activity-main">
                                                    <span className={`hx-ticket-status-activity-actor${rootUserClass(actor)}`}>
                                                        {actorName}
                                                    </span>
                                                    {entry.text ? renderAssigneeText(entry.text, usersByName) : (
                                                        <>
                                                            <span>将工单状态设置为</span>
                                                            {toList.length ? toList.map((status, statusIndex) => {
                                                                const meta = statusMeta(tdoc.type, status);
                                                                return (
                                                                    <React.Fragment key={`${status}-${statusIndex}`}>
                                                                        {statusIndex > 0 ? <span>、</span> : null}
                                                                        <span style={{ color: meta.color }}>{meta.label}</span>
                                                                    </React.Fragment>
                                                                );
                                                            }) : <span>—</span>}
                                                        </>
                                                    )}
                                                </div>
                                                <time
                                                    className="hx-ticket-status-activity-time"
                                                    title={formatTime(entry.createdAt)}
                                                >
                                                    {formatRelativeTime(entry.createdAt)}
                                                </time>
                                            </div>
                                        </div>
                                    );
                                }
                                const { reply } = activity;
                                const author = udict[String(reply.uid)];
                                return (
                                    <article key={String(reply._id)} className="hx-card hx-ticket-reply-card">
                                        <div className="hx-ticket-reply-head">
                                            <Avatar
                                                user={{
                                                    ...(author || {}),
                                                    avatarUrl: avatarUrls[String(reply.uid)],
                                                }}
                                                size={32}
                                            />
                                            <div className="hx-ticket-reply-meta">
                                                <b className={`hx-ticket-reply-author${rootUserClass(author)}`}>
                                                    {author?.displayName || author?.uname || `#${reply.uid}`}
                                                </b>
                                                <span title={formatTime(reply.createdAt)}>
                                                    回复于 {formatRelativeTime(reply.createdAt)}
                                                </span>
                                            </div>
                                        </div>
                                        {reply.content ? (
                                            <div className="hx-ticket-reply-body">
                                                <Markdown>{reply.content}</Markdown>
                                            </div>
                                        ) : null}
                                    </article>
                                );
                            })}
                        </div>
                    ) : null}

                    {isAdmin || isOwner ? (
                        <section className="hx-card hx-ticket-reply-form">
                            <h2 className="hx-ticket-section-title">回复</h2>
                            <form method="post" action={action} onSubmit={handleReplySubmit}>
                                <input type="hidden" name="operation" value="reply" />
                                <textarea
                                    name="content"
                                    className="hx-textarea"
                                    rows={5}
                                    required={!isAdmin}
                                    placeholder={isAdmin ? '写下回复内容（支持 Markdown）；仅改变状态时可留空' : '写下回复内容（支持 Markdown）'}
                                />
                                {isAdmin ? (
                                    <div className="hx-ticket-reply-options">
                                        <span className="hx-ticket-reply-status-label">状态：</span>
                                        <div className="hx-ticket-status-picker" ref={statusPickerRef}>
                                            <button
                                                type="button"
                                                className={`hx-ticket-status-picker-trigger${statusPickerOpen ? ' is-open' : ''}`}
                                                aria-haspopup="listbox"
                                                aria-expanded={statusPickerOpen}
                                                onClick={openStatusPicker}
                                            >
                                                <span className="hx-ticket-status-picker-value">
                                                    {replyStatuses.length ? replyStatuses.map((status, index) => {
                                                        const meta = statusMeta(tdoc.type, status);
                                                        return (
                                                            <React.Fragment key={status}>
                                                                <span
                                                                    className="hx-ticket-picked-status"
                                                                    style={{ color: meta.color }}
                                                                >
                                                                    {meta.label}
                                                                </span>
                                                                {index < replyStatuses.length - 1 ? (
                                                                    <span className="hx-ticket-status-sep">、</span>
                                                                ) : null}
                                                            </React.Fragment>
                                                        );
                                                    }) : (
                                                        <span className="hx-ticket-status-picker-placeholder">不改变状态</span>
                                                    )}
                                                </span>
                                                <span className="hx-ticket-caret" />
                                            </button>
                                            {statusPickerOpen ? (
                                                <div
                                                    className={`hx-ticket-status-menu${statusMenuUp ? ' is-up' : ''}`}
                                                    style={{ maxHeight: statusMenuMaxHeight }}
                                                    role="listbox"
                                                    aria-label="选择工单状态"
                                                >
                                                    <button
                                                        type="button"
                                                        role="option"
                                                        aria-selected={replyStatuses.length === 0}
                                                        className="hx-ticket-status-option"
                                                        onClick={() => {
                                                            setReplyStatuses([]);
                                                            if (isOwner) setNotifyOwner(false);
                                                            setStatusPickerOpen(false);
                                                        }}
                                                    >
                                                        <span>不改变状态</span>
                                                        {replyStatuses.length === 0 ? (
                                                            <span className="hx-ticket-status-option-check" aria-hidden="true">✓</span>
                                                        ) : null}
                                                    </button>
                                                    <div className="hx-ticket-status-menu-sep" />
                                                    {allowedStatuses.map((status) => {
                                                        const meta = statusMeta(tdoc.type, status);
                                                        const active = replyStatuses.includes(status);
                                                        return (
                                                            <button
                                                                key={status}
                                                                type="button"
                                                                role="option"
                                                                aria-selected={active}
                                                                className={`hx-ticket-status-option${active ? ' is-active' : ''}`}
                                                                style={{ color: meta.color }}
                                                                onClick={() => toggleReplyStatus(status)}
                                                            >
                                                                <span>{meta.label}</span>
                                                                {active ? (
                                                                    <span className="hx-ticket-status-option-check" aria-hidden="true">✓</span>
                                                                ) : null}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            ) : null}
                                        </div>
                                        <input type="hidden" name="status" value={replyStatuses.join(',')} />
                                        <div className="hx-ticket-reply-notify">
                                            <label className="hx-ticket-checkbox">
                                                <input
                                                    type="checkbox"
                                                    checked={notifyOwner}
                                                    onChange={(event) => setNotifyOwner(event.target.checked)}
                                                />
                                                提醒用户
                                            </label>
                                            <input type="hidden" name="notify" value={notifyOwner ? '1' : '0'} />
                                        </div>
                                    </div>
                                ) : null}
                                <div className="hx-ticket-reply-submit">
                                    <button type="submit" className="hx-btn hx-btn--primary">提交回复</button>
                                </div>
                            </form>
                            {toast ? <div className="hx-ticket-toast" role="status">{toast}</div> : null}
                        </section>
                    ) : null}
                </main>

                <aside className="hx-ticket-detail-aside">
                    <section className="hx-card hx-ticket-sidebar">
                        <dl className="hx-ticket-sidebar-list">
                            <dt>工单状态</dt>
                            <dd>
                                <span className="hx-ticket-sidebar-statuses">
                                    {currentStatuses.map((status, index) => {
                                        const meta = statusMeta(tdoc.type, status);
                                        return (
                                            <React.Fragment key={status}>
                                                <span
                                                    className="hx-ticket-sidebar-status"
                                                    style={{ color: meta.color }}
                                                >
                                                    {meta.label}
                                                </span>
                                                {index < currentStatuses.length - 1 ? (
                                                    <span className="hx-ticket-sidebar-status-sep">、</span>
                                                ) : null}
                                            </React.Fragment>
                                        );
                                    })}
                                </span>
                            </dd>
                            <dt>创建者</dt>
                            <dd>
                                <span className="hx-ticket-sidebar-user">
                                    <Avatar
                                        user={{
                                            ...(owner || {}),
                                            avatarUrl: avatarUrls[String(tdoc.owner)],
                                        }}
                                        size={26}
                                    />
                                    <span className={rootUserClass(owner).trim() || undefined}>{ownerName}</span>
                                </span>
                            </dd>
                            <dt>责任人</dt>
                            <dd>
                                <span className={rootUserClass(assignee).trim() || undefined}>{assigneeName}</span>
                            </dd>
                            <dt>工单类型</dt>
                            <dd>
                                <span style={{ color: typeColor }}>{typeDisplay}</span>
                            </dd>
                            <dt>创建时间</dt>
                            <dd>{formatTime(tdoc.createdAt)}</dd>
                        </dl>
                        {infoSections}
                    </section>

                    {isAdmin && tdoc.type === 'user_appeal' ? (
                        <section className="hx-card hx-ticket-cooldown">
                            <h2 className="hx-ticket-section-title">管理操作：提交者下次可发申诉时间</h2>
                            <p className="hx-ticket-hint">
                                当前设置：{applicantState?.nextAppealAt ? formatTime(applicantState.nextAppealAt) : '未设置'}
                            </p>
                            <form method="post" action={action} className="hx-ticket-cooldown-form">
                                <input type="hidden" name="operation" value="set_cooldown" />
                                <label>
                                    等待时间：
                                    <select name="cooldown" className="hx-select" defaultValue="0">
                                        {COOLDOWN_OPTIONS.map((option) => (
                                            <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                    </select>
                                </label>
                                <label>
                                    自定义天数（1~365）：
                                    <input type="number" name="days" min={1} max={365} className="hx-input" placeholder="仅选择自定义时填写" />
                                </label>
                                <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">保存</button>
                            </form>
                            <p className="hx-ticket-hint">选择「0 天」表示允许提交者立即再次提交；自定义天数上限 365 天。设置后会通过铃铛通知提交者。</p>
                        </section>
                    ) : null}
                </aside>
            </div>
        </div>
    );
}
