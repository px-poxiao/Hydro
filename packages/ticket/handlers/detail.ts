import {
    ForbiddenError, Handler, NotFoundError, ObjectId, param, PRIV, Types, UserModel, ValidationError,
} from 'hydrooj';
import { TicketModel } from '../model';
import { CONTEST_STEPS, statusMeta } from '../shared';
import { applyTicketCompletion } from './completion';

function daysFromShanghaiToday(dateStr: string) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) return null;
    const target = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const cst = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const today = Date.UTC(cst.getUTCFullYear(), cst.getUTCMonth(), cst.getUTCDate());
    return Math.round((target - today) / (24 * 60 * 60 * 1000));
}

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
        if (tdoc.article?.owner) uids.push(tdoc.article.owner);
        if (tdoc.user?.targetUid) uids.push(tdoc.user.targetUid);
        const udict = await UserModel.getList(domainId, uids);
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        await TicketModel.markTicketNotificationsRead(this.user._id, tdoc._id);
        this.UiContext.ticketUnread = await TicketModel.unreadNotificationCount(this.user._id);
        const recommend = tdoc.article?.docId
            ? await TicketModel.recommendColl.findOne({ _id: tdoc.article.docId })
            : null;
        const targetState = tdoc.type === 'user_appeal' && tdoc.user?.targetUid && isAdmin
            ? await TicketModel.getUserState(tdoc.user.targetUid)
            : null;
        const applicantState = tdoc.type === 'user_appeal' && isAdmin
            ? await TicketModel.getUserState(tdoc.owner)
            : null;
        let managers: { uid: number, uname: string }[] = [];
        if (isAdmin && tdoc.type === 'contest') {
            const managerUids = await TicketModel.getManagerUids();
            const managerDict = await UserModel.getList(domainId, managerUids);
            managers = managerUids.map((uid) => ({
                uid,
                uname: managerDict[uid]?.uname || `#${uid}`,
            }));
        }
        const daysToContest = tdoc.contest?.contestDate
            ? daysFromShanghaiToday(tdoc.contest.contestDate)
            : null;
        const canUpcoming = isOwner && tdoc.type === 'contest' && tdoc.status === 'reviewed'
            && daysToContest !== null && daysToContest >= 0 && daysToContest <= 3;
        this.response.template = 'ticket_detail.html';
        this.response.body = {
            tdoc,
            udict,
            isAdmin,
            isOwner,
            recommend,
            targetState,
            applicantState,
            managers,
            canUpcoming,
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
        if (isAdmin && nextStatus) {
            await applyTicketCompletion(tdoc, nextStatus, this.user._id);
        }

        const link = `/ticket/${tdoc._id}`;
        const statusPart = nextStatus ? `，状态：${statusMeta(tdoc.type, nextStatus).label}` : '';
        if (isAdmin && !isOwner) {
            if (!silentValue) {
                await TicketModel.notifyUser(
                    tdoc.owner,
                    `你的工单 [${tdoc._id}](${link}) 有新的管理员回复${statusPart}。`,
                    tdoc._id,
                );
            }
        } else if (isAdmin && isOwner && !silentValue) {
            await TicketModel.notifyUser(
                tdoc.owner,
                `你的工单 [${tdoc._id}](${link}) 有新的管理员回复${statusPart}。`,
                tdoc._id,
            );
        } else if (isOwner && !isAdmin) {
            await TicketModel.notifyManagers(
                `工单 [${tdoc._id}](${link})（${TicketModel.typeLabel(tdoc.type)}）有新的用户回复${statusPart}。`,
                tdoc.owner,
                tdoc._id,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postPin() {
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can pin tickets.');
        await TicketModel.update(this.tdoc._id, { pinned: !this.tdoc.pinned });
        this.response.redirect = this.url('ticket_detail', { tid: this.tdoc._id });
    }

    @param('step', Types.String)
    async postStep(domainId: string, step: string) {
        const tdoc = this.tdoc;
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        if (!isAdmin && !isOwner) throw new ForbiddenError('You cannot edit this ticket.');
        const stepMeta = CONTEST_STEPS.find((item) => item.key === step);
        if (tdoc.type !== 'contest' || !tdoc.contest || !stepMeta) throw new ValidationError('step');
        const current = !!tdoc.contest.steps?.[step];
        const steps = { ...(tdoc.contest.steps || {}), [step]: !current };
        await TicketModel.update(tdoc._id, { contest: { ...tdoc.contest, steps } });
        const link = `/ticket/${tdoc._id}`;
        const message = `比赛工单 [${tdoc._id}](${link}) 的步骤「${stepMeta.label}」已${current ? '取消完成' : '完成'}。`;
        if (isAdmin && !isOwner) await TicketModel.notifyUser(tdoc.owner, message, tdoc._id);
        else if (!isAdmin) await TicketModel.notifyManagers(message, tdoc.owner, tdoc._id);
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postRemind() {
        const tdoc = this.tdoc;
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        if (!isAdmin && !isOwner) throw new ForbiddenError('You cannot remind the managers for this ticket.');
        if (tdoc.type !== 'contest') throw new ValidationError('type');
        await TicketModel.update(tdoc._id, { reminded: true });
        await TicketModel.notifyManagers(
            `比赛工单 [${tdoc._id}](/ticket/${tdoc._id}) 已提醒管理，请尽快查看。`,
            this.user._id,
            tdoc._id,
        );
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postCancelRemind() {
        const tdoc = this.tdoc;
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can cancel reminders.');
        if (!tdoc.reminded) {
            this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
            return;
        }
        await TicketModel.update(tdoc._id, { reminded: false });
        if (tdoc.owner !== this.user._id) {
            await TicketModel.notifyUser(tdoc.owner, `管理员已取消比赛工单 [${tdoc._id}](/ticket/${tdoc._id}) 的提醒。`, tdoc._id);
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    @param('cooldown', Types.String)
    @param('days', Types.Int, true)
    async postSetCooldown(domainId: string, cooldown: string, days?: number) {
        const tdoc = this.tdoc;
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can set the cooldown.');
        if (tdoc.type !== 'user_appeal' || !tdoc.user?.targetUid) throw new ValidationError('type');
        let ms = 0;
        if (cooldown === '1h') ms = 60 * 60 * 1000;
        else if (cooldown === '3h') ms = 3 * 60 * 60 * 1000;
        else if (cooldown === '1d') ms = 24 * 60 * 60 * 1000;
        else if (cooldown === 'custom') {
            if (!Number.isInteger(days) || (days as number) < 1 || (days as number) > 365) {
                throw new ValidationError('days');
            }
            ms = (days as number) * 24 * 60 * 60 * 1000;
        } else if (cooldown !== '0') {
            throw new ValidationError('cooldown');
        }
        const when = new Date(Date.now() + ms);
        await TicketModel.setNextAppealAt(tdoc.owner, when);
        if (tdoc.owner !== this.user._id) {
            await TicketModel.notifyUser(
                tdoc.owner,
                `管理员已将你下次可提交用户申诉工单的时间设置为 ${when.toISOString()}。`,
                tdoc._id,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    @param('assignee', Types.Int)
    async postAssign(domainId: string, assignee: number) {
        const tdoc = this.tdoc;
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can assign tickets.');
        if (tdoc.type !== 'contest') throw new ValidationError('type');
        let target: any = null;
        if (assignee) {
            target = await UserModel.getById(domainId, assignee);
            if (!target || !target.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ValidationError('assignee');
        }
        await TicketModel.update(tdoc._id, { assignee: target ? target._id : null });
        if (target && target._id !== this.user._id) {
            await TicketModel.notifyUser(
                target._id,
                `你被分配为比赛工单 [${tdoc._id}](/ticket/${tdoc._id}) 的责任人。`,
                tdoc._id,
            );
        }
        if (tdoc.owner !== this.user._id) {
            await TicketModel.notifyUser(
                tdoc.owner,
                target
                    ? `你的工单 [${tdoc._id}](/ticket/${tdoc._id}) 已分配责任人：${target.uname}。`
                    : `你的工单 [${tdoc._id}](/ticket/${tdoc._id}) 已取消责任人。`,
                tdoc._id,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postUpcoming() {
        const tdoc = this.tdoc;
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        if (!isAdmin && !isOwner) throw new ForbiddenError('You cannot change this ticket.');
        if (tdoc.type !== 'contest' || tdoc.status !== 'reviewed') {
            throw new ForbiddenError('Only reviewed contest tickets can be marked as upcoming.');
        }
        const daysToContest = tdoc.contest?.contestDate
            ? daysFromShanghaiToday(tdoc.contest.contestDate)
            : null;
        if (daysToContest === null || daysToContest < 0 || daysToContest > 3) {
            throw new ForbiddenError('The contest date is not within the next 3 days.');
        }
        await TicketModel.update(tdoc._id, { status: 'upcoming' });
        const message = `比赛工单 [${tdoc._id}](/ticket/${tdoc._id}) 已标记为即将举办。`;
        if (isAdmin && !isOwner) await TicketModel.notifyUser(tdoc.owner, message, tdoc._id);
        else if (!isAdmin) await TicketModel.notifyManagers(message, tdoc.owner, tdoc._id);
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }
}
