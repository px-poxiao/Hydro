import { setRecommendation } from '@hydrooj/blog/articles';
import {
    db, ObjectId, PRIV, UserModel, ValidationError,
} from 'hydrooj';
import {
    categoryOf,
    normalizeUserPermissionKey, OPEN_ARTICLE_STATUSES, statusesFor, TICKET_PERMISSION_KEY, TICKET_TYPE_META,
    TicketCategory, TicketType, userPermissionKeys, userPermissionLabel,
} from './shared';

export interface TicketReply {
    _id: ObjectId;
    uid: number;
    content: string;
    status?: string;
    statuses?: string[];
    silent?: boolean;
    createdAt: Date;
}

export interface TicketStatusHistory {
    _id: ObjectId;
    uid: number;
    from?: string[];
    to: string[];
    text?: string;
    admin?: boolean;
    createdAt: Date;
}

export interface ContestTicketInfo {
    kind: 'official' | 'team' | 'personal';
    div?: string;
    difficultyMin?: number;
    difficultyMax?: number;
    contactWx?: string;
    contactQq?: string;
    relatedContestId?: string;
    progress?: string;
    hasDomain?: boolean;
    domainPosition?: string;
    contestDate?: string;
    steps: Record<string, boolean>;
}

export interface ArticleTicketInfo {
    docId: string;
    revision?: number;
    owner?: number;
    ownerUname?: string;
    title?: string;
    pinAmount?: number;
}

export interface TicketPermissionChange {
    key: string;
    mode: 'add' | 'revoke';
    days?: number;
}

export interface UserAppealTicketInfo {
    targetUid: number;
    targetUname?: string;
    permissions: TicketPermissionChange[];
    closeAllTickets?: boolean;
}

export interface TicketDoc {
    _id: ObjectId;
    type: TicketType;
    title: string;
    content: string;
    owner: number;
    status: string;
    statuses?: string[];
    pinned: boolean;
    reminded: boolean;
    contestChanged?: boolean;
    assignee?: number | null;
    replies: TicketReply[];
    statusHistory?: TicketStatusHistory[];
    createdAt: Date;
    updatedAt: Date;
    applied?: boolean;
    applying?: boolean;
    applyingSince?: Date;
    contest?: ContestTicketInfo;
    article?: ArticleTicketInfo;
    user?: UserAppealTicketInfo;
}

const GENERAL_STATUS_PRIORITY: Record<string, number> = {
    pending: 0,
    processing: 1,
    replied: 2,
    reviewed: 3,
    resolved: 4,
    completed: 5,
    closed: 6,
};

const CONTEST_STATUS_PRIORITY: Record<string, number> = {
    applying: 0,
    waiting: 1,
    initial_reviewed: 2,
    waiting_update: 2,
    reviewed: 3,
    upcoming: 4,
    finished: 5,
    closed: 6,
};

function priorityExpression(priorities: Record<string, number>) {
    return {
        $switch: {
            branches: Object.entries(priorities).map(([status, then]) => ({ case: { $eq: ['$$status', status] }, then })),
            default: 99,
        },
    };
}

interface RevokedPermission {
    key: string;
    until?: Date | null;
    ticketId?: ObjectId;
}

export interface TicketUserState {
    _id: number;
    revoked: RevokedPermission[];
    grants: string[];
    nextAppealAt?: Date;
    updatedAt?: Date;
}

export interface TicketNotification {
    _id: ObjectId;
    uid: number;
    content: string;
    ticketId?: ObjectId;
    read: boolean;
    createdAt: Date;
}

export type NewTicketInput = Omit<TicketDoc, '_id' | 'createdAt' | 'updatedAt' | 'replies' | 'pinned' | 'reminded'> & {
    pinned?: boolean;
    reminded?: boolean;
};

declare module 'hydrooj' {
    interface Model {
        ticket: typeof TicketModel;
    }
    interface Collections {
        ticket: TicketDoc;
        'ticket.user': TicketUserState;
        'ticket.notification': TicketNotification;
    }
}

export const coll = db.collection('ticket');
export const userColl = db.collection('ticket.user');
export const notificationColl = db.collection('ticket.notification');

function dayAfter(days: number) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function closeTicket(reason: string, now = new Date(), uid = 1) {
    return {
        $set: { status: 'closed', statuses: ['closed'], updatedAt: now },
        $push: { statusHistory: { _id: new ObjectId(), uid, text: reason, to: ['closed'], createdAt: now } },
    };
}

export class TicketModel {
    static coll = coll;
    static userColl = userColl;
    static notificationColl = notificationColl;

    static async add(input: NewTicketInput): Promise<ObjectId> {
        const now = new Date();
        const doc: TicketDoc = {
            _id: new ObjectId(),
            pinned: false,
            reminded: false,
            contestChanged: false,
            replies: [],
            statusHistory: [],
            createdAt: now,
            updatedAt: now,
            statuses: [input.status],
            ...input,
        };
        if (!doc.statuses?.length) doc.statuses = [doc.status];
        try {
            await coll.insertOne(doc);
        } catch (err) {
            if (doc.article && err.code === 11000) throw new ValidationError('duplicateArticle');
            throw err;
        }
        return doc._id;
    }

    static get(id: ObjectId) {
        return coll.findOne({ _id: id });
    }

    static async list(filter: any, page: number, limit: number, order: 'asc' | 'desc' = 'desc', keyword = '') {
        const direction = order === 'asc' ? 1 : -1;
        const needle = keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = needle ? { $and: [filter, { title: { $regex: needle, $options: 'i' } }] } : filter;
        const stale = {
            pinned: { $ne: true }, status: { $in: ['pending', 'applying', 'waiting'] },
            updatedAt: { $lt: new Date(Date.now() - 3 * 86400000) },
        };
        // Sort only the keys. Load replies and bodies for the selected page alone.
        const ids = (condition: object, skip: number, take: number) => coll.aggregate<{ _id: ObjectId }>([
            { $match: condition },
            { $project: {
                pinned: 1, updatedAt: { $ifNull: ['$updatedAt', '$createdAt'] },
                urgent: { $or: ['$reminded', '$contestChanged'] },
                priority: { $min: { $map: {
                    input: { $cond: [{ $gt: [{ $size: { $ifNull: ['$statuses', []] } }, 0] }, '$statuses', ['$status']] },
                    as: 'status',
                    in: { $cond: [
                        { $eq: ['$type', 'contest'] },
                        priorityExpression(CONTEST_STATUS_PRIORITY), priorityExpression(GENERAL_STATUS_PRIORITY),
                    ] },
                } } },
            } },
            { $sort: { pinned: -1, urgent: -1, priority: 1, updatedAt: direction, _id: direction } },
            { $skip: skip }, { $limit: take }, { $project: { _id: 1 } },
        ], { allowDiskUse: true }).toArray();
        const [count, fresh] = await Promise.all([
            coll.countDocuments(match), ids({ $and: [match, { $nor: [stale] }] }, 0, 9),
        ]);
        // Reserve the first nine positions only when nine non-stale tickets exist.
        const top = fresh.length === 9 ? fresh.map((row) => row._id) : [];
        const offset = (page - 1) * limit;
        const selected = top.slice(offset, offset + limit);
        if (selected.length < limit) {
            const rest = await ids({ $and: [match, { _id: { $nin: top } }] }, Math.max(0, offset - top.length), limit - selected.length);
            selected.push(...rest.map((row) => row._id));
        }
        const rows = await coll.find({ _id: { $in: selected } }).toArray();
        const byId = new Map(rows.map((row) => [String(row._id), row]));
        return { count, docs: selected.map((id) => byId.get(String(id))).filter(Boolean) };
    }

    static count(filter: any) {
        return coll.countDocuments(filter);
    }

    static async update(id: ObjectId, $set: Record<string, any>) {
        await coll.updateOne({ _id: id }, { $set: { ...$set, updatedAt: new Date() } });
    }

    static async addStatusHistory(id: ObjectId, uid: number, to: string[], admin?: boolean) {
        await coll.updateOne({ _id: id }, {
            $push: {
                statusHistory: {
                    _id: new ObjectId(),
                    uid,
                    to,
                    admin,
                    createdAt: new Date(),
                },
            },
        } as any);
    }

    static async addAssigneeHistory(id: ObjectId, uid: number, text: string) {
        await coll.updateOne({ _id: id }, {
            $push: {
                statusHistory: {
                    _id: new ObjectId(),
                    uid,
                    to: [],
                    text,
                    admin: true,
                    createdAt: new Date(),
                },
            },
        } as any);
    }

    static async addReply(
        id: ObjectId, uid: number, content: string, status?: string, silent?: boolean, statuses?: string[], updateStatus = true,
    ) {
        const reply: TicketReply = {
            _id: new ObjectId(),
            uid,
            content,
            status,
            statuses,
            silent,
            createdAt: new Date(),
        };
        const $set: Record<string, any> = { updatedAt: reply.createdAt };
        if (updateStatus && status) $set.status = status;
        if (updateStatus && statuses?.length) $set.statuses = statuses;
        await coll.updateOne({ _id: id }, { $push: { replies: reply }, $set } as any);
        return reply;
    }

    static async markApplied(id: ObjectId) {
        await coll.updateOne({ _id: id }, { $set: { applied: true, updatedAt: new Date() } });
    }

    static async getByOwner(uid: number, type?: TicketType) {
        const filter: any = { owner: uid };
        if (type) filter.type = type;
        return coll.find(filter).sort({ _id: -1 }).toArray();
    }

    /* ------------------------------ user state ------------------------------ */

    static async getUserState(uid: number): Promise<TicketUserState> {
        const state = await userColl.findOne({ _id: uid });
        return state || { _id: uid, revoked: [], grants: [] };
    }

    static async isRevoked(uid: number, key?: string) {
        if (!key) return false;
        const state = await TicketModel.getUserState(uid);
        const keys = new Set(userPermissionKeys(key));
        const now = Date.now();
        return (state.revoked || []).some((item) => keys.has(item.key)
            && (!item.until || new Date(item.until).getTime() > now));
    }

    static async hasGrant(uid: number, key: string) {
        const state = await TicketModel.getUserState(uid);
        const keys = new Set(userPermissionKeys(key));
        return (state.grants || []).some((item) => keys.has(item));
    }

    static async applyPermissionChanges(
        uid: number, changes: TicketPermissionChange[], ticketId: ObjectId, closeAllTickets = false,
    ) {
        const now = new Date();
        const canonical = new Map<string, TicketPermissionChange>();
        for (const change of changes) {
            const key = normalizeUserPermissionKey(String(change.key || ''));
            if (!key) continue;
            canonical.set(key, { ...change, key });
        }
        const nextChanges = [...canonical.values()];
        await Promise.all(nextChanges.map(async (change) => {
            const keys = userPermissionKeys(change.key);
            await userColl.updateOne({ _id: uid }, {
                $pull: {
                    revoked: { key: { $in: keys } },
                    grants: { $in: keys },
                } as any,
            });
            if (change.mode === 'revoke') {
                await userColl.updateOne({ _id: uid }, {
                    $push: {
                        revoked: {
                            key: change.key,
                            until: change.days ? dayAfter(change.days) : null,
                            ticketId,
                        },
                    },
                    $set: { updatedAt: now },
                } as any, { upsert: true });
            } else {
                await userColl.updateOne({ _id: uid }, {
                    $addToSet: { grants: change.key },
                    $set: { updatedAt: now },
                } as any, { upsert: true });
            }
        }));
        if (closeAllTickets) {
            await coll.updateMany(
                { owner: uid, status: { $ne: 'closed' }, applying: { $ne: true } },
                closeTicket('管理员批量关闭了该用户的工单。', now),
            );
        }
        if (nextChanges.some((change) => change.mode === 'revoke' && change.key === 'dedicated')) {
            await TicketModel.rejectPendingArticleRecommendations(uid, now);
        }
    }

    /** Reject pending solutions and site-wide recommendation applications when column access is revoked. */
    static async rejectPendingArticleRecommendations(uid: number, now = new Date()) {
        return coll.updateMany(
            {
                type: { $in: ['article_recommend', 'article_unrecommend'] }, applying: { $ne: true },
                status: { $nin: ['completed', 'closed', 'resolved'] },
                $or: [
                    { owner: uid },
                    { 'article.owner': uid },
                ],
            },
            closeTicket('专栏权限已被禁用，申请自动关闭。', now),
        );
    }

    static async setNextAppealAt(uid: number, when: Date) {
        await userColl.updateOne({ _id: uid }, { $set: { nextAppealAt: when, updatedAt: new Date() } }, { upsert: true });
    }

    static async clearNextAppealAt(uid: number) {
        await userColl.updateOne({ _id: uid }, { $set: { nextAppealAt: null, updatedAt: new Date() } }, { upsert: true });
    }

    static async resolveUserByIdOrName(input: string) {
        const text = String(input || '').trim();
        if (!text) return null;
        let udoc = null;
        if (/^\d+$/.test(text)) udoc = await UserModel.getById('system', Number(text));
        else udoc = await UserModel.getByUname('system', text);
        return udoc ? { uid: udoc._id, uname: udoc.uname, role: udoc.role, badge: udoc.badge } : null;
    }

    /** Return whether this user may submit another user-appeal ticket. */
    static async checkUserAppeal(uid: number) {
        const state = await TicketModel.getUserState(uid);
        const now = Date.now();
        if (state.nextAppealAt && new Date(state.nextAppealAt).getTime() > now) {
            return { blocked: true, reason: '管理员设置了下次可提交时间，请等待后再提交。' };
        }
        const granted = (state.grants || []).includes('ticket_user_report');
        if (!granted) {
            if (!state.nextAppealAt) {
                const last = await coll.find({ owner: uid, type: 'user_appeal' }).sort({ _id: -1 }).limit(1).toArray();
                if (last[0] && now - new Date(last[0].createdAt).getTime() < 2 * 24 * 60 * 60 * 1000) {
                    return { blocked: true, reason: '没有用户申诉权限时，每两天只能提交一次该工单。' };
                }
            }
            const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
            const pending = await coll.countDocuments({
                owner: uid,
                type: 'user_appeal',
                createdAt: { $gte: weekAgo },
                status: { $nin: ['closed', 'completed', 'resolved'] },
            });
            if (pending >= 5) {
                return { blocked: true, reason: '一周内待审核的用户申诉工单已达到 5 篇，暂时不能继续提交。' };
            }
        }
        return { blocked: false };
    }

    static permissionLabel(key: string) {
        return userPermissionLabel(key);
    }

    /** When a linked contest of type rjoi/official is edited, automatically remind the managers. */
    static async remindForContest(tdoc: any) {
        if (!tdoc || !['rjoi', 'official'].includes(tdoc.ticketType)) return;
        const tickets = await coll.find({
            type: 'contest',
            owner: tdoc.owner,
            'contest.relatedContestId': String(tdoc._id || ''),
        }).toArray();
        await Promise.all(tickets.filter((ticket) => !ticket.contestChanged).map(async (ticket) => {
            await TicketModel.update(ticket._id, { contestChanged: true });
            await TicketModel.notifyManagers(
                `比赛工单 [${ticket.title}](/ticket/${ticket._id}) 关联的比赛「${tdoc.title}」有修改，已自动标记提醒管理。`,
                undefined,
                ticket._id,
            );
        }));
    }

    static async getActiveRevokes(uid: number) {
        const state = await TicketModel.getUserState(uid);
        const now = Date.now();
        return (state.revoked || []).filter((item) => !item.until || new Date(item.until).getTime() > now);
    }

    /* ---------------------------- article support ---------------------------- */

    static async resolveArticle(docId: string) {
        if (!/^[1-9]\d*$/.test(docId) || !Number.isSafeInteger(Number(docId))) return null;
        const doc = await db.collection('article.posts').findOne({ _id: Number(docId), state: 'published', hidden: { $ne: true } });
        if (!doc) return null;
        const udoc = await UserModel.getById('system', doc.owner);
        return {
            docId, owner: doc.owner, ownerUname: udoc?.uname || '', ownerRole: udoc?.role || '', ownerBadge: udoc?.badge,
            title: doc.title, revision: doc.revision, recommended: doc.recommended,
        };
    }

    static async expireArticle(docId: string, revision: number, reason = '文章状态已变化') {
        const ticket = await coll.findOneAndUpdate({
            'article.docId': docId, 'article.revision': revision, applying: { $ne: true },
            status: { $in: OPEN_ARTICLE_STATUSES },
        }, closeTicket(`${reason}，申请自动关闭。`));
        if (ticket) {
            await TicketModel.notifyUser(ticket.owner,
                `${reason}，工单 [${ticket.title}](/ticket/${ticket._id}) 已关闭。`, ticket._id);
        }
    }

    static async withdrawApplication(ticket: TicketDoc, uid: number) {
        if (!ticket.article || ticket.article.owner !== uid) throw new ValidationError('articleOwner');
        const result = await coll.updateOne({
            _id: ticket._id, status: { $in: OPEN_ARTICLE_STATUSES }, applying: { $ne: true },
        }, closeTicket('作者已撤回申请。', new Date(), uid));
        if (!result.matchedCount) throw new ValidationError('status');
        if (ticket.owner !== uid) await TicketModel.notifyUser(ticket.owner, '作者已撤回申请。', ticket._id);
    }

    // A crash may happen on either side of the article write. Its ticket marker
    // is committed together with the ranking, so recovery never applies it twice.
    static async recoverApprovals() {
        const cutoff = new Date(Date.now() - 120000);
        const stale = coll.find({
            applying: true, 'article.revision': { $exists: true },
            $or: [{ applyingSince: { $lte: cutoff } }, { applyingSince: { $exists: false } }],
        });
        for await (const ticket of stale) {
            const { _id, article } = ticket;
            const post = await db.collection('article.posts').findOne({ _id: Number(article.docId) });
            const applied = post?.lastRecommendationTicket === String(_id);
            const invalid = post?.revision !== article.revision || post?.state !== 'published'
                || await TicketModel.isRevoked(article.owner, 'dedicated') || await TicketModel.isRevoked(ticket.owner, 'dedicated');
            const status = applied ? 'completed' : invalid ? 'closed' : ticket.status;
            const text = applied ? '推荐操作已生效，系统已恢复完成状态。'
                : invalid ? '文章或权限已变化，申请自动关闭。' : '审核中断，已解除锁定，请重新审核。';
            const now = new Date();
            const result = await coll.updateOne({ _id, applying: true, applyingSince: ticket.applyingSince ?? null }, {
                $unset: { applying: '', applyingSince: '' },
                $set: { status, statuses: [status], updatedAt: now, applied },
                $push: { statusHistory: { _id: new ObjectId(), uid: 1, text, to: [status], createdAt: now } },
            });
            if (result.matchedCount) await TicketModel.notifyUser(ticket.owner, text, _id);
        }
    }

    static async transitionArticle(ticket: TicketDoc, status: string) {
        if (!OPEN_ARTICLE_STATUSES.includes(ticket.status)
            && (ticket.status !== 'resolved' || !['completed', 'closed'].includes(status))) throw new ValidationError('status');
        const { _id, article } = ticket;
        const filter = { _id, status: ticket.status, applying: { $ne: true } };
        if (status !== 'completed') {
            const result = await coll.updateOne(filter, { $set: { status, statuses: [status], updatedAt: new Date() } });
            if (!result.matchedCount) throw new ValidationError('status');
            return;
        }
        // Claim the ticket before applying the decision on standalone MongoDB.
        const applyingSince = new Date();
        const claim = await coll.updateOne(filter, { $set: { applying: true, applyingSince } });
        if (!claim.matchedCount) throw new ValidationError('status');
        try {
            const withdraw = ticket.type === 'article_unrecommend';
            if (!article.revision || (!withdraw && !article.pinAmount)) throw new ValidationError('articleId');
            if (await TicketModel.isRevoked(article.owner, 'dedicated') || await TicketModel.isRevoked(ticket.owner, 'dedicated')) {
                throw new ValidationError('dedicated');
            }
            const post = await db.collection('article.posts').findOne({
                _id: Number(article.docId), revision: article.revision, owner: article.owner,
                state: 'published', hidden: { $ne: true }, recommended: withdraw,
            });
            if (!post) throw new ValidationError('articleId');
            await setRecommendation(post, withdraw ? null : article.pinAmount, String(_id));
        } catch (err) {
            // Ambiguous database failures are reconciled by recoverApprovals.
            if (err instanceof ValidationError) {
                await coll.updateOne({ _id, applyingSince }, { $unset: { applying: '', applyingSince: '' } });
                if (err.params[0] === 'articleId' || err.params[0] === 'dedicated') {
                    await TicketModel.expireArticle(article.docId, article.revision, '文章或权限已变化');
                }
            }
            throw err;
        }
        await coll.updateOne({ _id, applyingSince }, {
            $set: { status, statuses: [status], applied: true, updatedAt: new Date() }, $unset: { applying: '', applyingSince: '' },
        });
    }

    static async resolveUser(uid: number) {
        if (!Number.isInteger(uid) || uid <= 0) return null;
        const udoc = await UserModel.getById('system', uid);
        if (!udoc) return null;
        return { uid: udoc._id, uname: udoc.uname };
    }

    /* ------------------------------ notifications ----------------------------- */

    static async getManagerUids() {
        const udocs = await UserModel.getMulti({
            priv: { $bitsAllSet: PRIV.PRIV_EDIT_SYSTEM },
        }).project({ _id: 1 }).toArray();
        return udocs.map((udoc) => udoc._id as number).filter((uid) => uid > 1);
    }

    static async notifyManagers(content: string, excludeUid?: number, ticketId?: ObjectId) {
        const uids = (await TicketModel.getManagerUids()).filter((uid) => uid !== excludeUid);
        if (!uids.length) return;
        await Promise.all(uids.map((uid) => TicketModel.notifyUser(uid, content, ticketId)));
    }

    static async notifyUser(uid: number, content: string, ticketId?: ObjectId) {
        if (!uid) return;
        await notificationColl.insertOne({
            _id: new ObjectId(),
            uid,
            content,
            ticketId,
            read: false,
            createdAt: new Date(),
        });
    }

    static listNotifications(uid: number, limit = 200) {
        return notificationColl.find({ uid }).sort({ createdAt: -1 }).limit(limit).toArray();
    }

    static unreadNotificationCount(uid: number) {
        return notificationColl.countDocuments({ uid, read: false });
    }

    static async markAllNotificationsRead(uid: number) {
        await notificationColl.updateMany({ uid, read: false }, { $set: { read: true } });
    }

    static async markTicketNotificationsRead(uid: number, ticketId: ObjectId) {
        await notificationColl.updateMany({ uid, ticketId, read: false }, { $set: { read: true } });
    }

    static ticketLink(id: ObjectId | string) {
        return `/ticket/${id}`;
    }

    static typeLabel(type: TicketType) {
        return TICKET_TYPE_META[type]?.label || type;
    }

    static category(type: TicketType): TicketCategory {
        return categoryOf(type);
    }

    static eligibleStatuses(type: TicketType): string[] {
        return statusesFor(type);
    }

    static permissionKey(type: TicketType) {
        return TICKET_PERMISSION_KEY[type];
    }
}

export async function apply() {
    await coll.createIndex({ 'article.docId': 1 }, {
        name: 'one_open_article_ticket', unique: true,
        partialFilterExpression: { 'article.revision': { $exists: true }, status: { $in: OPEN_ARTICLE_STATUSES } },
    });
    await db.ensureIndexes(
        coll,
        { key: { owner: 1, _id: -1 }, name: 'owner' },
        { key: { type: 1, _id: -1 }, name: 'type' },
        { key: { pinned: -1, updatedAt: -1, _id: -1 }, name: 'pinned_updated' },
    );
    await db.ensureIndexes(
        notificationColl,
        { key: { uid: 1, createdAt: -1 }, name: 'notification_uid_created' },
        { key: { uid: 1, read: 1 }, name: 'notification_unread' },
        { key: { uid: 1, ticketId: 1 }, name: 'notification_ticket' },
    );
}

global.Hydro.model.ticket = TicketModel;
