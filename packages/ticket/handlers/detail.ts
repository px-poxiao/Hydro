import {
    ForbiddenError, Handler, NotFoundError, ObjectId, param, PRIV, Types, UserModel, ValidationError,
} from 'hydrooj';
import { TicketModel } from '../model';
import { statusMeta } from '../shared';

export class TicketDetailHandler extends Handler {
    tdoc: any;

    @param('tid', Types.ObjectId)
    async _prepare(domainId: string, tid: ObjectId) {
        const tdoc = await TicketModel.get(tid);
        if (!tdoc) throw new NotFoundError('Ticket');
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        if (!isAdmin && tdoc.type === 'contest' && tdoc.owner !== this.user._id) {
            throw new NotFoundError('Ticket');
        }
        this.tdoc = tdoc;
    }

    async get({ domainId }: { domainId: string }) {
        const tdoc = this.tdoc;
        const uids = [tdoc.owner, ...(tdoc.replies || []).map((item: any) => item.uid)];
        if (tdoc.assignee) uids.push(tdoc.assignee);
        const udict = await UserModel.getList(domainId, uids);
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        this.response.template = 'ticket_detail.html';
        this.response.body = {
            tdoc,
            udict,
            isAdmin,
            isOwner,
        };
    }

    @param('content', Types.Content)
    @param('status', Types.String, true)
    @param('silent', Types.Boolean, true)
    async postReply(domainId: string, content: string, status?: string, silent?: boolean) {
        const tdoc = this.tdoc;
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        if (!isAdmin && !isOwner) throw new ForbiddenError('You cannot reply to this ticket.');
        if (status && !isAdmin) throw new ForbiddenError('Only administrators can change the status.');
        if (status && !TicketModel.eligibleStatuses(tdoc.type).includes(status)) {
            throw new ValidationError('status');
        }
        let nextStatus = status;
        if (!isAdmin && isOwner && tdoc.status === 'replied') nextStatus = 'pending';
        const silentValue = silent === undefined ? (isAdmin && isOwner) : !!silent;
        await TicketModel.addReply(tdoc._id, this.user._id, content, nextStatus, silentValue);

        const link = `/ticket/${tdoc._id}`;
        const statusPart = nextStatus ? `，状态：${statusMeta(tdoc.type, nextStatus).label}` : '';
        if (isAdmin && !isOwner) {
            if (!silentValue) {
                await TicketModel.notifyUser(
                    tdoc.owner,
                    `你的工单 [${tdoc._id}](${link}) 有新的管理员回复${statusPart}。`,
                );
            }
        } else if (isOwner && !isAdmin) {
            await TicketModel.notifyManagers(
                `工单 [${tdoc._id}](${link})（${TicketModel.typeLabel(tdoc.type)}）有新的用户回复${statusPart}。`,
                tdoc.owner,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postPin() {
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can pin tickets.');
        await TicketModel.update(this.tdoc._id, { pinned: !this.tdoc.pinned });
        this.response.redirect = this.url('ticket_detail', { tid: this.tdoc._id });
    }
}
