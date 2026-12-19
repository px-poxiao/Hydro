import '../styles.css';

import {
    Empty, Link, Pagination, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import {
    CATEGORY_META, statusMeta,
    TICKET_TYPE_META, TICKET_TYPES, TicketType } from '../../shared';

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
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

function filterQuery(types: string[], mine: boolean) {
    return {
        mine: mine ? '1' : undefined,
        types: types.length ? types.join(',') : undefined,
    };
}

export default function TicketMain() {
    const { args } = usePageData();
    const {
        docs = [], count = 0, page = 1, pageCount = 1, udict = {},
        mine = false, types = [],
    } = args as TicketListArgs;
    useDocumentTitle('工单列表');

    return (
        <div className="hx-page">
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
                            query={filterQuery(types, !mine)}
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
                                    query={filterQuery(nextTypes, mine)}
                                    className={`hx-ticket-chip${active ? ' is-active' : ''}`}
                                >
                                    {TICKET_TYPE_META[type].label}
                                </Link>
                            );
                        })}
                        {mine || types.length ? (
                            <Link to="ticket_main" className="hx-ticket-clear">清除筛选</Link>
                        ) : null}
                    </div>
                    <p className="hx-ticket-filter-hint">可同时多选类型；不选「我的工单」时显示所有人的工单。</p>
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
                                                <Link
                                                    to="ticket_detail"
                                                    params={{ tid: String(ticket._id) }}
                                                    className="hx-ticket-title-link"
                                                >
                                                    {ticket.title}
                                                </Link>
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
                                                {ticket.reminded ? (
                                                    <span className="hx-ticket-remind-dot" title="已提醒管理">●</span>
                                                ) : null}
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
                        query={filterQuery(types, mine)}
                    />
                ) : null}
            </section>
        </div>
    );
}
