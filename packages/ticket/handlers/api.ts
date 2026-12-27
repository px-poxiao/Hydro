import { Handler } from 'hydrooj';
import { TicketModel } from '../model';

export class TicketApiArticleHandler extends Handler {
    async get({ id }: { id: string }) {
        const article = await TicketModel.resolveArticle(String(id || ''));
        if (!article || !article.owner) {
            this.response.body = { ok: false };
            return;
        }
        this.response.body = {
            ok: true,
            article: {
                docId: article.docId,
                owner: article.owner,
                uname: article.ownerUname,
                role: article.ownerRole,
                badge: article.ownerBadge,
                title: article.title,
            },
        };
    }
}

export class TicketApiUserHandler extends Handler {
    async get({ name }: { name: string }) {
        const user = await TicketModel.resolveUserByIdOrName(String(name || ''));
        this.response.body = user ? { ok: true, user } : { ok: false };
    }
}
