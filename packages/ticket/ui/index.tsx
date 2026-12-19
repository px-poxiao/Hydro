import type { PluginAPI } from '@hydrooj/ui-next';

export function setup(api: PluginAPI) {
    api.registerPage('ticket_main', () => import('./pages/ticket_main'));
}
