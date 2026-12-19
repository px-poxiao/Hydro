import { Context, PRIV } from 'hydrooj';
import { TicketMainHandler } from './handlers/list';

export async function apply(ctx: Context) {
    ctx.Route('ticket_main', '/ticket', TicketMainHandler, PRIV.PRIV_USER_PROFILE);
}
