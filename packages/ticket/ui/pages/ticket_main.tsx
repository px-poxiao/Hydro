import {
    Empty, Pagination, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import '../styles.css';
import {
    CATEGORY_META, TICKET_TYPE_META, TicketType, statusMeta,
} from '../../shared';

interface TicketItem {
    _id: string;
    type: TicketType;
    title: string;
    owner: number;
    status: string;
    pinned: boolean;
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
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

export default function TicketMain() {
    const { args } = usePageData();
    const {
        docs = [], count = 0, page = 1, pageCount = 1, udict = {},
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
                                                <a href={`/ticket/${ticket._id}`} className="hx-ticket-title-link">
                                                    {ticket.title}
                                                </a>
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
                    <Pagination current={page} total={pageCount} to="ticket_main" />
                ) : null}
            </section>
        </div>
    );
}
