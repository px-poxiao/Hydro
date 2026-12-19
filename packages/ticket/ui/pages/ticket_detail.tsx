import '../styles.css';

import {
    Empty, Link, Markdown, useBuildUrl, useDocumentTitle, usePageData,
} from '@hydrooj/ui-next';
import {
    CATEGORY_META, CONTEST_KIND_META, CONTEST_STEPS, COOLDOWN_OPTIONS, DIFFICULTY_LABELS, statusesFor,
    statusMeta, TICKET_TYPE_META,
    TicketType, USER_PERMISSION_ITEMS } from '../../shared';

interface TicketReply {
    _id: string;
    uid: number;
    content: string;
    status?: string;
    createdAt?: string;
}

interface TicketDetailData {
    _id: string;
    type: TicketType;
    title: string;
    content: string;
    owner: number;
    status: string;
    pinned: boolean;
    reminded?: boolean;
    assignee?: number | null;
    replies?: TicketReply[];
    createdAt?: string;
    updatedAt?: string;
    contest?: any;
    article?: any;
    user?: any;
}

interface TicketDetailArgs {
    tdoc: TicketDetailData;
    udict?: Record<string, { uname?: string, displayName?: string }>;
    isAdmin?: boolean;
    isOwner?: boolean;
    recommend?: { pin?: number } | null;
    targetState?: {
        revoked?: { key: string, until?: string | null }[];
        grants?: string[];
        nextAppealAt?: string | null;
    } | null;
    applicantState?: {
        revoked?: { key: string, until?: string | null }[];
        grants?: string[];
        nextAppealAt?: string | null;
    } | null;
    managers?: { uid: number, uname: string }[];
    canUpcoming?: boolean;
}

function permissionLabel(key: string) {
    return USER_PERMISSION_ITEMS.find((item) => item.key === key)?.label || key;
}

function formatTime(value?: string) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('zh-CN', { hour12: false });
}

export default function TicketDetail() {
    const { args } = usePageData();
    const {
        tdoc, udict = {}, isAdmin = false, isOwner = false, recommend, targetState,
        applicantState, managers = [], canUpcoming = false,
    } = args as unknown as TicketDetailArgs;
    const buildUrl = useBuildUrl();
    useDocumentTitle(`${tdoc.title} - 工单`);
    if (!tdoc) return <Empty>工单不存在。</Empty>;

    const typeMeta = TICKET_TYPE_META[tdoc.type];
    const categoryMeta = CATEGORY_META[typeMeta.category];
    const stMeta = statusMeta(tdoc.type, tdoc.status);
    const owner = udict[String(tdoc.owner)];
    const action = buildUrl('ticket_detail', { tid: String(tdoc._id) });
    const allowedStatuses = statusesFor(tdoc.type);

    return (
        <div className="hx-page hx-ticket-detail-page">
            <div className="hx-ticket-back">
                <Link to="ticket_main">← 返回工单列表</Link>
            </div>

            <section className="hx-card hx-ticket-detail-head">
                <div className="hx-ticket-detail-title-row">
                    <h1 className="hx-page-title">{tdoc.title}</h1>
                    <div className="hx-ticket-badges">
                        <span className="hx-tag" style={{ color: categoryMeta.color, background: categoryMeta.bg }}>
                            {categoryMeta.label}
                        </span>
                        <span className="hx-tag" style={{ color: stMeta.color, background: stMeta.bg }}>
                            {stMeta.label}
                        </span>
                        {tdoc.pinned ? <span className="hx-ticket-pin">挂起置顶</span> : null}
                    </div>
                </div>
                <div className="hx-ticket-meta">
                    <span>类型：{typeMeta.label}</span>
                    <span>发起人：{owner?.displayName || owner?.uname || `#${tdoc.owner}`}</span>
                    <span>提交时间：{formatTime(tdoc.createdAt)}</span>
                    <span>更新时间：{formatTime(tdoc.updatedAt)}</span>
                    {tdoc.assignee ? <span>责任人：{udict[String(tdoc.assignee)]?.uname || `#${tdoc.assignee}`}</span> : null}
                    {tdoc.reminded ? <span className="hx-ticket-remind-dot">● 已提醒管理</span> : null}
                </div>
                {isAdmin || (isOwner && tdoc.type === 'contest' && (!tdoc.reminded || canUpcoming)) ? (
                    <div className="hx-ticket-admin-actions">
                        {isAdmin ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="pin" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">
                                    {tdoc.pinned ? '取消挂起置顶' : '挂起置顶'}
                                </button>
                            </form>
                        ) : null}
                        {isAdmin && tdoc.reminded ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="cancel_remind" />
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">取消提醒</button>
                            </form>
                        ) : null}
                        {isAdmin && tdoc.type === 'contest' && managers.length ? (
                            <form method="post" action={action} className="hx-ticket-assign-form">
                                <input type="hidden" name="operation" value="assign" />
                                <select
                                    name="assignee"
                                    className="hx-select hx-select--sm"
                                    defaultValue={tdoc.assignee ? String(tdoc.assignee) : '0'}
                                >
                                    <option value="0">未分配责任人</option>
                                    {managers.map((manager) => (
                                        <option key={manager.uid} value={manager.uid}>{manager.uname}</option>
                                    ))}
                                </select>
                                <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">分配责任人</button>
                            </form>
                        ) : null}
                        {isOwner && tdoc.type === 'contest' && !tdoc.reminded ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="remind" />
                                <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">提醒管理</button>
                            </form>
                        ) : null}
                        {isOwner && canUpcoming ? (
                            <form method="post" action={action}>
                                <input type="hidden" name="operation" value="upcoming" />
                                <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">标记为即将举办</button>
                            </form>
                        ) : null}
                    </div>
                ) : null}
            </section>

            <section className="hx-card hx-ticket-content">
                <Markdown>{tdoc.content}</Markdown>
            </section>

            {tdoc.contest ? (
                <section className="hx-card hx-ticket-contest-info">
                    <h2 className="hx-ticket-section-title">比赛信息</h2>
                    <dl className="hx-ticket-info-grid">
                        <dt>投稿类型</dt>
                        <dd>{CONTEST_KIND_META[tdoc.contest.kind as keyof typeof CONTEST_KIND_META]?.label || tdoc.contest.kind}</dd>
                        {tdoc.contest.kind === 'official' ? (
                            <>
                                <dt>难度组别</dt>
                                <dd>{tdoc.contest.div}</dd>
                            </>
                        ) : (
                            <>
                                <dt>难度范围</dt>
                                <dd>
                                    {DIFFICULTY_LABELS[tdoc.contest.difficultyMin]} ~ {DIFFICULTY_LABELS[tdoc.contest.difficultyMax]}
                                </dd>
                            </>
                        )}
                        <dt>完成程度</dt>
                        <dd>{tdoc.contest.progress || '-'}</dd>
                        {tdoc.contest.contactWx ? (
                            <>
                                <dt>微信</dt>
                                <dd>{tdoc.contest.contactWx}</dd>
                            </>
                        ) : null}
                        {tdoc.contest.contactQq ? (
                            <>
                                <dt>QQ</dt>
                                <dd>{tdoc.contest.contactQq}</dd>
                            </>
                        ) : null}
                        {tdoc.contest.hasDomain ? (
                            <>
                                <dt>已有域</dt>
                                <dd>{tdoc.contest.domainPosition}</dd>
                            </>
                        ) : null}
                        {tdoc.contest.contestDate ? (
                            <>
                                <dt>计划比赛日期</dt>
                                <dd>{tdoc.contest.contestDate}</dd>
                            </>
                        ) : null}
                    </dl>
                </section>
            ) : null}

            {tdoc.article ? (
                <section className="hx-card hx-ticket-article-info">
                    <h2 className="hx-ticket-section-title">文章信息</h2>
                    <dl className="hx-ticket-info-grid">
                        <dt>文章编号</dt>
                        <dd>{tdoc.article.docId}</dd>
                        <dt>作者</dt>
                        <dd>
                            {udict[String(tdoc.article.owner)]?.displayName
                                || tdoc.article.ownerUname
                                || udict[String(tdoc.article.owner)]?.uname
                                || `#${tdoc.article.owner}`}
                            （ID: {tdoc.article.owner}）
                        </dd>
                        {tdoc.article.title ? (
                            <>
                                <dt>文章标题</dt>
                                <dd>{tdoc.article.title}</dd>
                            </>
                        ) : null}
                        {tdoc.article.pinAmount ? (
                            <>
                                <dt>申请置顶状态</dt>
                                <dd>{tdoc.article.pinAmount}（通过后置顶量 {tdoc.article.pinAmount * 10}）</dd>
                            </>
                        ) : null}
                        <dt>当前全站推荐</dt>
                        <dd>{recommend ? `已推荐（置顶量 ${recommend.pin}）` : '未推荐'}</dd>
                    </dl>
                </section>
            ) : null}

            {tdoc.contest ? (
                <section className="hx-card hx-ticket-steps">
                    <h2 className="hx-ticket-section-title">比赛步骤</h2>
                    <p className="hx-ticket-hint">每个步骤都有铃铛提示：标记完成或取消完成都会通知管理员；全部准备好后点击「提醒管理」。</p>
                    {CONTEST_STEPS.map((step) => {
                        const done = !!tdoc.contest?.steps?.[step.key];
                        return (
                            <div key={step.key} className="hx-ticket-step">
                                <div className="hx-ticket-step-main">
                                    <b>{step.label}</b>
                                    <span>{step.desc}</span>
                                </div>
                                <div className="hx-ticket-step-actions">
                                    <span className={`hx-ticket-step-state${done ? ' is-done' : ''}`}>
                                        {done ? '已完成' : '未完成'}
                                    </span>
                                    {isOwner || isAdmin ? (
                                        <form method="post" action={action}>
                                            <input type="hidden" name="operation" value="step" />
                                            <input type="hidden" name="step" value={step.key} />
                                            <button type="submit" className="hx-btn hx-btn--ghost hx-btn--xs">
                                                {done ? '取消完成' : '标记完成'} 🔔
                                            </button>
                                        </form>
                                    ) : null}
                                </div>
                            </div>
                        );
                    })}
                </section>
            ) : null}

            {tdoc.user ? (
                <section className="hx-card hx-ticket-user-info">
                    <h2 className="hx-ticket-section-title">用户申诉信息</h2>
                    <dl className="hx-ticket-info-grid">
                        <dt>关联用户</dt>
                        <dd>
                            {udict[String(tdoc.user.targetUid)]?.displayName
                                || tdoc.user.targetUname
                                || udict[String(tdoc.user.targetUid)]?.uname
                                || `#${tdoc.user.targetUid}`}
                            （ID: {tdoc.user.targetUid}）
                        </dd>
                        <dt>申请用户状态</dt>
                        <dd>
                            {(tdoc.user.permissions || []).length ? (
                                <ul className="hx-ticket-user-changes">
                                    {(tdoc.user.permissions || []).map((change: any) => (
                                        <li key={change.key}>
                                            {change.mode === 'add' ? '添加' : '撤销'}：{permissionLabel(change.key)}
                                            {change.mode === 'revoke' ? `（${change.days ? `${change.days} 天` : '永久'}）` : ''}
                                        </li>
                                    ))}
                                    {tdoc.user.closeAllTickets ? <li>将该用户所有已发布工单设置为已关闭</li> : null}
                                </ul>
                            ) : '无权限变更申请'}
                        </dd>
                        {targetState ? (
                            <>
                                <dt>当前撤销项</dt>
                                <dd>
                                    {(targetState.revoked || []).length
                                        ? targetState.revoked!.map((item) => (
                                            `${permissionLabel(item.key)}${item.until ? `（至 ${formatTime(item.until)}）` : '（永久）'}`
                                        )).join('；')
                                        : '无'}
                                </dd>
                                <dt>当前已添加项</dt>
                                <dd>
                                    {(targetState.grants || []).length
                                        ? targetState.grants!.map((key) => permissionLabel(key)).join('；')
                                        : '无'}
                                </dd>
                            </>
                        ) : null}
                    </dl>
                </section>
            ) : null}

            {isAdmin && tdoc.type === 'user_appeal' ? (
                <section className="hx-card hx-ticket-cooldown">
                    <h2 className="hx-ticket-section-title">管理操作：提交者下次可发申诉时间</h2>
                    <p className="hx-ticket-hint">
                        当前设置：{applicantState?.nextAppealAt ? formatTime(applicantState.nextAppealAt) : '未设置'}
                    </p>
                    <form method="post" action={action} className="hx-ticket-cooldown-form">
                        <input type="hidden" name="operation" value="set_cooldown" />
                        <label>
                            等待时间：
                            <select name="cooldown" className="hx-select" defaultValue="0">
                                {COOLDOWN_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>{option.label}</option>
                                ))}
                            </select>
                        </label>
                        <label>
                            自定义天数（1~365）：
                            <input type="number" name="days" min={1} max={365} className="hx-input" placeholder="仅选择自定义时填写" />
                        </label>
                        <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">保存</button>
                    </form>
                    <p className="hx-ticket-hint">选择「0 天」表示允许提交者立即再次提交；自定义天数上限 365 天。设置后会通过铃铛通知提交者。</p>
                </section>
            ) : null}

            {(tdoc.replies || []).length > 0 ? (
                <section className="hx-card hx-ticket-replies">
                    <h2 className="hx-ticket-section-title">回复（{tdoc.replies!.length}）</h2>
                    {tdoc.replies!.map((reply) => {
                        const author = udict[String(reply.uid)];
                        return (
                            <div key={String(reply._id)} className="hx-ticket-reply">
                                <div className="hx-ticket-reply-head">
                                    <b>{author?.displayName || author?.uname || `#${reply.uid}`}</b>
                                    <span>{formatTime(reply.createdAt)}</span>
                                    {reply.status ? (() => {
                                        const rsm = statusMeta(tdoc.type, reply.status);
                                        return (
                                            <span className="hx-tag" style={{ color: rsm.color, background: rsm.bg }}>
                                                状态：{rsm.label}
                                            </span>
                                        );
                                    })() : null}
                                </div>
                                <div className="hx-ticket-reply-body">
                                    <Markdown>{reply.content}</Markdown>
                                </div>
                            </div>
                        );
                    })}
                </section>
            ) : null}

            {isAdmin || isOwner ? (
                <section className="hx-card hx-ticket-reply-form">
                    <h2 className="hx-ticket-section-title">回复</h2>
                    <form method="post" action={action}>
                        <input type="hidden" name="operation" value="reply" />
                        <textarea
                            name="content"
                            className="hx-textarea"
                            rows={5}
                            required
                            placeholder="写下回复内容（支持 Markdown）"
                        />
                        {isAdmin ? (
                            <div className="hx-ticket-reply-options">
                                <label>
                                    状态：
                                    <select name="status" className="hx-select" defaultValue="">
                                        <option value="">不改变状态</option>
                                        {allowedStatuses.map((status) => (
                                            <option key={status} value={status}>
                                                {statusMeta(tdoc.type, status).label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="hx-ticket-checkbox">
                                    <input type="checkbox" name="silent" value="1" defaultChecked={isOwner} />
                                    不提醒用户
                                </label>
                            </div>
                        ) : null}
                        <div className="hx-ticket-reply-submit">
                            <button type="submit" className="hx-btn hx-btn--primary">提交回复</button>
                        </div>
                    </form>
                </section>
            ) : null}
        </div>
    );
}
