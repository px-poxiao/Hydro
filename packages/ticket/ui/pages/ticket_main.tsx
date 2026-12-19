import '../styles.css';

import {
    Empty, Link, Pagination, useBuildUrl, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import {
    CATEGORY_META, CONTEST_STATUS_META, CONTEST_STATUSES, GENERAL_STATUS_META,
    GENERAL_STATUSES, statusMeta, TICKET_TYPE_META, TICKET_TYPES, TicketType,
} from '../../shared';

interface TicketItem {
    _id: string;
    type: TicketType;
    title: string;
    owner: number;
    status: string;
    pinned: boolean;
    reminded?: boolean;
    createdAt?: string;
    updatedAt?: string;
}

interface TicketListArgs {
    docs?: TicketItem[];
    count?: number;
    page?: number;
    pageCount?: number;
    udict?: Record<string, { uname?: string, displayName?: string }>;
    isAdmin?: boolean;
    mine?: boolean;
    types?: string[];
    status?: string;
    order?: string;
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

function filterQuery(types: string[], mine: boolean, status = '', order = 'desc') {
    const query: Record<string, string | undefined> = {
        mine: mine ? '1' : undefined,
        types: types.length ? types.join(',') : undefined,
        status: status || undefined,
    };
    if (order === 'asc') query.order = 'asc';
    return query;
}

export default function TicketMain() {
    const { args } = usePageData();
    const {
        docs = [], count = 0, page = 1, pageCount = 1, udict = {},
        mine = false, types = [], status = '', order = 'desc',
    } = args as TicketListArgs;
    const buildUrl = useBuildUrl();
    useDocumentTitle('工单列表');

    return (
        <div className="hx-page hx-ticket-main-page">
            <section className="hx-card">
                <div className="hx-ticket-page-head">
                    <div>
                        <h1 className="hx-page-title">工单列表</h1>
                        <p className="hx-page-subtitle">共 {count} 张工单</p>
                    </div>
                    <Link to="ticket_create" className="hx-btn hx-btn--primary">创建工单</Link>
                </div>

                <div className="hx-ticket-filters">
                    <div className="hx-ticket-filter-row">
                        <span className="hx-ticket-filter-label">筛选工单</span>
                        <Link
                            to="ticket_main"
                            query={filterQuery(types, !mine, status, order)}
                            className={`hx-ticket-chip${mine ? ' is-active' : ''}`}
                        >
                            我的工单
                        </Link>
                        {TICKET_TYPES.map((type) => {
                            const active = types.includes(type);
                            const nextTypes = active ? types.filter((item) => item !== type) : [...types, type];
                            return (
                                <Link
                                    key={type}
                                    to="ticket_main"
                                    query={filterQuery(nextTypes, mine, status, order)}
                                    className={`hx-ticket-chip${active ? ' is-active' : ''}`}
                                >
                                    {TICKET_TYPE_META[type].label}
                                </Link>
                            );
                        })}
                        {mine || types.length || status || order === 'asc' ? (
                            <Link to="ticket_main" className="hx-ticket-clear">清除筛选</Link>
                        ) : null}
                    </div>
                    <form method="get" action={buildUrl('ticket_main')} className="hx-ticket-filter-form">
                        {mine ? <input type="hidden" name="mine" value="1" /> : null}
                        {types.length ? <input type="hidden" name="types" value={types.join(',')} /> : null}
                        <label>
                            <span>状态</span>
                            <select
                                key={`status-${status}`}
                                name="status"
                                className="hx-select hx-select--sm"
                                defaultValue={status}
                            >
                                <option value="">全部状态</option>
                                <optgroup label="普通 / 文章 / 申诉工单">
                                    {GENERAL_STATUSES.map((item) => (
                                        <option key={`general:${item}`} value={`general:${item}`}>
                                            {GENERAL_STATUS_META[item].label}
                                        </option>
                                    ))}
                                </optgroup>
                                <optgroup label="比赛工单">
                                    {CONTEST_STATUSES.map((item) => (
                                        <option key={`contest:${item}`} value={`contest:${item}`}>
                                            {CONTEST_STATUS_META[item].label}
                                        </option>
                                    ))}
                                </optgroup>
                            </select>
                        </label>
                        <label>
                            <span>更新时间</span>
                            <select
                                key={`order-${order}`}
                                name="order"
                                className="hx-select hx-select--sm"
                                defaultValue={order}
                            >
                                <option value="desc">从新到旧</option>
                                <option value="asc">从旧到新</option>
                            </select>
                        </label>
                        <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">应用</button>
                        {status || order === 'asc' ? (
                            <Link
                                to="ticket_main"
                                query={filterQuery(types, mine, '', 'desc')}
                                className="hx-ticket-clear"
                            >
                                重置状态 / 时间
                            </Link>
                        ) : null}
                    </form>
                    <p className="hx-ticket-filter-hint">
                        可同时多选类型；不选「我的工单」时显示所有人的工单。列表按挂起置顶、最近更新时间排序；超过 3 天未处理的工单会排在正常工单之后（从第 10 位起）。
                    </p>
                </div>

                {docs.length === 0 ? (
                    <Empty>还没有工单。</Empty>
                ) : (
                    <div className="hx-table-scroll">
                        <table className="hx-table hx-ticket-table">
                            <thead>
                                <tr>
                                    <th>标题</th>
                                    <th>类型</th>
                                    <th>分类</th>
                                    <th>状态</th>
                                    <th>发起人</th>
                                    <th>更新时间</th>
                                </tr>
                            </thead>
                            <tbody>
                                {docs.map((ticket) => {
                                    const typeMeta = TICKET_TYPE_META[ticket.type];
                                    const categoryMeta = CATEGORY_META[typeMeta.category];
                                    const stMeta = statusMeta(ticket.type, ticket.status);
                                    const owner = udict[String(ticket.owner)];
                                    return (
                                        <tr key={String(ticket._id)}>
                                            <td>
                                                <span className="hx-ticket-title-wrap">
                                                    <Link
                                                        to="ticket_detail"
                                                        params={{ tid: String(ticket._id) }}
                                                        className="hx-ticket-title-link"
                                                    >
                                                        {ticket.title}
                                                    </Link>
                                                    {ticket.reminded ? (
                                                        <span className="hx-ticket-title-dot" title="已提醒管理" />
                                                    ) : null}
                                                </span>
                                                {ticket.pinned ? <span className="hx-ticket-pin">置顶</span> : null}
                                            </td>
                                            <td>{typeMeta.label}</td>
                                            <td>
                                                <span className="hx-tag" style={{ color: categoryMeta.color, background: categoryMeta.bg }}>
                                                    {categoryMeta.label}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="hx-tag" style={{ color: stMeta.color, background: stMeta.bg }}>
                                                    {stMeta.label}
                                                </span>

                                            </td>
                                            <td>{owner?.displayName || owner?.uname || `#${ticket.owner}`}</td>
                                            <td>{formatTime(ticket.updatedAt || ticket.createdAt)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {pageCount > 1 ? (
                    <Pagination
                        current={page}
                        total={pageCount}
                        to="ticket_main"
                        query={filterQuery(types, mine, status, order)}
                    />
                ) : null}
            </section>
        </div>
    );
}
