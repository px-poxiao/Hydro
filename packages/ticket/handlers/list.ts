import {
    Handler, param, PRIV, Types, UserModel,
} from 'hydrooj';
import { TicketModel } from '../model';

export const TICKET_PAGE_SIZE = 20;

export class TicketMainHandler extends Handler {
    @param('page', Types.PositiveInt, true)
    async get(domainId: string, page = 1) {
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const filter: any = {};
        if (!isAdmin) {
            filter.$or = [{ type: { $ne: 'contest' } }, { owner: this.user._id }];
        }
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
        };
    }
}
