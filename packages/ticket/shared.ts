/* Shared ticket definitions. This file must stay free of server/browser-only imports. */

export type TicketCategory = 'general' | 'contest' | 'article' | 'user';
export type TicketType = 'general' | 'suggestion' | 'bug' | 'site' | 'contest'
    | 'article_recommend' | 'article_unrecommend' | 'user_appeal';

export interface ColorMeta { color: string, bg: string }

export interface TicketTypeMeta {
    label: string;
    category: TicketCategory;
    description: string;
}

export const TICKET_TYPE_META: Record<TicketType, TicketTypeMeta> = {
    general: { label: '一般咨询', category: 'general', description: '向管理员提问或咨询一般事项。' },
    suggestion: { label: '建议工单', category: 'general', description: '提出功能或规则建议。' },
    bug: { label: 'bug 工单', category: 'general', description: '反馈站点或评测上的 bug。' },
    site: { label: '站点建议', category: 'general', description: '提出对站点的建议。' },
    contest: { label: '比赛工单', category: 'contest', description: '投稿官方比赛、团队公开赛或个人公开赛。' },
    article_recommend: { label: '申请文章全站推荐', category: 'article', description: '申请将文章设为全站推荐。' },
    article_unrecommend: { label: '撤销文章全站推荐', category: 'article', description: '申请撤销文章的全站推荐状态。' },
    user_appeal: { label: '用户申诉/举报用户', category: 'user', description: '申请用户权限变更或举报用户。' },
};

export const TICKET_TYPES = Object.keys(TICKET_TYPE_META) as TicketType[];

export const CATEGORY_META: Record<TicketCategory, { label: string } & ColorMeta> = {
    general: { label: '一般工单', color: '#3b9bd7', bg: '#e3f2fb' },
    contest: { label: '比赛工单', color: '#3d8b40', bg: '#e6f4e7' },
    article: { label: '文章工单', color: '#008b8b', bg: '#def5f5' },
    user: { label: '举报用户', color: '#667085', bg: '#eceff3' },
};

export const OPEN_ARTICLE_STATUSES = ['pending', 'processing', 'reviewed', 'replied'];
export const GENERAL_STATUSES = ['pending', 'processing', 'reviewed', 'replied', 'resolved', 'completed', 'closed'] as const;
export const CONTEST_STATUSES = ['applying', 'waiting', 'initial_reviewed', 'reviewed', 'upcoming', 'finished', 'closed', 'waiting_update'] as const;

export type GeneralStatus = typeof GENERAL_STATUSES[number];
export type ContestStatus = typeof CONTEST_STATUSES[number];

export const GENERAL_STATUS_META: Record<GeneralStatus, { label: string } & ColorMeta> = {
    pending: { label: '待处理', color: '#007c91', bg: '#e0f7fa' },
    processing: { label: '处理中', color: '#c45c00', bg: '#fff0e0' },
    reviewed: { label: '已审核（审核中）', color: '#555555', bg: '#eceff1' },
    replied: { label: '已回复/待补充', color: '#a67c00', bg: '#fff5cc' },
    resolved: { label: '已处理', color: '#558b2f', bg: '#eef6e6' },
    completed: { label: '已完成', color: '#2e7d32', bg: '#e7f5e9' },
    closed: { label: '已关闭', color: '#c62828', bg: '#fdeaea' },
};

export const CONTEST_STATUS_META: Record<ContestStatus, { label: string } & ColorMeta> = {
    applying: { label: '申请举办', color: '#007c91', bg: '#e0f7fa' },
    waiting: { label: '等待审核', color: '#a67c00', bg: '#fff5cc' },
    initial_reviewed: { label: '初审完成', color: '#555555', bg: '#eceff1' },
    reviewed: { label: '审核完成', color: '#00796b', bg: '#e0f2f1' },
    upcoming: { label: '即将举办', color: '#2e7d32', bg: '#e7f5e9' },
    finished: { label: '举办完成', color: '#1b5e20', bg: '#dcedc8' },
    closed: { label: '已关闭', color: '#c62828', bg: '#fdeaea' },
    waiting_update: { label: '等待更新', color: '#c45c00', bg: '#fff0e0' },
};

export const TICKET_STATUS_META: Record<string, { label: string } & ColorMeta> = {
    ...GENERAL_STATUS_META,
    ...CONTEST_STATUS_META,
};
// reviewed exists in both maps with different labels; prefer the contest label only for contest tickets.

export function categoryOf(type: TicketType): TicketCategory {
    return TICKET_TYPE_META[type].category;
}

export function statusMeta(type: TicketType, status: string) {
    const cat = categoryOf(type);
    const meta = cat === 'contest'
        ? (CONTEST_STATUS_META as Record<string, { label: string } & ColorMeta>)[status]
        : (GENERAL_STATUS_META as Record<string, { label: string } & ColorMeta>)[status];
    return meta || { label: status, color: '#555555', bg: '#eceff1' };
}

export function statusesFor(type: TicketType): string[] {
    if (categoryOf(type) === 'article') return [...OPEN_ARTICLE_STATUSES, 'completed', 'closed'];
    return categoryOf(type) === 'contest' ? [...CONTEST_STATUSES] : [...GENERAL_STATUSES];
}

/* Contest tickets */
export type ContestKind = 'official' | 'provincial' | 'team' | 'personal';
export const CONTEST_KIND_META: Record<ContestKind, { label: string } & ColorMeta> = {
    official: { label: '官方比赛', color: '#2e7d32', bg: '#e7f5e9' },
    provincial: { label: '省选模拟赛', color: '#00796b', bg: '#e0f2f1' },
    team: { label: '团队公开赛', color: '#0097a7', bg: '#e0f7fa' },
    personal: { label: '个人公开赛', color: '#d97706', bg: '#fff8e1' },
};

export const CONTEST_DIV_META: Record<string, ColorMeta> = {
    'Div.1': { color: '#c45c00', bg: '#fff0e0' },
    'Div.2': { color: '#c45c00', bg: '#fff0e0' },
    'Div.3': { color: '#c45c00', bg: '#fff0e0' },
    'Div.4': { color: '#c45c00', bg: '#fff0e0' },
    省选模拟赛: { color: '#c45c00', bg: '#fff0e0' },
};
export const CONTEST_KIND_OPTIONS: ContestKind[] = ['official', 'team', 'personal'];
export const OFFICIAL_CONTEST_KINDS: ContestKind[] = ['official', 'provincial'];
export const CONTEST_DIVS = ['Div.1', 'Div.2', 'Div.3', 'Div.4'] as const;
export const PROVINCIAL_CONTEST_DIV = '省选模拟赛';
export const CONTEST_DIV_OPTIONS = [...CONTEST_DIVS, PROVINCIAL_CONTEST_DIV];

export const DIFFICULTY_LABELS = [
    '暂无评定', '入门', '普及−', '普及', '普及+/提高−', '提高', '提高+/省选−', '省选/NOI−', 'NOI/NOI+/CTS',
];
export const CONTEST_DIFFICULTY_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8];

export const CONTEST_STEPS: { key: string, label: string, desc: string }[] = [
    { key: 'owner', label: '负责人', desc: '比赛负责人已确定' },
    { key: 'setter', label: '出题人', desc: '出题人已确定' },
    { key: 'verifier', label: '验题人', desc: '验题人已确定' },
    { key: 'problems', label: '题目完成', desc: '全部题目完成' },
    { key: 'data', label: '数据', desc: '测试数据完成' },
    { key: 'solution', label: '题解', desc: '题解完成' },
];

/* User appeal permission items. */
export interface UserPermissionItem {
    key: string;
    label: string;
    aliases?: string[];
}

export const USER_PERMISSION_ITEMS: UserPermissionItem[] = [
    { key: 'discuss_post', label: '讨论发言', aliases: ['column_post'] },
    {
        key: 'ticket_post',
        label: '发布工单',
        aliases: [
            'ticket_general', 'ticket_suggestion', 'ticket_bug', 'ticket_site',
            'ticket_article_recommend', 'ticket_article_unrecommend',
        ],
    },
    { key: 'dedicated', label: '使用专栏（题解）', aliases: ['column_recommend', 'column_unrecommend'] },
    { key: 'ticket_user_report', label: '发布申诉工单' },
];

export function userPermissionGroup(key: string) {
    return USER_PERMISSION_ITEMS.find((item) => item.key === key || item.aliases?.includes(key));
}

export function normalizeUserPermissionKey(key: string) {
    return userPermissionGroup(key)?.key || key;
}

export function userPermissionKeys(key: string) {
    const item = userPermissionGroup(key);
    return item ? [item.key, ...(item.aliases || [])] : [key];
}

export function userPermissionLabel(key: string) {
    return userPermissionGroup(key)?.label || key;
}

export type AssigneeActivityText =
    | { kind: 'changed', from: string, to: string }
    | { kind: 'assigned', to: string }
    | { kind: 'unassigned', from: string };

export function parseAssigneeText(text: string): AssigneeActivityText | null {
    const value = String(text || '').trim();
    const changed = value.match(/^将工单责任人从 (.+) 变更为 (.+)。$/);
    if (changed) return { kind: 'changed', from: changed[1], to: changed[2] };
    const assigned = value.match(/^将工单责任人设置为 (.+)。$/);
    if (assigned) return { kind: 'assigned', to: assigned[1] };
    const unassigned = value.match(/^取消工单责任人（原责任人：(.+)）。$/);
    if (unassigned) return { kind: 'unassigned', from: unassigned[1] };
    return null;
}

export const TICKET_PERMISSION_KEY: Partial<Record<TicketType, string>> = {
    general: 'ticket_post',
    suggestion: 'ticket_post',
    bug: 'ticket_post',
    site: 'ticket_post',
    contest: 'ticket_post',
    article_recommend: 'ticket_post',
    article_unrecommend: 'ticket_post',
    user_appeal: 'ticket_user_report',
};

/* Cooldown options for administrator action on user appeal tickets. */
export const COOLDOWN_OPTIONS: { value: string, label: string }[] = [
    { value: '0', label: '0 天' },
    { value: '1h', label: '1 小时' },
    { value: '3h', label: '3 小时' },
    { value: '1d', label: '1 天' },
    { value: 'custom', label: '自定义天数' },
];
