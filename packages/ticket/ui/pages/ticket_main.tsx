import '../styles.css';

import {
    Empty, Link, Pagination, useBuildUrl, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import {
    CATEGORY_META, CONTEST_DIV_META, CONTEST_KIND_META, CONTEST_STATUS_META, CONTEST_STATUSES, DIFFICULTY_LABELS,
    GENERAL_STATUS_META, GENERAL_STATUSES, statusMeta, TICKET_TYPE_META, TICKET_TYPES, TicketCategory, TicketType,
} from '../../shared';

interface TicketItem {
    _id: string;
    type: TicketType;
    title: string;
    owner: number;
    status: string;
    statuses?: string[];
    pinned: boolean;
    reminded?: boolean;
    contestChanged?: boolean;
    createdAt?: string;
    updatedAt?: string;
    contest?: {
        kind?: keyof typeof CONTEST_KIND_META;
        div?: string;
        difficultyMin?: number;
        difficultyMax?: number;
    };
}

function rootUserClass(user?: { role?: string } | null) {
    return user?.role === 'root' ? ' hx-user-root' : '';
}

interface TicketListArgs {
    docs?: TicketItem[];
    count?: number;
    page?: number;
    pageCount?: number;
    udict?: Record<string, { uname?: string, displayName?: string, role?: string }>;
    isAdmin?: boolean;
    mine?: boolean;
    types?: string[];
    status?: string;
    order?: string;
    q?: string;
}

const TICKET_TYPE_GROUPS = (Object.keys(CATEGORY_META) as TicketCategory[])
    .map((category) => ({
        category,
        label: CATEGORY_META[category].label,
        color: CATEGORY_META[category].color,
        types: TICKET_TYPES.filter((type) => TICKET_TYPE_META[type].category === category),
    }))
    .filter((group) => group.types.length > 0);

function formatDateTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (part: number) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} `
        + `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ticketTypeLabel(ticket: TicketItem) {
    const typeMeta = TICKET_TYPE_META[ticket.type];
    const categoryMeta = CATEGORY_META[typeMeta.category];
    if (ticket.type === 'contest' && ticket.contest?.kind) {
        const kind = CONTEST_KIND_META[ticket.contest.kind];
        if (kind) {
            let extra = '';
            if (ticket.contest.div) {
                extra = ` · ${ticket.contest.div}`;
            } else if (typeof ticket.contest.difficultyMin === 'number'
                && typeof ticket.contest.difficultyMax === 'number') {
                extra = ` · ${DIFFICULTY_LABELS[ticket.contest.difficultyMin]} ~ `
                    + `${DIFFICULTY_LABELS[ticket.contest.difficultyMax]}`;
            }
            return `${categoryMeta.label} - ${kind.label}${extra}`;
        }
    }
    return categoryMeta.label === typeMeta.label
        ? typeMeta.label
        : `${categoryMeta.label} - ${typeMeta.label}`;
}

function filterQuery(types: string[], mine: boolean, status = '', order = 'desc', q = '') {
    const query: Record<string, string | undefined> = {
        mine: mine ? '1' : undefined,
        types: types.length ? types.join(',') : undefined,
        status: status || undefined,
        q: q || undefined,
    };
    if (order === 'asc') query.order = 'asc';
    return query;
}

function SearchIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M15.5 15.5 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
    );
}

function ClockIcon() {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <path d="M12 7.5V12l3.1 1.9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
    );
}

function TicketRow({ ticket, owner }: {
    ticket: TicketItem;
    owner?: { uname?: string, displayName?: string, role?: string };
}) {
    const stMeta = statusMeta(ticket.type, ticket.status);
    const statuses = ticket.statuses?.length ? ticket.statuses : [ticket.status];
    const displayStatuses = [ticket.status, ...statuses].filter((status, index, list) => list.indexOf(status) === index);
    const typeColor = ticket.type === 'contest' && ticket.contest?.kind
        ? (CONTEST_KIND_META[ticket.contest.kind]?.color || CATEGORY_META.contest.color)
        : CATEGORY_META[TICKET_TYPE_META[ticket.type].category].color;
    const typeParts = ticketTypeLabel(ticket).split(' · ');
    const typeBase = typeParts[0];
    const typeExtra = typeParts.length > 1 ? typeParts.slice(1).join(' · ') : '';
    const typeExtraColor = ticket.type === 'contest' && ticket.contest?.div
        ? (CONTEST_DIV_META[ticket.contest.div]?.color || typeColor)
        : typeColor;
    const ownerName = owner?.displayName || owner?.uname || `#${ticket.owner}`;
    return (
        <Link
            to="ticket_detail"
            params={{ tid: String(ticket._id) }}
            className="hx-ticket-row"
            style={{
                backgroundColor: '#fff',
                boxShadow: `inset 4px 0 0 ${stMeta.bg}`,
            }}
            title={statuses.map((status) => statusMeta(ticket.type, status).label).join('、')}
        >
            <span className="hx-ticket-row-body">
                <span className="hx-ticket-row-main">
                    <span className="hx-ticket-row-title-line">
                        <span className="hx-ticket-title-wrap">
                            <span className="hx-ticket-row-title">{ticket.title}</span>
                            {ticket.reminded ? (
                                <span className="hx-ticket-title-dot" title="已提醒管理" />
                            ) : null}
                            {ticket.contestChanged ? (
                                <span
                                    className="hx-ticket-title-dot hx-ticket-change-dot"
                                    style={{ right: ticket.reminded ? '-20px' : '-9px' }}
                                    title="有改动"
                                />
                            ) : null}
                        </span>
                        {ticket.pinned ? <span className="hx-ticket-pin">置顶</span> : null}
                    </span>
                    <span className="hx-ticket-row-category" style={{ color: typeColor }}>
                        {typeBase}
                        {typeExtra ? (
                            <span style={{ color: typeExtraColor }}> · {typeExtra}</span>
                        ) : null}
                        {displayStatuses.map((status) => {
                            const meta = statusMeta(ticket.type, status);
                            return (
                                <span
                                    key={status}
                                    className="hx-ticket-extra-status"
                                    style={{ color: meta.color, backgroundColor: meta.bg }}
                                >
                                    {meta.label}
                                </span>
                            );
                        })}
                    </span>
                </span>
                <span className="hx-ticket-row-side">
                    <span className="hx-ticket-row-meta">
                        <span className={`hx-ticket-row-owner${rootUserClass(owner)}`}>{ownerName}</span>
                        <ClockIcon />
                        <span>申请时间 {formatDateTime(ticket.createdAt || ticket.updatedAt)}</span>
                    </span>
                </span>
            </span>
        </Link>
    );
}

export default function TicketMain() {
    const { args } = usePageData();
    const {
        docs = [], count = 0, page = 1, pageCount = 1, udict = {},
        mine = false, types = [], status = '', order = 'desc', q = '',
    } = args as TicketListArgs;
    const buildUrl = useBuildUrl();
    useDocumentTitle('工单列表');
    const statusList = String(status || '').split(',').map((item) => item.trim()).filter(Boolean);
    const activeFilterCount = types.length + statusList.length + (order === 'asc' ? 1 : 0);
    const hasFilters = activeFilterCount > 0;
    const emptyText = (mine || hasFilters || q) ? '暂无符合条件的工单。' : '还没有工单。';

    return (
        <div className="hx-page hx-ticket-main-page">
            <section className="hx-card hx-ticket-list-header">
                <div className="hx-ticket-list-toolbar">
                    <h1 className="hx-page-title hx-ticket-list-title">工单列表</h1>
                    <div className="hx-ticket-list-actions">
                        <form
                            method="get"
                            action={buildUrl('ticket_main')}
                            className="hx-ticket-list-filter"
                        >
                            {mine ? <input type="hidden" name="mine" value="1" /> : null}
                            {types.length ? <input type="hidden" name="types" value={types.join(',')} /> : null}
                            {statusList.length ? <input type="hidden" name="status" value={statusList.join(',')} /> : null}
                            <div className="hx-ticket-search">
                                <input
                                    name="q"
                                    className="hx-ticket-search-input"
                                    defaultValue={q}
                                    placeholder="搜索工单标题"
                                    aria-label="搜索工单标题"
                                />
                                <button type="submit" className="hx-ticket-search-btn" aria-label="搜索">
                                    <SearchIcon />
                                </button>
                            </div>
                            <details className={`hx-ticket-menu${hasFilters ? ' is-active' : ''}`}>
                                <summary className="hx-ticket-menu-trigger" title="筛选与排序">
                                    <span className="hx-ticket-menu-dot" />
                                    {hasFilters ? '已筛选' : '全部'}
                                    <span className="hx-ticket-caret" />
                                </summary>
                                <div className="hx-ticket-menu-panel">
                                    <div className="hx-ticket-menu-section">
                                        <span className="hx-ticket-menu-label">类型</span>
                                        <div className="hx-ticket-menu-types">
                                            {TICKET_TYPE_GROUPS.map((group) => (
                                                <div key={group.category} className="hx-ticket-menu-type-group">
                                                    <span
                                                        className="hx-ticket-menu-type-label"
                                                        style={{ color: group.color }}
                                                    >
                                                        {group.label}
                                                    </span>
                                                    <div className="hx-ticket-menu-chips">
                                                        {group.types.map((type) => {
                                                            const active = types.includes(type);
                                                            const nextTypes = active
                                                                ? types.filter((item) => item !== type)
                                                                : [...types, type];
                                                            const typeCategory = CATEGORY_META[TICKET_TYPE_META[type].category];
                                                            return (
                                                                <Link
                                                                    key={type}
                                                                    to="ticket_main"
                                                                    query={filterQuery(nextTypes, mine, status, order, q)}
                                                                    className={`hx-ticket-chip${active ? ' is-active' : ''}`}
                                                                    style={{
                                                                        color: typeCategory.color,
                                                                        ...(active ? {
                                                                            borderColor: typeCategory.color,
                                                                            backgroundColor: typeCategory.bg,
                                                                        } : {}),
                                                                    }}
                                                                >
                                                                    {TICKET_TYPE_META[type].label}
                                                                </Link>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="hx-ticket-menu-section">
                                        <span className="hx-ticket-menu-label">状态（可多选）</span>
                                        <div className="hx-ticket-status-groups">
                                            <div className="hx-ticket-status-group">
                                                <span className="hx-ticket-menu-type-label">普通 / 文章 / 申诉工单</span>
                                                <div className="hx-ticket-menu-chips">
                                                    {GENERAL_STATUSES.map((item) => {
                                                        const key = `general:${item}`;
                                                        const active = statusList.includes(key);
                                                        const meta = GENERAL_STATUS_META[item];
                                                        const nextStatus = (active
                                                            ? statusList.filter((value) => value !== key)
                                                            : [...statusList, key]).join(',');
                                                        return (
                                                            <Link
                                                                key={key}
                                                                to="ticket_main"
                                                                query={filterQuery(types, mine, nextStatus, order, q)}
                                                                className={`hx-ticket-chip${active ? ' is-active' : ''}`}
                                                                style={{
                                                                    color: meta.color,
                                                                    ...(active ? {
                                                                        borderColor: meta.color,
                                                                        backgroundColor: meta.bg,
                                                                    } : {}),
                                                                }}
                                                            >
                                                                {meta.label}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                            <div className="hx-ticket-status-group">
                                                <span className="hx-ticket-menu-type-label">比赛工单</span>
                                                <div className="hx-ticket-menu-chips">
                                                    {CONTEST_STATUSES.map((item) => {
                                                        const key = `contest:${item}`;
                                                        const active = statusList.includes(key);
                                                        const meta = CONTEST_STATUS_META[item];
                                                        const nextStatus = (active
                                                            ? statusList.filter((value) => value !== key)
                                                            : [...statusList, key]).join(',');
                                                        return (
                                                            <Link
                                                                key={key}
                                                                to="ticket_main"
                                                                query={filterQuery(types, mine, nextStatus, order, q)}
                                                                className={`hx-ticket-chip${active ? ' is-active' : ''}`}
                                                                style={{
                                                                    color: meta.color,
                                                                    ...(active ? {
                                                                        borderColor: meta.color,
                                                                        backgroundColor: meta.bg,
                                                                    } : {}),
                                                                }}
                                                            >
                                                                {meta.label}
                                                            </Link>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="hx-ticket-menu-fields">
                                        <label>
                                            <span>时间排序</span>
                                            <select
                                                key={`order-${order}`}
                                                name="order"
                                                className="hx-select hx-select--sm"
                                                defaultValue={order}
                                                onChange={(event) => event.currentTarget.form?.requestSubmit()}
                                            >
                                                <option value="desc">从新到旧</option>
                                                <option value="asc">从旧到新</option>
                                            </select>
                                        </label>
                                    </div>
                                    <p className="hx-ticket-menu-note">
                                        可同时多选类型和状态；未完成状态优先，挂起置顶和已提醒管理的工单也会靠前；同优先级按更新时间排序；超过 3 天未处理的工单会排在正常工单之后（从第 10 位起）。
                                    </p>
                                    {hasFilters ? (
                                        <div className="hx-ticket-menu-actions">
                                            <Link
                                                to="ticket_main"
                                                query={filterQuery([], mine, '', 'desc', q)}
                                                className="hx-ticket-clear"
                                            >
                                                清除筛选
                                            </Link>
                                        </div>
                                    ) : null}
                                </div>
                            </details>
                        </form>
                        <details className={`hx-ticket-menu hx-ticket-scope-menu${mine ? ' is-active' : ''}`}>
                            <summary className="hx-ticket-menu-trigger" title="筛选创建者">
                                <span className="hx-ticket-menu-square" />
                                {mine ? '我创建的' : '全部工单'}
                                <span className="hx-ticket-caret" />
                            </summary>
                            <div className="hx-ticket-menu-panel hx-ticket-scope-panel">
                                <Link
                                    to="ticket_main"
                                    query={filterQuery(types, false, status, order, q)}
                                    className={`hx-ticket-menu-link${mine ? '' : ' is-active'}`}
                                >
                                    全部工单
                                </Link>
                                <Link
                                    to="ticket_main"
                                    query={filterQuery(types, true, status, order, q)}
                                    className={`hx-ticket-menu-link${mine ? ' is-active' : ''}`}
                                >
                                    我创建的
                                </Link>
                            </div>
                        </details>
                        <Link to="ticket_create" className="hx-btn hx-btn--primary hx-ticket-new-btn">+ 新建工单</Link>
                    </div>
                </div>
            </section>

            <section className="hx-card hx-ticket-list-card">
                {docs.length === 0 ? (
                    <div className="hx-ticket-list-empty">
                        <Empty>{emptyText}</Empty>
                    </div>
                ) : (
                    <div className="hx-ticket-list">
                        {docs.map((ticket) => (
                            <TicketRow
                                key={String(ticket._id)}
                                ticket={ticket}
                                owner={udict[String(ticket.owner)]}
                            />
                        ))}
                    </div>
                )}
                <div className="hx-ticket-list-footer">
                    <span className="hx-ticket-list-count">
                        共 {count} 张工单{q ? `，搜索「${q}」` : ''}
                    </span>
                    {pageCount > 1 ? (
                        <Pagination
                            current={page}
                            total={pageCount}
                            to="ticket_main"
                            query={filterQuery(types, mine, status, order, q)}
                        />
                    ) : null}
                </div>
            </section>
        </div>
    );
}
