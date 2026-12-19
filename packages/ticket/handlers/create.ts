import {
    ForbiddenError, Handler, param, PRIV, Types, ValidationError,
} from 'hydrooj';
import { TicketModel, TicketPermissionChange } from '../model';
import {
    CONTEST_DIFFICULTY_CHOICES, CONTEST_DIVS, CONTEST_KIND_META, CONTEST_STEPS, TICKET_TYPE_META,
    TicketType, USER_PERMISSION_ITEMS,
} from '../shared';

export class TicketCreateHandler extends Handler {
    async get() {
        this.response.template = 'ticket_create.html';
        this.response.body = {};
    }

    @param('type', Types.String)
    @param('title', Types.String)
    @param('content', Types.Content)
    @param('contestKind', Types.String, true)
    @param('div', Types.String, true)
    @param('difficultyMin', Types.Int, true)
    @param('difficultyMax', Types.Int, true)
    @param('progress', Types.String, true)
    @param('contactWx', Types.String, true)
    @param('contactQq', Types.String, true)
    @param('hasDomain', Types.Boolean, true)
    @param('domainPosition', Types.String, true)
    @param('contestDate', Types.Date, true)
    @param('articleId', Types.String, true)
    @param('pinAmount', Types.Int, true)
    @param('targetUser', Types.String, true)
    @param('permissions', Types.String, true)
    @param('closeAllTickets', Types.Boolean, true)
    async postCreate(
        domainId: string, type: string, title: string, content: string,
        contestKind?: string, div?: string, difficultyMin?: number, difficultyMax?: number,
        progress?: string, contactWx?: string, contactQq?: string,
        hasDomain?: boolean, domainPosition?: string, contestDate?: string,
        articleId?: string, pinAmount?: number,
        targetUser?: string, permissions?: string, closeAllTickets?: boolean,
    ) {
        const meta = TICKET_TYPE_META[type as TicketType];
        if (!meta) throw new ValidationError('type');
        if (!['general', 'contest', 'article', 'user'].includes(meta.category)) throw new ValidationError('type');
        const isAdmin = this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const permissionKey = TicketModel.permissionKey(type as TicketType);
        if (!isAdmin && await TicketModel.isRevoked(this.user._id, permissionKey)) {
            throw new ForbiddenError(`您已被禁止发布${meta.label}。`);
        }
        const ticketTitle = String(title || '').trim();
        if (!ticketTitle || ticketTitle.length > 120) throw new ValidationError('title');

        let contest: any;
        let status = 'pending';
        if (meta.category === 'contest') {
            if (!contestKind || !CONTEST_KIND_META[contestKind as keyof typeof CONTEST_KIND_META]) {
                throw new ValidationError('contestKind');
            }
            const info: any = {
                kind: contestKind,
                progress: String(progress || '').trim(),
                contactWx: String(contactWx || '').trim(),
                contactQq: String(contactQq || '').trim(),
                hasDomain: !!hasDomain,
                domainPosition: String(domainPosition || '').trim(),
                contestDate: contestDate || '',
                steps: Object.fromEntries(CONTEST_STEPS.map((item) => [item.key, false])),
            };
            if (!info.progress) throw new ValidationError('progress');
            if (contestKind === 'official') {
                if (!CONTEST_DIVS.includes(div as any)) throw new ValidationError('div');
                info.div = div;
            } else {
                if (!CONTEST_DIFFICULTY_CHOICES.includes(difficultyMin as number)
                    || !CONTEST_DIFFICULTY_CHOICES.includes(difficultyMax as number)) {
                    throw new ValidationError('difficulty');
                }
                if (difficultyMin! > difficultyMax!) throw new ValidationError('difficulty');
                info.difficultyMin = difficultyMin;
                info.difficultyMax = difficultyMax;
            }
            if (info.hasDomain && !info.domainPosition) throw new ValidationError('domainPosition');
            contest = info;
            status = 'applying';
        }

        let article: any;
        if (meta.category === 'article') {
            const id = String(articleId || '').trim();
            if (!id) throw new ValidationError('articleId');
            const resolved = await TicketModel.resolveArticle(id);
            if (!resolved || !resolved.owner) throw new ValidationError('articleId');
            if (type === 'article_recommend' && ![1, 2, 3].includes(pinAmount as number)) {
                throw new ValidationError('pinAmount');
            }
            article = {
                docId: resolved.docId,
                owner: resolved.owner,
                ownerUname: resolved.ownerUname,
                title: resolved.title,
                ...(type === 'article_recommend' ? { pinAmount } : {}),
            };
        }

        let userInfo: any;
        if (meta.category === 'user') {
            const target = await TicketModel.resolveUserByIdOrName(String(targetUser || ''));
            if (!target) throw new ValidationError('targetUser');
            const changes: TicketPermissionChange[] = [];
            if (permissions) {
                let parsed: any;
                try {
                    parsed = JSON.parse(permissions);
                } catch (e) {
                    throw new ValidationError('permissions');
                }
                if (!Array.isArray(parsed)) throw new ValidationError('permissions');
                const seen = new Set<string>();
                for (const item of parsed) {
                    const key = String(item?.key || '');
                    const mode = item?.mode;
                    if (!USER_PERMISSION_ITEMS.some((entry) => entry.key === key)) throw new ValidationError('permissions');
                    if (mode !== 'add' && mode !== 'revoke') throw new ValidationError('permissions');
                    if (seen.has(key)) continue;
                    seen.add(key);
                    if (mode === 'revoke') {
                        const days = Number(item.days || 0);
                        if (!Number.isFinite(days) || days < 0 || days > 3650) throw new ValidationError('permissions');
                        changes.push({ key, mode, days });
                    } else {
                        changes.push({ key, mode });
                    }
                }
            }
            userInfo = {
                targetUid: target.uid,
                targetUname: target.uname,
                permissions: changes,
                closeAllTickets: !!closeAllTickets,
            };
            if (!isAdmin) {
                const check = await TicketModel.checkUserAppeal(this.user._id);
                if (check.blocked) throw new ForbiddenError(check.reason);
            }
        }

        const tid = await TicketModel.add({
            type: type as TicketType,
            title: ticketTitle,
            content,
            owner: this.user._id,
            status,
            ...(contest ? { contest } : {}),
            ...(article ? { article } : {}),
            ...(userInfo ? { user: userInfo } : {}),
        });
        if (userInfo && !isAdmin) await TicketModel.clearNextAppealAt(this.user._id);
        await TicketModel.notifyManagers(
            `新的工单 [${tid}](/ticket/${tid})（${meta.label}）已提交。`,
            this.user._id,
            tid,
        );
        this.response.redirect = this.url('ticket_detail', { tid });
    }
}
