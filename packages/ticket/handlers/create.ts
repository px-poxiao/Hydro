import {
    ForbiddenError, Handler, param, PRIV, Types, ValidationError,
} from 'hydrooj';
import { ArticleTicketInfo, TicketModel, TicketPermissionChange } from '../model';
import {
    CONTEST_DIFFICULTY_CHOICES, CONTEST_DIV_OPTIONS, CONTEST_KIND_META, CONTEST_STEPS, ContestKind,
    OFFICIAL_CONTEST_KINDS, TICKET_TYPE_META, TicketType, userPermissionGroup,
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
    @param('contactWx', Types.String, true)
    @param('contactQq', Types.String, true)
    @param('relatedContestId', Types.String, true)
    @param('hasDomain', Types.Boolean, true)
    @param('domainPosition', Types.String, true)
    @param('articleId', Types.String, true)
    @param('pinAmount', Types.Int, true)
    @param('targetUser', Types.String, true)
    @param('permissions', Types.String, true)
    @param('closeAllTickets', Types.Boolean, true)
    @param('revision', Types.Int, true)
    async postCreate(
        domainId: string, type: string, title: string, content: string,
        contestKind?: string, div?: string, difficultyMin?: number, difficultyMax?: number,
        contactWx?: string, contactQq?: string,
        relatedContestId?: string,
        hasDomain?: boolean, domainPosition?: string,
        articleId?: string, pinAmount?: number,
        targetUser?: string, permissions?: string, closeAllTickets?: boolean, revision?: number,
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
                contactWx: String(contactWx || '').trim(),
                contactQq: String(contactQq || '').trim(),
                relatedContestId: String(relatedContestId || '').trim(),
                hasDomain: !!hasDomain,
                domainPosition: String(domainPosition || '').trim(),
                steps: Object.fromEntries(CONTEST_STEPS.map((item) => [item.key, false])),
            };
            if (OFFICIAL_CONTEST_KINDS.includes(contestKind as ContestKind)) {
                if (!CONTEST_DIV_OPTIONS.includes(div as any)) throw new ValidationError('div');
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
            contest = info;
            status = 'applying';
        }

        let article: ArticleTicketInfo;
        if (meta.category === 'article') {
            const id = String(articleId || '').trim();
            if (!id) throw new ValidationError('articleId');
            const resolved = await TicketModel.resolveArticle(id);
            if (!resolved || !resolved.owner) throw new ValidationError('articleId');
            if (!isAdmin && resolved.owner !== this.user._id) throw new ValidationError('articleOwner');
            if (type === 'article_recommend' && ![1, 2, 3].includes(pinAmount as number)) {
                throw new ValidationError('pinAmount');
            }
            if (!content.trim()) throw new ValidationError('content');
            if (revision !== undefined && revision !== resolved.revision) throw new ValidationError('revision');
            if (resolved.recommended !== (type === 'article_unrecommend')) throw new ValidationError('articleState');
            if (await TicketModel.isRevoked(resolved.owner, 'dedicated')
                || (!isAdmin && await TicketModel.isRevoked(this.user._id, 'dedicated'))) {
                throw new ForbiddenError('专栏权限已被禁用。');
            }
            await this.limitRate('article_recommend', 3600, 10);
            article = {
                revision: resolved.revision,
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
                    const permission = userPermissionGroup(String(item?.key || ''));
                    const mode = item?.mode;
                    if (!permission) throw new ValidationError('permissions');
                    const key = permission.key;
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
        if (article && (await TicketModel.resolveArticle(article.docId))?.revision !== article.revision) {
            await TicketModel.expireArticle(article.docId, article.revision);
            throw new ValidationError('articleState');
        }
        if (userInfo && !isAdmin) await TicketModel.clearNextAppealAt(this.user._id);
        await TicketModel.notifyManagers(
            `新建工单 [${ticketTitle}](/ticket/${tid})（${meta.label}）已提交。`,
            this.user._id,
            tid,
        );
        this.response.redirect = this.url('ticket_detail', { tid });
    }
}
