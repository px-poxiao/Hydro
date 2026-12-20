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

    ctx.on('handler/after/ArticleDetail#get', async (handler) => {
        const { article, editable, admin } = handler.response.body;
        if (!editable || article?.state !== 'published') return;
        const pending = await TicketModel.coll.findOne({
            'article.docId': String(article.id), 'article.revision': article.revision, status: { $in: OPEN_ARTICLE_STATUSES },
        }, { projection: { _id: 1 } });
        if (pending) article.ticketId = pending._id;
        else if (!admin) {
            article.canApply = !await TicketModel.isRevoked(article.owner, 'dedicated')
                && !await TicketModel.isRevoked(article.owner, 'ticket_post');
        }
    });
    ctx.on('handler/before/ArticleEdit#post', async (handler) => {
        if (!handler.user.hasPriv(PRIV.PRIV_EDIT_SYSTEM) && await TicketModel.isRevoked(handler.user._id, 'dedicated')) {
            throw new ForbiddenError('你已被禁止使用专栏。');
        }
    });
    ctx.on('handler/after/ArticleEdit#post', async (handler) => {
        if (handler.request.params.aid) {
            await TicketModel.expireArticle(String(handler.request.params.aid), Number(handler.request.body.revision));
        }
    });
    ctx.on('handler/after/ArticleDetail#post', async (handler) => {
        if (['delete', 'recommend', 'withdraw'].includes(handler.request.body.action)) {
            await TicketModel.expireArticle(String(handler.request.params.aid), Number(handler.request.body.revision));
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
