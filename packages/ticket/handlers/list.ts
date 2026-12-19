import {
    Handler, param, PRIV, Types, UserModel,
} from 'hydrooj';
import { TicketModel } from '../model';
import { TICKET_TYPE_META } from '../shared';

export const TICKET_PAGE_SIZE = 20;

export class TicketMainHandler extends Handler {
    @param('page', Types.PositiveInt, true)
    @param('mine', Types.Boolean, true)
    @param('types', Types.String, true)
    async get(domainId: string, page = 1, mine = false, types = '') {
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const selectedTypes = String(types || '').split(',')
            .map((item) => item.trim())
            .filter((item) => item && Object.prototype.hasOwnProperty.call(TICKET_TYPE_META, item));
        const conditions: any[] = [];
        if (mine) conditions.push({ owner: this.user._id });
        if (selectedTypes.length) conditions.push({ type: { $in: selectedTypes } });
        if (!isAdmin) conditions.push({ $or: [{ type: { $ne: 'contest' } }, { owner: this.user._id }] });
        const filter: any = conditions.length ? { $and: conditions } : {};
        const { docs, count } = await TicketModel.list(filter, page, TICKET_PAGE_SIZE);
        const udict = await UserModel.getList(domainId, docs.map((doc) => doc.owner));
        this.response.template = 'ticket_main.html';
        this.response.body = {
            docs,
            count,
            page,
            pageCount: Math.ceil(count / TICKET_PAGE_SIZE),
            udict,
            isAdmin,
            mine,
            types: selectedTypes,
        };
    }
}
