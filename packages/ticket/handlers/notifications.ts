import { Handler } from 'hydrooj';
import { TicketModel } from '../model';

export class TicketNotificationsHandler extends Handler {
    async get() {
        const notifications = await TicketModel.listNotifications(this.user._id);
        const unread = await TicketModel.unreadNotificationCount(this.user._id);
        this.UiContext.ticketUnread = unread;
        this.response.template = 'ticket_notifications.html';
        this.response.body = { notifications, unread };
    }

    async postReadAll() {
        await TicketModel.markAllNotificationsRead(this.user._id);
        this.UiContext.ticketUnread = 0;
        this.response.redirect = this.url('ticket_notifications');
    }
}
