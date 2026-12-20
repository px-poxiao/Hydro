import {
    Handler, param, PRIV, Types, UserModel,
} from 'hydrooj';
import { TicketModel } from '../model';
import { CONTEST_STATUSES, GENERAL_STATUSES, TICKET_TYPE_META } from '../shared';

export const TICKET_PAGE_SIZE = 20;

export class TicketMainHandler extends Handler {
    @param('page', Types.PositiveInt, true)
    @param('mine', Types.Boolean, true)
    @param('types', Types.String, true)
    @param('status', Types.String, true)
    @param('order', Types.String, true)
    @param('q', Types.String, true)
    async get(domainId: string, page = 1, mine = false, types = '', status = '', order = '', q = '') {
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const selectedTypes = String(types || '').split(',')
            .map((item) => item.trim())
            .filter((item) => item && Object.hasOwn(TICKET_TYPE_META, item));
        const [statusScope, statusKey] = String(status || '').split(':');
        let selectedStatus = '';
        const conditions: any[] = [];
        if (mine) conditions.push({ owner: this.user._id });
        if (selectedTypes.length) conditions.push({ type: { $in: selectedTypes } });
        if (statusScope === 'general' && (GENERAL_STATUSES as readonly string[]).includes(statusKey)) {
            conditions.push({ type: { $ne: 'contest' }, status: statusKey });
            selectedStatus = `general:${statusKey}`;
        } else if (statusScope === 'contest' && (CONTEST_STATUSES as readonly string[]).includes(statusKey)) {
            conditions.push({ type: 'contest', status: statusKey });
            selectedStatus = `contest:${statusKey}`;
        }
        if (!isAdmin) conditions.push({ $or: [{ type: { $ne: 'contest' } }, { owner: this.user._id }] });
        const filter: any = conditions.length ? { $and: conditions } : {};
        const timeOrder = order === 'asc' ? 'asc' : 'desc';
        const keyword = String(q || '').trim().slice(0, 120);
        const { docs, count } = await TicketModel.list(filter, page, TICKET_PAGE_SIZE, timeOrder, keyword);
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
            status: selectedStatus,
            order: timeOrder,
            q: keyword,
        };
    }
}
