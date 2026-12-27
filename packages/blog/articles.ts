import {
    avatar, Context, db, Filter, ForbiddenError, Handler, MessageModel, NotFoundError, ObjectId,
    PERM, PRIV, ProblemModel, SolutionModel, UserModel, ValidationError,
} from 'hydrooj';
import { initialRanking, rankAt, Ranking, recommendationRank } from './weight';

const categories = ['个人记录', '算法专栏', '题解', '自己篇章'];
const pageSize = 15;
interface Article {
    _id: number;
    owner: number;
    category: string;
    title: string;
    body: string;
    pid: string;
    problemId?: number;
    siteOnly?: boolean;
    state: 'draft' | 'pending' | 'returned' | 'published' | 'deleted';
    revision: number;
    editRevision?: number;
    lastRecommendationTicket?: string;
    updated: Date;
    published?: Date;
    note: string;
    hidden?: boolean;
    autoLevel?: number;
    recommended: boolean;
    recommendLevel?: number;
    ranking: Ranking;
    likes: { uid: number, points: number }[];
    stars: number[];
    comments: number;
}
interface Comment {
    pinned?: boolean;
    aid: number;
    owner: number;
    content: string;
    created: Date;
}

declare module 'hydrooj' {
    interface Collections {
        'article.posts': Article;
        'article.limits': { _id: number, approved?: number, submitted?: number, lock?: ObjectId, until?: Date };
        'article.comments': Comment;
        'article.sequence': { _id: string, value: number };
    }
}

function recommendationRanking(article: Article, level: number | null, now: Date) {
    // Old recommended posts have no saved base. Reconstruct category and like points.
    const fallback = article.recommended
        ? article.likes.reduce((sum, like) => sum + like.points, article.category === '题解' ? 2 : 20)
        : rankAt(article.ranking, now).base;
    return recommendationRank(article.ranking, level, now, fallback);
}

// Both the article controls and ticket approvals must preserve temporary boosts.
export async function setRecommendation(article: Article, level: number | null, ticketId?: string) {
    if (level !== null && ![1, 2, 3].includes(level)) throw new ValidationError('pinAmount');
    const now = new Date();
    const ranking = recommendationRanking(article, level, now);
    const result = await db.collection('article.posts').updateOne({
        _id: article._id, state: 'published', revision: article.revision, ranking: article.ranking,
    }, {
        $set: {
            ranking, recommended: level !== null, recommendLevel: level ?? 0, editRevision: article.editRevision ?? article.revision,
            ...(ticketId ? { lastRecommendationTicket: ticketId } : {}),
        },
        $inc: { revision: 1 },
    });
    if (!result.matchedCount) throw new ValidationError('revision');
}

function field(value: unknown, key: string, max: number, optional = false) {
    if (optional && value == null) return '';
    if (typeof value !== 'string' || (!optional && !value.trim()) || value.length > max) throw new ValidationError(key);
    return value.trim();
}

function number(value: unknown, key: string) {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new ValidationError(key);
    return Number(value);
}

function summary(a: Article) {
    return {
        id: a._id, title: a.title, category: a.category, owner: a.owner, pid: a.pid,
        state: a.state, hidden: !!a.hidden, updated: a.updated, recommended: a.recommended,
        likes: a.likes.length, comments: a.comments,
    };
}

async function authors(ids: number[]) {
    const users = await UserModel.getList('system', ids);
    return Object.fromEntries(Object.entries(users).map(([id, user]) => [id, {
        _id: Number(id), uname: user.uname, badge: user.badge, displayName: user.displayName, role: user.role, avatarUrl: avatar(user.avatar),
    }]));
}

interface ProblemRef { docId: number, pid?: string }
function linked(problem: ProblemRef): Filter<Article> {
    return {
        category: '题解', siteOnly: { $ne: true },
        $or: [
            { problemId: problem.docId },
            { problemId: { $exists: false }, pid: { $in: [String(problem.docId), problem.pid].filter(Boolean) } },
        ],
    };
}

async function counts(problem: ProblemRef) {
    const posts = db.collection('article.posts');
    const [limits, legacy, published, pending] = await Promise.all([
        db.collection('article.limits').findOne({ _id: problem.docId }),
        SolutionModel.count('system', { parentId: problem.docId }),
        posts.countDocuments({ ...linked(problem), state: 'published' }),
        posts.countDocuments({ ...linked(problem), state: 'pending' }),
    ]);
    const approved = legacy + published;
    return { approved, pending, submitted: approved + pending, maxApproved: limits?.approved ?? 25, maxSubmitted: limits?.submitted ?? 50 };
}

// Serialize admission and approval per problem, including on standalone MongoDB.
async function withProblemLock<T>(id: number, work: () => Promise<T>) {
    const limits = db.collection('article.limits');
    const lock = new ObjectId();
    try {
        await limits.updateOne({ _id: id, $or: [{ lock: { $exists: false } }, { until: { $lt: new Date() } }] },
            { $set: { lock, until: new Date(Date.now() + 60000) } }, { upsert: true });
    } catch (err) {
        if (err.code === 11000) throw new ValidationError('solutionBusy');
        throw err;
    }
    try {
        return await work();
    } finally {
        await limits.updateOne({ _id: id, lock }, { $unset: { lock: '', until: '' } });
    }
}

async function admit<T>(problem: ProblemRef | undefined, approving: boolean, work: () => Promise<T>) {
    if (!problem) return work();
    return withProblemLock(problem.docId, async () => {
        const stats = await counts(problem);
        if (stats.approved >= stats.maxApproved || (!approving && stats.submitted >= stats.maxSubmitted)) {
            throw new ValidationError('solutionLimit');
        }
        return work();
    });
}

class SolutionLimitsHandler extends Handler {
    async post() {
        this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
        const pid = number(this.request.params.pid, 'pid');
        const { approved, submitted } = this.request.body;
        const readLimit = (v: string) => (v === '0' ? 0 : number(v, 'limit'));
        const limits = { approved: readLimit(approved), submitted: readLimit(submitted) };
        if (!await ProblemModel.get('system', pid, ['docId'])) throw new ValidationError('pid');
        await withProblemLock(pid, () => db.collection('article.limits').updateOne({ _id: pid }, { $set: limits }));
        this.back();
    }
}

class ArticleBaseHandler extends Handler {
    get posts() { return this.ctx.db.collection('article.posts'); }
    get admin() { return this.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM); }
    get loggedIn() { return this.user.hasPriv(PRIV.PRIV_USER_PROFILE); }

    async read() {
        const aid = number(this.request.params.aid, 'aid');
        const article = await this.posts.findOne({ _id: aid });
        if (!article || article.state === 'deleted'
            || ((article.state !== 'published' || article.hidden) && !this.admin && this.user._id !== article.owner)) throw new NotFoundError(aid);
        return article;
    }

    async checkProblem(pid: string) {
        if (!pid) return undefined;
        const viewer = await UserModel.getById('system', this.user._id);
        if (!viewer?.hasPerm(PERM.PERM_VIEW_PROBLEM)) throw new ForbiddenError();
        const problem = await ProblemModel.get('system', pid, ['docId', 'hidden', 'pid']);
        if (!problem || problem.hidden) throw new ValidationError('pid');
        return problem;
    }

    done(id?: number) {
        this.response.body = { id };
        this.response.redirect = id ? this.url('article_detail', { aid: id }) : this.url('article_main');
    }
}

class ArticleListHandler extends ArticleBaseHandler {
    async get() {
        const { view = 'all', category = '', owner, page = '1' } = this.request.query;
        const filter: Filter<Article> = { state: 'published' };
        if (view === 'review' && category === 'other') filter.category = { $ne: '题解' };
        else if (category) {
            if (!categories.includes(category)) throw new ValidationError('category');
            filter.category = category;
        }
        if (view === 'mine') {
            this.checkPriv(PRIV.PRIV_USER_PROFILE);
            filter.owner = this.user._id;
            filter.state = { $ne: 'deleted' };
        } else if (view === 'review') {
            this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
            filter.state = 'pending';
        } else if (view === 'stars') {
            this.checkPriv(PRIV.PRIV_USER_PROFILE);
            filter.stars = this.user._id;
        } else if (view === 'recommended') filter.recommended = true;
        else if (view !== 'all') throw new ValidationError('view');
        if (filter.state === 'published') filter.hidden = { $ne: true };
        const author = owner && view === 'all' ? number(owner, 'owner') : undefined;
        if (author) filter.owner = author;
        const current = number(page, 'page');
        const cursor = this.posts.find(filter).project<Article>({ ...(view !== 'review' ? { body: 0 } : {}), stars: 0, note: 0 });
        if (view === 'mine' || view === 'review') cursor.sort({ updated: -1, _id: -1 });
        else cursor.sort({ 'ranking.score': -1, _id: -1 });
        const [rows, total] = await Promise.all([
            cursor.skip((current - 1) * pageSize).limit(pageSize).toArray(), this.posts.countDocuments(filter),
        ]);
        this.response.template = 'article_main.html';
        this.response.body = {
            categories, view, category, author, current, total, pages: Math.ceil(total / pageSize),
            articles: rows.map((a) => ({
                ...summary(a), score: this.admin ? a.ranking.score : undefined, revision: a.revision,
                liked: a.likes.some((l) => l.uid === this.user._id), body: view === 'review' ? a.body : undefined,
            })),
            authors: await authors(rows.map((a) => a.owner).concat(author ? [author] : [])),
            admin: this.admin, loggedIn: this.loggedIn,
        };
    }
}

class ArticleEditHandler extends ArticleBaseHandler {
    async editable() {
        this.checkPriv(PRIV.PRIV_USER_PROFILE);
        if (!this.request.params.aid) return null;
        const a = await this.read();
        if (a.owner !== this.user._id && !this.admin) throw new ForbiddenError();
        return a;
    }

    async get() {
        const a = await this.editable();
        const pid = a?.pid || this.request.query.pid;
        const category = a?.category || this.request.query.category;
        const problem = category === '题解' && typeof pid === 'string' && pid
            ? await ProblemModel.get('system', pid, ['docId', 'pid', 'hidden']) : null;
        const limits = problem && !problem.hidden ? await counts(problem) : null;
        this.response.template = 'article_edit.html';
        this.response.body = {
            fullPid: limits && (limits.approved >= limits.maxApproved || limits.submitted >= limits.maxSubmitted) ? pid : null,
            categories, article: a ? { ...summary(a), autoLevel: a.autoLevel, body: a.body, revision: a.revision, note: a.note } : null,
        };
    }

    async post() {
        const a = await this.editable();
        const { title, category, content, pid, intent, revision, visibility, autoLevel } = this.request.body;
        if (!categories.includes(category)) throw new ValidationError('category');
        if (!['submit', 'draft', 'site'].includes(intent)) throw new ValidationError('intent');
        const state = intent === 'draft' ? 'draft' : 'pending';
        const updated = new Date();
        const hidden = visibility === undefined ? !!a?.hidden : visibility === 'hidden';
        if (autoLevel && (hidden || !['1', '2', '3'].includes(autoLevel))) throw new ValidationError('autoLevel');
        if (intent === 'site' && (category !== '题解' || hidden)) throw new ValidationError('autoLevel');
        const problem = await this.checkProblem(field(pid, 'pid', 64, true));
        if (problem && category === '题解' && state === 'pending') {
            const viewer = await UserModel.getById('system', this.user._id);
            if (!viewer.hasPerm(PERM.PERM_CREATE_PROBLEM_SOLUTION)) throw new ForbiddenError();
        }
        const fields = {
            problemId: problem?.docId ?? null, siteOnly: intent === 'site',
            hidden, autoLevel: Number(autoLevel || (intent === 'site' ? 2 : 0)),
            title: field(title, 'title', 100), body: field(content, 'content', 65535),
            category, pid: field(pid, 'pid', 64, true), updated, recommended: false, note: '',
        };
        const existingSlot = a && ['pending', 'published'].includes(a.state) && a.category === '题解'
            && !a.siteOnly && a.problemId === problem?.docId;
        const quota = category === '题解' && intent === 'submit' && !existingSlot ? problem : undefined;
        if (!a) {
            await this.limitRate('article_create', 3600, 60);
            const seq = await this.ctx.db.collection('article.sequence').findOneAndUpdate(
                { _id: 'posts' }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' },
            );
            await admit(quota, false, () => this.posts.insertOne({
                ...fields, _id: seq.value, owner: this.user._id, state, revision: 1, likes: [], stars: [], comments: 0,
                ranking: initialRanking(category === '题解' ? 2 : 20, updated),
            }));
            this.done(seq.value);
        } else {
            const submitted = number(revision, 'revision');
            // Recommendation changes advance the public revision without changing the text.
            let current = a;
            // Each retry depends on the revision read after the preceding conflict.
            /* eslint-disable no-await-in-loop */
            for (let attempt = 0; ; attempt++) {
                if (submitted < (current.editRevision ?? current.revision) || submitted > current.revision) {
                    throw new ValidationError('revision');
                }
                const ranking = !current.published ? initialRanking(category === '题解' ? 2 : 20, updated)
                    : current.recommended ? recommendationRanking(current, null, updated) : current.ranking;
                const snapshot = current;
                const result = await admit(quota, false, () => this.posts.updateOne(
                    { _id: snapshot._id, revision: snapshot.revision, ranking: snapshot.ranking, state: { $ne: 'deleted' } },
                    { $set: { ...fields, state, ranking }, $unset: { editRevision: '' }, $inc: { revision: 1 } },
                ));
                if (result.matchedCount) break;
                if (attempt >= 2) throw new ValidationError('revision');
                current = await this.editable();
            }
            /* eslint-enable no-await-in-loop */
            this.done(a._id);
            this.response.body.previousRevision = current.revision;
        }
    }
}

class ArticleDetailHandler extends ArticleBaseHandler {
    async get() {
        const a = await this.read();
        const privateView = this.admin || this.user._id === a.owner;
        const page = number(this.request.query.page || '1', 'page');
        const replies = await this.ctx.db.collection('article.comments').find({ aid: a._id })
            .sort({ pinned: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray();
        this.response.template = 'article_detail.html';
        this.response.body = {
            article: {
                ...summary(a), body: a.body, revision: a.revision, note: privateView ? a.note : '',
                score: this.admin ? a.ranking.score : undefined,
                recommendLevel: this.admin && a.recommended
                    ? a.recommendLevel || Math.min(3, Math.max(1, Math.round(a.ranking.base / 10))) : undefined,
                base: this.admin ? Math.round(a.ranking.base * 100) / 100 : undefined,
                liked: a.likes.some((l) => l.uid === this.user._id), starred: a.stars.includes(this.user._id),
            },
            replies: replies.map((reply) => ({
                ...reply, canDelete: this.admin || (this.user._id === reply.owner && Date.now() - reply.created.getTime() < 180000),
            })),
            page, pages: Math.ceil(a.comments / pageSize),
            authors: await authors([a.owner, ...replies.map((r) => r.owner)]),
            admin: this.admin, editable: privateView, loggedIn: this.loggedIn,
        };
    }

    async post() {
        this.checkPriv(PRIV.PRIV_USER_PROFILE);
        const a = await this.read();
        const { action, content, revision, value } = this.request.body;
        const uid = this.user._id;
        const match = { _id: a._id, revision: a.revision };
        let notice = '';
        if (['submit', 'hide', 'show'].includes(action)) {
            if (uid !== a.owner && !this.admin) throw new ForbiddenError();
            if (number(revision, 'revision') !== a.revision) throw new ValidationError('revision');
            const submit = action === 'submit';
            if (submit ? !['draft', 'returned'].includes(a.state) : a.state !== 'published') throw new ValidationError('state');
            const problem = submit || action === 'show' ? await this.checkProblem(a.pid) : undefined;
            if (submit && problem && a.category === '题解') {
                const viewer = await UserModel.getById('system', this.user._id);
                if (!viewer.hasPerm(PERM.PERM_CREATE_PROBLEM_SOLUTION)) throw new ForbiddenError();
            }
            const quota = submit && a.category === '题解' && !a.siteOnly ? problem : undefined;
            const result = await admit(quota, false, () => this.posts.updateOne(match, {
                $set: submit ? { state: 'pending', note: '', updated: new Date() } : { hidden: action === 'hide' },
                $inc: { revision: 1 }, $unset: { editRevision: '' },
            }));
            if (!result.matchedCount) throw new ValidationError('revision');
        } else if (['approve', 'return', 'delete'].includes(action)) {
            if (action !== 'delete' || uid !== a.owner) this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
            if (number(revision, 'revision') !== a.revision) throw new ValidationError('revision');
            if (action !== 'delete' && a.state !== 'pending') throw new ValidationError('state');
            const problem = action === 'approve' ? await this.checkProblem(a.pid) : undefined;
            const quota = a.category === '题解' && !a.siteOnly ? problem : undefined;
            const state = action === 'delete' ? 'deleted' : action === 'approve' ? 'published' : 'returned';
            const note = action === 'return' ? field(content, 'content', 1000, true) : '';
            const updated = new Date();
            const result = await admit(quota, true, () => this.posts.updateOne(match, {
                $set: { state, note, updated, recommended: false, ...(state === 'published' ? { published: updated } : {}) },
                $inc: { revision: 1 },
            }));
            if (!result.matchedCount) throw new ValidationError('revision');
            if (action === 'delete') {
                this.done();
                return;
            }
            notice = action === 'approve' ? '已通过审核' : '已退回修改';
        } else {
            if (a.state !== 'published') throw new ForbiddenError();
            if (action === 'recommend' || action === 'withdraw') {
                this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
                if (number(revision, 'revision') !== a.revision) throw new ValidationError('revision');
                if (a.hidden && action === 'recommend') throw new ValidationError('visibility');
                await setRecommendation(a, action === 'recommend' ? Number(value) : null);
                notice = action === 'recommend' ? '已获得全站推荐' : '已撤销全站推荐';
            } else if (['deleteComment', 'pinComment', 'unpinComment'].includes(action)) {
                const { commentId } = this.request.body;
                if (!ObjectId.isValid(commentId)) throw new ValidationError('commentId');
                const comments = this.ctx.db.collection('article.comments');
                const query = { _id: new ObjectId(commentId), aid: a._id };
                if (action === 'deleteComment') {
                    const removed = await comments.deleteOne({
                        ...query, ...this.admin ? {} : { owner: uid, created: { $gt: new Date(Date.now() - 180000) } },
                    });
                    if (!removed.deletedCount) throw new ValidationError('commentId');
                    await this.posts.updateOne({ _id: a._id }, { $inc: { comments: -1 } });
                } else {
                    this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
                    await comments.updateOne(query, action === 'pinComment' ? { $set: { pinned: true } } : { $unset: { pinned: '' } });
                }
            } else if (action === 'comment') {
                const text = field(content, 'content', 4000);
                await this.limitRate('article_comment', 60, 15);
                await this.ctx.db.collection('article.comments').insertOne({ aid: a._id, owner: uid, content: text, created: new Date() });
                await this.posts.updateOne({ _id: a._id }, { $inc: { comments: 1 } });
                notice = '收到新评论';
            } else if (action === 'star' || action === 'unstar') {
                await this.posts.updateOne(match, action === 'star' ? { $addToSet: { stars: uid } } : { $pull: { stars: uid } });
            } else {
                const now = new Date();
                const ranking = rankAt(a.ranking, now);
                const before = ranking.base;
                const likes = a.likes.filter((l) => l.uid !== uid);
                if (action === 'like' || action === 'unlike') {
                    const previous = a.likes.find((l) => l.uid === uid);
                    if (!!previous === (action === 'like')) {
                        this.done(a._id);
                        return;
                    }
                    const points = this.admin ? 1 : 0.1;
                    if (!previous) likes.push({ uid, points });
                    ranking.base = Math.max(0, ranking.base + (previous ? -previous.points : points));
                } else {
                    this.checkPriv(PRIV.PRIV_EDIT_SYSTEM);
                    if (action === 'increment') ranking.base++;
                    else if (action === 'weight' && typeof value === 'string' && /^\d{1,6}(?:\.\d{1,2})?$/.test(value)) ranking.base = Number(value);
                    else if (action === 'boost' && ['100', '300', '500', '1000'].includes(value)) {
                        ranking.boosts.push({ amount: Number(value), start: now });
                    } else throw new ValidationError('action');
                }
                if (ranking.normalBase !== undefined) {
                    ranking.normalBase = action === 'weight' ? ranking.base : Math.max(0, ranking.normalBase + (ranking.base - before));
                }
                const result = await this.posts.updateOne({ ...match, ranking: a.ranking }, {
                    $set: {
                        ranking: rankAt(ranking, now),
                        ...(['like', 'unlike'].includes(action) ? { likes } : {}),
                    },
                });
                if (!result.matchedCount) throw new ValidationError('revision');
            }
        }
        this.done(a._id);
        if (['approve', 'return'].includes(action)) {
            this.response.body.review = { owner: a.owner, notice, autoLevel: action === 'approve' && !a.hidden ? a.autoLevel : 0 };
        }
        if (notice && uid !== a.owner) {
            await MessageModel.send(1, a.owner, `[专栏文章 #${a._id}](${this.response.redirect})${notice}。`)
                .catch((err) => console.warn('Article notification failed', err));
        }
    }
}

async function articleReference(ctx: Context, id: number) {
    const post = await ctx.db.collection('article.posts').findOne(
        { _id: id, state: 'published', hidden: { $ne: true } }, { projection: { title: 1, owner: 1 } },
    );
    if (!post) return null;
    const users = await authors([post.owner]);
    return { id, title: post.title, author: users[post.owner] };
}

class ArticleReferenceHandler extends Handler {
    async get() {
        const ref = await articleReference(this.ctx, number(this.request.params.aid, 'aid'));
        if (!ref) throw new NotFoundError();
        this.response.body = ref;
    }
}

export async function registerArticles(ctx: Context) {
    const posts = ctx.db.collection('article.posts');
    await Promise.all([
        posts.createIndex({ category: 1, problemId: 1, state: 1 }),
        posts.createIndex({ state: 1, 'ranking.score': -1, _id: -1 }),
        posts.createIndex({ state: 1, recommended: -1, 'ranking.score': -1, _id: -1 }),
        posts.createIndex({ owner: 1, updated: -1 }), posts.createIndex({ 'ranking.nextDecay': 1 }),
        ctx.db.collection('article.comments').createIndex({ aid: 1, pinned: -1, _id: -1 }),
    ]);
    ctx.Route('article_solution_limits', '/article/limits/:pid', SolutionLimitsHandler, PRIV.PRIV_EDIT_SYSTEM);
    ctx.on('solution/submit', async (payload) => {
        if (payload.domainId !== 'system' || payload.hidden) return;
        const problem = await ProblemModel.get('system', payload.pid, ['docId', 'pid', 'hidden']);
        if (!problem || problem.hidden) throw new ValidationError('pid');
        await admit(problem, false, async () => {
            const now = new Date();
            const seq = await ctx.db.collection('article.sequence').findOneAndUpdate(
                { _id: 'posts' }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' },
            );
            const pid = problem.pid || String(problem.docId);
            await posts.insertOne({
                _id: seq.value, owner: payload.owner, title: `${pid} 题解`, body: field(payload.content, 'content', 65535),
                category: '题解', pid, problemId: problem.docId, updated: now, state: 'pending', note: '', recommended: false,
                likes: [], stars: [], comments: 0, revision: 1, ranking: initialRanking(2, now),
            });
            payload.articleId = seq.value;
        });
    });
    ctx.on('handler/after/ProblemDetail#get', async (handler) => {
        const body = handler.response.body;
        if (handler.domain._id !== 'system' || !body.pdoc || body.pdoc.hidden || body.tdoc) return;
        body.solutionCount += await posts.countDocuments({ ...linked(body.pdoc), state: 'published', hidden: { $ne: true } });
    });
    ctx.on('handler/after/ProblemSolution#get', async (handler) => {
        const body = handler.response.body;
        if (handler.domain._id !== 'system' || !body.pdoc || body.pdoc.hidden || body.sid) return;
        const filter = linked(body.pdoc);
        const admin = handler.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM);
        const [stats, published, pending] = await Promise.all([
            counts(body.pdoc),
            posts.find({ ...filter, state: 'published', hidden: { $ne: true } })
                .sort({ 'ranking.score': -1, _id: -1 }).project<Article>({ body: 0, ranking: 0, stars: 0 }).toArray(),
            admin ? posts.find({ ...filter, state: 'pending' }).sort({ _id: 1 }).toArray() : [],
        ]);
        body.columns = {
            ...stats, admin, posts: published.map(summary),
            pendingPosts: pending.map((post) => ({ ...summary(post), body: post.body, revision: post.revision })),
            authors: await authors([...published, ...pending].map((post) => post.owner)),
        };
    });
    ctx.Route('article_reference', '/article/:aid/reference', ArticleReferenceHandler, PERM.PERM_VIEW_DISCUSSION);
    ctx.on('discussion/before-add', async (post) => {
        if (post.parentId !== '文章讨论') return;
        if (!post.articleId || !await posts.findOne({ _id: post.articleId, state: 'published', hidden: { $ne: true } }, { projection: { _id: 1 } })) {
            throw new ValidationError('articleId');
        }
    });
    ctx.on('handler/after/DiscussionDetail#get', async (h) => {
        const id = h.response.body.ddoc?.articleId;
        if (id) h.response.body.articleRef = await articleReference(ctx, id);
    });
    ctx.Route('article_main', '/article', ArticleListHandler);
    ctx.Route('article_create', '/article/create', ArticleEditHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('article_edit', '/article/:aid/edit', ArticleEditHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('article_detail', '/article/:aid', ArticleDetailHandler);

    const decay = async () => {
        const now = new Date();
        const due = posts.find({ 'ranking.nextDecay': { $lte: now }, state: 'published' }).project<Article>({ ranking: 1 });
        for await (const a of due) {
            await posts.updateOne({ _id: a._id, ranking: a.ranking }, { $set: { ranking: rankAt(a.ranking, now) } });
        }
    };
    ctx.interval(decay, 60000);
    await decay();
    ctx.on('handler/after/Home', async (h) => {
        const rows = await posts.find({ state: 'published', recommended: true, hidden: { $ne: true } })
            .sort({ 'ranking.score': -1, _id: -1 })
            .project<Article>({ body: 0, stars: 0, note: 0 }).limit(5).toArray();
        h.response.body.articles = rows.map(summary);
    });
}
