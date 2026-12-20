import { TicketModel } from '../model';

/** Apply the side effects of setting a ticket to “completed”. */
export async function applyTicketCompletion(tdoc: any, status?: string, actorUid?: number) {
    if (status !== 'completed' || tdoc.applied) return;
    const notifyRelated = async (uid: number | undefined, message: string) => {
        if (!uid || uid === tdoc.owner || uid === actorUid) return;
        await TicketModel.notifyUser(uid, message, tdoc._id);
    };
    if (tdoc.type === 'article_recommend' && tdoc.article?.docId) {
        const pin = Math.max(1, Number(tdoc.article.pinAmount) || 1) * 10;
        await TicketModel.recommendArticle(tdoc.article.docId, pin, tdoc.article.owner, tdoc._id);
        await TicketModel.markApplied(tdoc._id);
        await notifyRelated(
            tdoc.article.owner,
            `你的文章（${tdoc.article.docId}）已被设为全站推荐，详情见工单 [${tdoc.title}](/ticket/${tdoc._id})。`,
        );
    } else if (tdoc.type === 'article_unrecommend' && tdoc.article?.docId) {
        await TicketModel.unrecommendArticle(tdoc.article.docId);
        await TicketModel.markApplied(tdoc._id);
        await notifyRelated(
            tdoc.article.owner,
            `你的文章（${tdoc.article.docId}）已撤销全站推荐，详情见工单 [${tdoc.title}](/ticket/${tdoc._id})。`,
        );
    } else if (tdoc.type === 'user_appeal' && tdoc.user?.targetUid) {
        await TicketModel.applyPermissionChanges(
            tdoc.user.targetUid,
            tdoc.user.permissions || [],
            tdoc._id,
            !!tdoc.user.closeAllTickets,
        );
        await TicketModel.markApplied(tdoc._id);
        await notifyRelated(
            tdoc.user.targetUid,
            `用户申诉工单 [${tdoc.title}](/ticket/${tdoc._id}) 已完成，管理员已处理你的权限状态。`,
        );
    }
}
