import { Context, PRIV } from 'hydrooj';
import { TicketApiArticleHandler, TicketApiUserHandler } from './handlers/api';
import { TicketCreateHandler } from './handlers/create';
import { TicketDetailHandler } from './handlers/detail';
import { TicketMainHandler } from './handlers/list';
import { TicketModel } from './model';

export async function apply(ctx: Context) {
    ctx.Route('ticket_main', '/ticket', TicketMainHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_create', '/ticket/create', TicketCreateHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_api_article', '/ticket/api/article/:id', TicketApiArticleHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_api_user', '/ticket/api/user/:name', TicketApiUserHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_detail', '/ticket/:tid', TicketDetailHandler, PRIV.PRIV_USER_PROFILE);

    ctx.on('contest/edit', async (tdoc: any) => {
        try {
            await TicketModel.remindForContest(tdoc);
        } catch (e) {
            console.error('ticket: failed to handle contest edit', e);
        }
    });
}
