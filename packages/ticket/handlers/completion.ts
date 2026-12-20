import { TicketModel } from '../model';

/** Apply the side effects of setting a ticket to “completed”. */
export async function applyTicketCompletion(tdoc: any, status?: string, actorUid?: number) {
    if (status !== 'completed' || tdoc.applied) return;
    const notifyRelated = async (uid: number | undefined, message: string) => {
        if (!uid || uid === tdoc.owner || uid === actorUid) return;
        await TicketModel.notifyUser(uid, message, tdoc._id);
    };
    if (tdoc.article) {
        const action = tdoc.type === 'article_recommend' ? '已获得全站推荐' : '已撤销全站推荐';
        await notifyRelated(tdoc.article.owner,
            `你的文章（${tdoc.article.docId}）${action}，详情见工单 [${tdoc.title}](/ticket/${tdoc._id})。`);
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
            `你的用户申诉工单 [${tdoc.title}](/ticket/${tdoc._id}) 已完成，权限状态已处理。`,
        );
    }
}
