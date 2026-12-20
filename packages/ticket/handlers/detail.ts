import {
    avatar, ForbiddenError, Handler, NotFoundError, ObjectId, param, PRIV, Types, UserModel, ValidationError,
} from 'hydrooj';
import { TicketModel } from '../model';
import {
    CONTEST_DIFFICULTY_CHOICES, CONTEST_DIV_OPTIONS, CONTEST_KIND_META, CONTEST_STEPS,
    parseAssigneeText, statusMeta, TICKET_TYPE_META,
    TICKET_TYPES, userPermissionGroup } from '../shared';
import { applyTicketCompletion } from './completion';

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
        const uids = [
            tdoc.owner,
            ...(tdoc.replies || []).map((item: any) => item.uid),
            ...(tdoc.statusHistory || []).map((item) => item.uid),
        ];
        if (tdoc.assignee) uids.push(tdoc.assignee);
        if (tdoc.article?.owner) uids.push(tdoc.article.owner);
        if (tdoc.user?.targetUid) uids.push(tdoc.user.targetUid);
        const assigneeNames = new Set<string>();
        const collectAssigneeNames = (value?: string) => {
            const parsed = parseAssigneeText(value || '');
            if (!parsed) return;
            if (parsed.kind === 'changed') {
                assigneeNames.add(parsed.from);
                assigneeNames.add(parsed.to);
            } else if (parsed.kind === 'assigned') {
                assigneeNames.add(parsed.to);
            } else {
                assigneeNames.add(parsed.from);
            }
        };
        for (const entry of tdoc.statusHistory || []) collectAssigneeNames(entry.text);
        for (const reply of tdoc.replies || []) collectAssigneeNames(reply.content);
        if (assigneeNames.size) {
            const assigneeUsers = await Promise.all(
                [...assigneeNames].map((name) => UserModel.getByUname(domainId, name)),
            );
            for (const user of assigneeUsers) if (user) uids.push(user._id);
        }
        const udict = await UserModel.getList(domainId, uids);
        const avatarUrls: Record<number, string> = {};
        for (const [uid, udoc] of Object.entries(udict)) {
            const hash = (udoc as any)?.avatar;
            if (hash) avatarUrls[Number(uid)] = avatar(hash, 96);
        }
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        const recommend = tdoc.article?.docId
            ? await TicketModel.recommendColl.findOne({ _id: tdoc.article.docId })
            : null;
        const targetState = tdoc.type === 'user_appeal' && tdoc.user?.targetUid && isAdmin
            ? await TicketModel.getUserState(tdoc.user.targetUid)
            : null;
        const applicantState = tdoc.type === 'user_appeal' && isAdmin
            ? await TicketModel.getUserState(tdoc.owner)
            : null;
        this.response.template = 'ticket_detail.html';
        this.response.body = {
            tdoc,
            udict,
            avatarUrls,
            isAdmin,
            isOwner,
            recommend,
            targetState,
            applicantState,
        };
    }

    @param('content', Types.Content, true)
    @param('status', Types.String, true)
    @param('silent', Types.Boolean, true)
    @param('notify', Types.Boolean, true)
    async postReply(domainId: string, content?: string, status?: string, silent?: boolean, notify?: boolean) {
        const tdoc = this.tdoc;
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const isOwner = tdoc.owner === this.user._id;
        if (!isAdmin && !isOwner) throw new ForbiddenError('You cannot reply to this ticket.');
        const currentStatuses = tdoc.statuses?.length ? tdoc.statuses : [tdoc.status];
        const requestedStatuses = [...new Set(String(status || '').split(',')
            .map((item) => item.trim())
            .filter(Boolean))];
        if (requestedStatuses.length && !isAdmin) throw new ForbiddenError('Only administrators can change the status.');
        if (requestedStatuses.some((item) => !TicketModel.eligibleStatuses(tdoc.type).includes(item))) {
            throw new ValidationError('status');
        }
        if (requestedStatuses.filter((item) => item !== 'waiting_update').length > 1) {
            throw new ValidationError('status');
        }
        const text = String(content || '').trim();
        const statusChanged = requestedStatuses.length > 0 && (
            requestedStatuses.length !== currentStatuses.length
            || requestedStatuses.some((item) => !currentStatuses.includes(item))
        );
        if (!text && (!isAdmin || !statusChanged)) {
            throw new ValidationError('content');
        }
        let nextStatus: string | undefined;
        let nextStatuses: string[] | undefined;
        if (statusChanged) {
            nextStatus = requestedStatuses.find((item) => item === 'completed')
                || requestedStatuses.find((item) => item !== 'waiting_update' && item === tdoc.status)
                || requestedStatuses.find((item) => item !== 'waiting_update')
                || requestedStatuses[0];
            nextStatuses = [nextStatus, ...requestedStatuses.filter((item) => item !== nextStatus)];
        }
        if (!isAdmin && isOwner && tdoc.status === 'replied') {
            nextStatus = 'pending';
            nextStatuses = ['pending', ...currentStatuses.filter((item) => item !== 'replied' && item !== 'pending')];
        }
        const notifyOwner = isAdmin && (notify === undefined ? (statusChanged || !isOwner) : !!notify);
        const silentValue = silent === undefined ? (isAdmin && !notifyOwner) : !!silent;
        if (text) {
            await TicketModel.addReply(tdoc._id, this.user._id, text, nextStatus, silentValue, nextStatuses);
            if (isAdmin && tdoc.reminded) {
                await TicketModel.update(tdoc._id, { reminded: false });
            }
        } else {
            await TicketModel.update(tdoc._id, {
                ...(nextStatus ? { status: nextStatus } : {}),
                ...(nextStatuses ? { statuses: nextStatuses } : {}),
                ...(isAdmin && tdoc.reminded ? { reminded: false } : {}),
            });
        }
        if (nextStatuses && (
            nextStatuses.length !== currentStatuses.length
            || nextStatuses.some((item) => !currentStatuses.includes(item))
        )) {
            await TicketModel.addStatusHistory(tdoc._id, this.user._id, nextStatuses, isAdmin);
        }
        if (isAdmin && statusChanged && nextStatuses?.includes('completed')) {
            await applyTicketCompletion(tdoc, 'completed', this.user._id);
        }

        const link = `/ticket/${tdoc._id}`;
        const labels = nextStatuses?.length
            ? nextStatuses.map((item) => statusMeta(tdoc.type, item).label)
            : [];
        const currentLabels = currentStatuses.map((item) => statusMeta(tdoc.type, item).label);
        const statusPart = labels.length ? `，状态：${labels.join('、')}` : '';
        const replyMessage = text
            ? `你的工单 [${tdoc.title}](${link}) 有新的回复${statusPart}。`
            : `你的工单 [${tdoc.title}](${link}) 的状态从「${currentLabels.join('、')}」更改为「${labels.join('、')}」。`;
        if (notifyOwner) {
            await TicketModel.notifyUser(tdoc.owner, replyMessage, tdoc._id);
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postPin() {
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can pin tickets.');
        await TicketModel.update(this.tdoc._id, { pinned: !this.tdoc.pinned });
        this.response.redirect = this.url('ticket_detail', { tid: this.tdoc._id });
    }

    @param('title', Types.String, true)
    @param('content', Types.Content, true)
    @param('type', Types.String, true)
    @param('targetUname', Types.String, true)
    @param('permissionKeys', Types.Any, true)
    @param('contestKind', Types.String, true)
    @param('contestDiv', Types.String, true)
    @param('difficultyMin', Types.Int, true)
    @param('difficultyMax', Types.Int, true)
    @param('contactWx', Types.String, true)
    @param('contactQq', Types.String, true)
    @param('relatedContestId', Types.String, true)
    @param('domainPosition', Types.String, true)
    @param('domainPositionText', Types.String, true)
    @param('articleId', Types.String, true)
    @param('pinAmount', Types.Int, true)
    async postEdit(
        domainId: string, title?: string, content?: string, type?: string,
        targetUname?: string, permissionKeys?: string[],
        contestKind?: string, contestDiv?: string, difficultyMin?: number, difficultyMax?: number,
        contactWx?: string, contactQq?: string,
        relatedContestId?: string,
        domainPosition?: string, domainPositionText?: string,
        articleId?: string, pinAmount?: number,
    ) {
        const revoke: Record<string, number> = {};
        for (const [key, value] of Object.entries((this.args as any) || {})) {
            if (!key.startsWith('revoke:')) continue;
            const permission = userPermissionGroup(key.slice('revoke:'.length));
            if (!permission) continue;
            const days = Number(value);
            if (String(value).trim() !== '' && Number.isFinite(days) && days >= 0) revoke[permission.key] = days;
        }
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const tdoc = this.tdoc;
        const isContestOwner = tdoc.owner === this.user._id && tdoc.type === 'contest';
        const isArticleOwner = tdoc.owner === this.user._id
            && TICKET_TYPE_META[tdoc.type as keyof typeof TICKET_TYPE_META].category === 'article';
        if (!isAdmin && !isContestOwner && !isArticleOwner) {
            throw new ForbiddenError('You cannot edit this ticket.');
        }
        const contestFieldsLocked = !isAdmin && isContestOwner
            && !['applying', 'waiting'].includes(tdoc.status);
        if (contestFieldsLocked && tdoc.contest) {
            if ((contestKind && contestKind !== tdoc.contest.kind)
                || (contestDiv && contestDiv !== tdoc.contest.div)
                || (difficultyMin !== undefined && difficultyMin !== tdoc.contest.difficultyMin)
                || (difficultyMax !== undefined && difficultyMax !== tdoc.contest.difficultyMax)) {
                throw new ForbiddenError('Only administrators can change the contest type, group or difficulty after initial review.');
            }
        }
        const nextTitle = String(title === undefined ? tdoc.title : title).trim();
        const nextContent = String(content === undefined ? tdoc.content : content);
        let nextType = tdoc.type;
        if (type !== undefined && type !== '') {
            if (!TICKET_TYPES.includes(type as any)) throw new ValidationError('type');
            const nextTypeMeta = TICKET_TYPE_META[type as keyof typeof TICKET_TYPE_META];
            const oldTypeMeta = TICKET_TYPE_META[tdoc.type as keyof typeof TICKET_TYPE_META];
            if (nextTypeMeta.category !== oldTypeMeta.category) {
                throw new ValidationError('type');
            }
            nextType = type as typeof tdoc.type;
        }
        if (!nextTitle || nextTitle.length > 120) throw new ValidationError('title');
        if (!nextContent.trim()) throw new ValidationError('content');
        const patch: Record<string, any> = { title: nextTitle, content: nextContent };
        if (nextType !== tdoc.type) patch.type = nextType;
        if (tdoc.article) {
            const nextArticle = { ...tdoc.article };
            let articleChanged = false;
            if (articleId !== undefined) {
                const nextArticleId = String(articleId).trim();
                if (!nextArticleId) throw new ValidationError('articleId');
                if (nextArticleId !== tdoc.article.docId) {
                    const resolved = await TicketModel.resolveArticle(nextArticleId);
                    if (!resolved || !resolved.owner) throw new ValidationError('articleId');
                    nextArticle.docId = resolved.docId;
                    nextArticle.owner = resolved.owner;
                    nextArticle.ownerUname = resolved.ownerUname;
                    nextArticle.title = resolved.title;
                    articleChanged = true;
                }
            }
            if (pinAmount !== undefined) {
                if (nextType === 'article_recommend') {
                    if (![1, 2, 3].includes(pinAmount)) throw new ValidationError('pinAmount');
                    if (nextArticle.pinAmount !== pinAmount) {
                        nextArticle.pinAmount = pinAmount;
                        articleChanged = true;
                    }
                }
            }
            if (nextType !== 'article_recommend' && nextArticle.pinAmount !== undefined) {
                delete nextArticle.pinAmount;
                articleChanged = true;
            }
            if (articleChanged) patch.article = nextArticle;
        }
        if (tdoc.contest) {
            const nextContest = { ...tdoc.contest };
            if (contestKind && CONTEST_KIND_META[contestKind as keyof typeof CONTEST_KIND_META]) {
                nextContest.kind = contestKind;
            }
            if (contestDiv && CONTEST_DIV_OPTIONS.includes(contestDiv)) {
                nextContest.div = contestDiv;
            }
            if (difficultyMin !== undefined && CONTEST_DIFFICULTY_CHOICES.includes(difficultyMin)) {
                nextContest.difficultyMin = difficultyMin;
            }
            if (difficultyMax !== undefined && CONTEST_DIFFICULTY_CHOICES.includes(difficultyMax)) {
                nextContest.difficultyMax = difficultyMax;
            }
            if (contactWx !== undefined) nextContest.contactWx = contactWx;
            if (contactQq !== undefined) nextContest.contactQq = contactQq;
            if (relatedContestId !== undefined) nextContest.relatedContestId = relatedContestId.trim();
            if (domainPosition !== undefined) {
                nextContest.hasDomain = domainPosition === '有';
                if (domainPosition !== '有') nextContest.domainPosition = '';
            }
            if (domainPositionText !== undefined && nextContest.hasDomain) {
                nextContest.domainPosition = domainPositionText;
            }
            if (JSON.stringify(nextContest) !== JSON.stringify(tdoc.contest)) {
                patch.contest = nextContest;
            }
        }
        if (tdoc.user) {
            const keys = [...new Set(
                (Array.isArray(permissionKeys) ? permissionKeys : [permissionKeys].filter(Boolean))
                    .map((key: any) => userPermissionGroup(String(key || ''))?.key)
                    .filter((key: string): key is string => !!key),
            )];
            const permissions = [
                ...Object.entries(revoke).map(([key, days]) => ({ key, mode: 'revoke', days })),
                ...keys.map((key: string) => ({ key, mode: 'add' })),
            ];
            let nextTargetUid = tdoc.user.targetUid;
            let nextTargetUname = tdoc.user.targetUname;
            if (targetUname && targetUname !== tdoc.user.targetUname) {
                const resolved = await TicketModel.resolveUserByIdOrName(targetUname);
                if (!resolved) throw new ValidationError('targetUname');
                nextTargetUid = resolved.uid;
                nextTargetUname = resolved.uname;
            }
            const userPatch: Record<string, any> = {
                targetUid: nextTargetUid,
                targetUname: nextTargetUname,
                permissions,
            };
            patch.user = { ...tdoc.user, ...userPatch };
        }
        const changed = nextTitle !== tdoc.title || nextContent !== tdoc.content
            || nextType !== tdoc.type || JSON.stringify(patch.user) !== JSON.stringify(tdoc.user)
            || JSON.stringify(patch.contest) !== JSON.stringify(tdoc.contest)
            || JSON.stringify(patch.article) !== JSON.stringify(tdoc.article);
        if (changed) {
            await TicketModel.update(tdoc._id, patch);
            if (tdoc.owner !== this.user._id) {
                await TicketModel.notifyUser(
                    tdoc.owner,
                    `你的工单 [${tdoc.title}](/ticket/${tdoc._id}) 的内容已修改。`,
                    tdoc._id,
                );
            }
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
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
        const message = `比赛工单 [${tdoc.title}](${link}) 的步骤「${stepMeta.label}」已${current ? '取消完成' : '完成'}。`;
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
            `比赛工单 [${tdoc.title}](/ticket/${tdoc._id}) 已提醒管理，请尽快查看。`,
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
            await TicketModel.notifyUser(tdoc.owner, `你的比赛工单 [${tdoc.title}](/ticket/${tdoc._id}) 的提醒已取消。`, tdoc._id);
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    async postCancelChange() {
        const tdoc = this.tdoc;
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can cancel contest changes.');
        if (!tdoc.contestChanged) {
            this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
            return;
        }
        await TicketModel.update(tdoc._id, { contestChanged: false });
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
                `你下次可提交用户申诉工单的时间已设置为 ${when.toISOString()}。`,
                tdoc._id,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }

    @param('assignee', Types.String, true)
    async postAssign(domainId: string, assignee?: string) {
        const tdoc = this.tdoc;
        if (!this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) throw new ForbiddenError('Only administrators can assign tickets.');
        const input = String(assignee || '').trim();
        let target: { uid: number, uname: string } | null = null;
        if (input && input !== '0') {
            target = await TicketModel.resolveUserByIdOrName(input);
            if (!target) throw new ValidationError('assignee');
        }
        const nextAssignee = target ? target.uid : null;
        if ((tdoc.assignee || null) === nextAssignee) {
            this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
            return;
        }
        const previousAssignee = tdoc.assignee ? await TicketModel.resolveUser(tdoc.assignee) : null;
        const previousName = previousAssignee?.uname || (tdoc.assignee ? `#${tdoc.assignee}` : '');
        await TicketModel.update(tdoc._id, { assignee: nextAssignee });
        const assigneeReply = target
            ? (previousName
                ? `将工单责任人从 ${previousName} 变更为 ${target.uname}。`
                : `将工单责任人设置为 ${target.uname}。`)
            : (previousName ? `取消工单责任人（原责任人：${previousName}）。` : '');
        if (assigneeReply) {
            await TicketModel.addAssigneeHistory(tdoc._id, this.user._id, assigneeReply);
        }
        if (target && target.uid !== this.user._id && target.uid !== tdoc.owner) {
            await TicketModel.notifyUser(
                target.uid,
                `你被分配为工单 [${tdoc.title}](/ticket/${tdoc._id}) 的责任人。`,
                tdoc._id,
            );
        }
        if (tdoc.owner !== this.user._id) {
            await TicketModel.notifyUser(
                tdoc.owner,
                target
                    ? `你的工单 [${tdoc.title}](/ticket/${tdoc._id}) 已分配责任人：${target.uname}。`
                    : `你的工单 [${tdoc.title}](/ticket/${tdoc._id}) 已取消责任人。`,
                tdoc._id,
            );
        }
        this.response.redirect = this.url('ticket_detail', { tid: tdoc._id });
    }
}
