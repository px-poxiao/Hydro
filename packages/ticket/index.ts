import { Context, ForbiddenError, PRIV } from 'hydrooj';
import { TicketApiArticleHandler, TicketApiUserHandler } from './handlers/api';
import { TicketCreateHandler } from './handlers/create';
import { TicketDetailHandler } from './handlers/detail';
import { TicketMainHandler } from './handlers/list';
import { TicketNotificationsHandler } from './handlers/notifications';
import { TicketModel } from './model';
import { OPEN_ARTICLE_STATUSES } from './shared';

export async function apply(ctx: Context) {
    ctx.Route('ticket_main', '/ticket', TicketMainHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_create', '/ticket/create', TicketCreateHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_notifications', '/ticket/notifications', TicketNotificationsHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_api_article', '/ticket/api/article/:id', TicketApiArticleHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_api_user', '/ticket/api/user/:name', TicketApiUserHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_detail', '/ticket/:tid', TicketDetailHandler, PRIV.PRIV_USER_PROFILE);

    ctx.interval(() => TicketModel.recoverApprovals(), 60000);
    ctx.on('handler/after/ArticleDetail#get', async (handler) => {
        const { article, editable, admin } = handler.response.body;
        if (!editable || article?.hidden || article?.state !== 'published') return;
        const pending = await TicketModel.coll.findOne({
            'article.docId': String(article.id), 'article.revision': article.revision, status: { $in: OPEN_ARTICLE_STATUSES },
        }, { projection: { _id: 1 } });
        if (pending) article.ticketId = pending._id;
        else if (!admin) {
            article.canApply = !await TicketModel.isRevoked(article.owner, 'dedicated')
                && !await TicketModel.isRevoked(article.owner, 'ticket_post');
        }
    });
    ctx.on('solution/submit', async (payload) => {
        if (await TicketModel.isRevoked(payload.owner, 'dedicated')) throw new ForbiddenError('专栏权限已被禁用。');
    }, true);
    ctx.on('handler/before/ArticleEdit#post', async (handler) => {
        if (!handler.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM) && await TicketModel.isRevoked(handler.user._id, 'dedicated')) {
            throw new ForbiddenError('你已被禁止使用专栏。');
        }
    });
    ctx.on('handler/before/ArticleDetail#post', async (handler) => {
        if (handler.request.body.action === 'submit' && await TicketModel.isRevoked(handler.user._id, 'dedicated')) {
            throw new ForbiddenError('你已被禁止使用专栏。');
        }
    });
    ctx.on('handler/after/ArticleEdit#post', async (handler) => {
        if (handler.request.params.aid) {
            await TicketModel.expireArticle(String(handler.request.params.aid), handler.response.body.previousRevision, '文章已重新编辑');
        }
    });
    ctx.on('handler/after/ArticleDetail#post', async (handler) => {
        const { review, id } = handler.response.body;
        if (review) {
            const link = `[专栏文章 #${id}](/article/${id})`;
            await TicketModel.notifyUser(review.owner, `${link}${review.notice}。`);
            if (review.autoLevel && !await TicketModel.isRevoked(review.owner, 'ticket_post')
                && !await TicketModel.isRevoked(review.owner, 'dedicated')) {
                const article = await TicketModel.resolveArticle(String(id));
                if (article && article.revision === Number(handler.request.body.revision) + 1) {
                    const tid = await TicketModel.add({
                        type: 'article_recommend', title: `申请全站推荐 · 专栏 #${id}`, content: '作者投稿时申请全站推荐。',
                        status: 'pending', owner: review.owner, article: { ...article, pinAmount: review.autoLevel },
                    });
                    await TicketModel.notifyUser(review.owner, `${link}已提交[推荐申请](/ticket/${tid})。`, tid);
                }
            }
        }
        if (['delete', 'recommend', 'withdraw', 'hide'].includes(handler.request.body.action)) {
            const reason = handler.request.body.action === 'delete' ? '文章已删除'
                : handler.request.body.action === 'hide' ? '文章已隐藏' : '管理员已直接调整推荐状态';
            await TicketModel.expireArticle(String(handler.request.params.aid), Number(handler.request.body.revision), reason);
        }
    });

    ctx.on('contest/edit', async (tdoc: any) => {
        try {
            await TicketModel.remindForContest(tdoc);
        } catch (e) {
            console.error('ticket: failed to handle contest edit', e);
        }
    });

    const denyDiscussionPost = async (handler: any) => {
        if (!handler?.user?._id) return;
        if (await TicketModel.isRevoked(handler.user._id, 'discuss_post')) {
            throw new ForbiddenError('你已被禁止在讨论区发言。');
        }
    };
    ctx.on('handler/before', async (that: any) => {
        if (!that?.user?._id || that.request?.method !== 'get') return;
        if (String(that.request?.path || '').startsWith('/ticket/api/')) return;
        try {
            if (that.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM)) {
                const posts = ctx.db.collection('article.posts');
                const [tickets, solutions, articles] = await Promise.all([
                    TicketModel.count({ status: { $in: ['pending', 'applying', 'waiting'] } }),
                    posts.countDocuments({ state: 'pending', category: '题解' }),
                    posts.countDocuments({ state: 'pending', category: { $ne: '题解' } }),
                ]);
                that.UiContext.reviewQueue = { tickets, solutions, articles };
            }
            that.UiContext.ticketUnread = await TicketModel.unreadNotificationCount(that.user._id);
        } catch (e) {
            console.error('ticket: failed to count notifications', e);
        }
    });
    ctx.on('handler/before/DiscussionCreate#post', denyDiscussionPost);
    ctx.on('handler/before-operation/DiscussionDetail', async (handler: any) => {
        const operation = handler?.request?.body?.operation;
        if (['reply', 'tail_reply', 'edit_reply', 'edit_tail_reply'].includes(operation)) {
            await denyDiscussionPost(handler);
        }
    });
}
