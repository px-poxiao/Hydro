import { TicketModel } from '../model';

/** Apply the side effects of setting a ticket to “completed”. */
export async function applyTicketCompletion(tdoc: any, status?: string) {
    if (status !== 'completed' || tdoc.applied) return;
    if (tdoc.type === 'article_recommend' && tdoc.article?.docId) {
        const pin = Math.max(1, Number(tdoc.article.pinAmount) || 1) * 10;
        await TicketModel.recommendArticle(tdoc.article.docId, pin, tdoc.article.owner, tdoc._id);
        await TicketModel.markApplied(tdoc._id);
    } else if (tdoc.type === 'article_unrecommend' && tdoc.article?.docId) {
        await TicketModel.unrecommendArticle(tdoc.article.docId);
        await TicketModel.markApplied(tdoc._id);
    }
}
