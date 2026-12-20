import { Handler } from 'hydrooj';
import { TicketModel } from '../model';

export class TicketNotificationsHandler extends Handler {
    async get() {
        await TicketModel.markAllNotificationsRead(this.user._id);
        const notifications = await TicketModel.listNotifications(this.user._id);
        const ticketIds = notifications.flatMap((item) => (item.ticketId ? [item.ticketId] : []));
        const tickets = ticketIds.length
            ? await TicketModel.coll.find({ _id: { $in: ticketIds } }).toArray()
            : [];
        const ticketMap = new Map(tickets.map((ticket) => [String(ticket._id), ticket]));
        this.UiContext.ticketUnread = 0;
        this.response.template = 'ticket_notifications.html';
        this.response.body = {
            notifications: notifications.map((notification) => {
                const ticket = notification.ticketId ? ticketMap.get(String(notification.ticketId)) : null;
                return { ...notification, ticketStatus: ticket?.status, ticketType: ticket?.type };
            }),
            unread: 0,
        };
    }

    async postReadAll() {
        await TicketModel.markAllNotificationsRead(this.user._id);
        this.UiContext.ticketUnread = 0;
        this.response.redirect = this.url('ticket_notifications');
    }
}
