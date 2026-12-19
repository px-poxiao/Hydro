import {
    ForbiddenError, Handler, param, PRIV, Types, ValidationError,
} from 'hydrooj';
import { TicketModel } from '../model';
import { TICKET_TYPE_META, TicketType } from '../shared';

export class TicketCreateHandler extends Handler {
    async get() {
        this.response.template = 'ticket_create.html';
        this.response.body = {};
    }

    @param('type', Types.String)
    @param('title', Types.String)
    @param('content', Types.Content)
    async postCreate(domainId: string, type: string, title: string, content: string) {
        const meta = TICKET_TYPE_META[type as TicketType];
        if (!meta) throw new ValidationError('type');
        if (meta.category !== 'general') throw new ValidationError('type');
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const permissionKey = TicketModel.permissionKey(type as TicketType);
        if (!isAdmin && await TicketModel.isRevoked(this.user._id, permissionKey)) {
            throw new ForbiddenError(`您已被禁止发布${meta.label}。`);
        }
        const ticketTitle = String(title || '').trim();
        if (!ticketTitle || ticketTitle.length > 120) throw new ValidationError('title');
        const tid = await TicketModel.add({
            type: type as TicketType,
            title: ticketTitle,
            content,
            owner: this.user._id,
            status: 'pending',
        });
        await TicketModel.notifyManagers(
            `新的工单 [${tid}](/ticket/${tid})（${meta.label}）已提交。`,
            this.user._id,
        );
        this.response.redirect = this.url('ticket_detail', { tid });
    }
}
