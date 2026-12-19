import type { PluginAPI } from '@hydrooj/ui-next';

export function setup(api: PluginAPI) {
    api.registerPage('ticket_main', () => import('./pages/ticket_main'));
    api.registerPage('ticket_create', () => import('./pages/ticket_create'));
    api.registerPage('ticket_notifications', () => import('./pages/ticket_notifications'));
    api.registerPage('ticket_detail', () => import('./pages/ticket_detail'));
}
