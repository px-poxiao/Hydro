import '../styles.css';

import {
    Empty, Link, Markdown, useBuildUrl, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import { CONTEST_STATUS_META, GENERAL_STATUS_META, TicketType } from '../../shared';
import { TicketForm } from '../ticket-form';

interface TicketNotificationItem {
    _id: string;
    uid: number;
    content: string;
    ticketId?: string;
    read?: boolean;
    createdAt?: string;
    ticketStatus?: string;
    ticketType?: TicketType;
}

interface TicketNotificationsArgs {
    notifications?: TicketNotificationItem[];
    unread?: number;
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

function highlightStatuses(content: string, ticketType?: TicketType) {
    if (!ticketType) return content;
    const scope = ticketType === 'contest' ? 'contest' : 'general';
    const statusMap = ticketType === 'contest' ? CONTEST_STATUS_META : GENERAL_STATUS_META;
    const links = new Map(Object.entries(statusMap).map(([key, meta]) => (
        [meta.label, `[${meta.label}](#ticket-status-${scope}-${key})`]
    )));
    const replaceLabels = (segment: string) => {
        let result = segment;
        for (const [label, link] of links) result = result.split(label).join(link);
        return result;
    };
    return content
        .replace(/「([^」]*)」/g, (_match, inner: string) => `「${replaceLabels(inner)}」`)
        .replace(/状态：([^。\n]*)/g, (_match, inner: string) => `状态：${replaceLabels(inner)}`);
}

export default function TicketNotifications() {
    const { args } = usePageData();
    const { notifications = [], unread = 0 } = args as unknown as TicketNotificationsArgs;
    const buildUrl = useBuildUrl();
    const action = buildUrl('ticket_notifications');
    useDocumentTitle('通知');

    return (
        <div className="hx-page hx-ticket-notifications-page">
            <section className="hx-card">
                <div className="hx-ticket-page-head">
                    <div>
                        <h1 className="hx-page-title">通知</h1>
                        <p className="hx-page-subtitle">
                            共 {notifications.length} 条通知
                            {unread > 0 ? `，${unread} 条未读` : ''}
                        </p>
                    </div>
                    <div className="hx-ticket-notification-actions">
                        {unread > 0 ? (
                            <TicketForm action={action}>
                                <input type="hidden" name="operation" value="read_all" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">全部标为已读</button>
                            </TicketForm>
                        ) : null}
                        <Link to="ticket_main" className="hx-btn hx-btn--ghost hx-btn--sm">返回工单列表</Link>
                    </div>
                </div>

                {notifications.length === 0 ? (
                    <Empty>暂无通知。</Empty>
                ) : (
                    <div className="hx-ticket-notification-list">
                        {notifications.map((notification) => (
                            <article
                                key={notification._id}
                                className={`hx-ticket-notification${notification.read ? '' : ' is-unread'}`}
                            >
                                {notification.read ? null : (
                                    <span className="hx-ticket-notification-dot" aria-label="未读" />
                                )}
                                <div className="hx-ticket-notification-body">
                                    <div className="hx-ticket-notification-content">
                                        <Markdown>{highlightStatuses(notification.content, notification.ticketType)}</Markdown>
                                    </div>
                                    <div className="hx-ticket-notification-meta">
                                        <span>{formatTime(notification.createdAt)}</span>
                                        {notification.ticketId ? (
                                            <Link
                                                to="ticket_detail"
                                                params={{ tid: notification.ticketId }}
                                                className="hx-ticket-notification-link"
                                            >
                                                查看工单 →
                                            </Link>
                                        ) : null}
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
