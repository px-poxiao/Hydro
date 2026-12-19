import { Context, PRIV } from 'hydrooj';
import { TicketDetailHandler } from './handlers/detail';
import { TicketMainHandler } from './handlers/list';

export async function apply(ctx: Context) {
    ctx.Route('ticket_main', '/ticket', TicketMainHandler, PRIV.PRIV_USER_PROFILE);
    ctx.Route('ticket_detail', '/ticket/:tid', TicketDetailHandler, PRIV.PRIV_USER_PROFILE);
}
