import {
    db, DocumentModel, ObjectId, PRIV, UserModel,
} from 'hydrooj';
import {
    categoryOf,
    CONTEST_STATUSES, GENERAL_STATUSES, normalizeUserPermissionKey, TICKET_PERMISSION_KEY, TICKET_TYPE_META,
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

function statusPriority(doc: TicketDoc) {
    const priorityMap = categoryOf(doc.type) === 'contest'
        ? CONTEST_STATUS_PRIORITY
        : GENERAL_STATUS_PRIORITY;
    const statuses = doc.statuses?.length ? doc.statuses : [doc.status];
    return Math.min(...statuses.map((status) => priorityMap[status] ?? 99));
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

export interface TicketRecommendDoc {
    _id: string;
    pin: number;
    owner?: number;
    ticketId?: ObjectId;
    updatedAt: Date;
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
        'ticket.recommend': TicketRecommendDoc;
        'ticket.notification': TicketNotification;
    }
}

export const coll = db.collection('ticket');
export const userColl = db.collection('ticket.user');
export const recommendColl = db.collection('ticket.recommend');
export const notificationColl = db.collection('ticket.notification');

function dayAfter(days: number) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export class TicketModel {
    static coll = coll;
    static userColl = userColl;
    static recommendColl = recommendColl;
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
        await coll.insertOne(doc);
        return doc._id;
    }

    static get(id: ObjectId) {
        return coll.findOne({ _id: id });
    }

    static async list(filter: any, page: number, limit: number, order: 'asc' | 'desc' = 'desc', keyword = '') {
        const direction = order === 'asc' ? 1 : -1;
        let docs = await coll.find(filter).sort({ pinned: -1, updatedAt: direction, _id: direction }).toArray();
        const needle = String(keyword || '').trim().toLowerCase();
        if (needle) {
            docs = docs.filter((doc) => doc.title.toLowerCase().includes(needle));
        }
        docs.sort((a, b) => {
            if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
            const aReminded = !!(a.reminded || a.contestChanged);
            const bReminded = !!(b.reminded || b.contestChanged);
            if (aReminded !== bReminded) return Number(bReminded) - Number(aReminded);
            const rankDiff = statusPriority(a) - statusPriority(b);
            if (rankDiff) return rankDiff;
            const timeA = new Date(a.updatedAt || a.createdAt).getTime();
            const timeB = new Date(b.updatedAt || b.createdAt).getTime();
            if (timeA !== timeB) return direction === 1 ? timeA - timeB : timeB - timeA;
            return direction === 1
                ? String(a._id).localeCompare(String(b._id))
                : String(b._id).localeCompare(String(a._id));
        });
        const count = docs.length;
        const staleBefore = Date.now() - 3 * 24 * 60 * 60 * 1000;
        const isStaleUnhandled = (doc: TicketDoc) => {
            if (doc.pinned) return false;
            const unhandledStatuses = categoryOf(doc.type) === 'contest' ? ['applying', 'waiting'] : ['pending'];
            if (!unhandledStatuses.includes(doc.status)) return false;
            const lastUpdated = new Date(doc.updatedAt || doc.createdAt).getTime();
            return Number.isFinite(lastUpdated) && lastUpdated < staleBefore;
        };
        const normalCount = docs.filter((doc) => !isStaleUnhandled(doc)).length;
        if (normalCount >= 9) {
            const top = docs.filter((doc) => !isStaleUnhandled(doc)).slice(0, 9);
            const topIds = new Set(top.map((doc) => String(doc._id)));
            docs = [...top, ...docs.filter((doc) => !topIds.has(String(doc._id)))];
        }
        return {
            docs: docs.slice((page - 1) * limit, page * limit),
            count,
        };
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
        id: ObjectId, uid: number, content: string, status?: string, silent?: boolean, statuses?: string[],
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
        if (status) $set.status = status;
        if (statuses?.length) $set.statuses = statuses;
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
                { owner: uid, status: { $ne: 'closed' } },
                { $set: { status: 'closed', statuses: ['closed'], updatedAt: now } },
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
                type: 'article_recommend',
                status: { $nin: ['completed', 'closed', 'resolved'] },
                $or: [
                    { owner: uid },
                    { 'article.owner': uid },
                ],
            },
            { $set: { status: 'closed', statuses: ['closed'], updatedAt: now } },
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
        return udoc ? { uid: udoc._id, uname: udoc.uname } : null;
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
        if (!docId || !ObjectId.isValid(docId)) return null;
        const doc = await DocumentModel.coll.findOne({ _id: new ObjectId(docId) });
        if (!doc) return null;
        const udoc = doc.owner ? await UserModel.getById('system', doc.owner) : null;
        return {
            docId: doc._id.toHexString(),
            owner: doc.owner as number | undefined,
            ownerUname: udoc?.uname || '',
            ownerRole: udoc?.role || '',
            title: (doc as any).title || ((doc as any).docType === DocumentModel.TYPE_PROBLEM_SOLUTION ? '题解' : ''),
        };
    }

    static async recommendArticle(docId: string, pin: number, owner: number | undefined, ticketId: ObjectId) {
        await recommendColl.updateOne({ _id: docId }, {
            $set: {
                _id: docId,
                pin,
                owner,
                ticketId,
                updatedAt: new Date(),
            },
        }, { upsert: true });
    }

    static async unrecommendArticle(docId: string) {
        await recommendColl.deleteOne({ _id: docId });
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
        return categoryOf(type) === 'contest' ? [...CONTEST_STATUSES] : [...GENERAL_STATUSES];
    }

    static permissionKey(type: TicketType) {
        return TICKET_PERMISSION_KEY[type];
    }
}

export async function apply() {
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
