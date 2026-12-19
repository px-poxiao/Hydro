import {
    Link, React, useBuildUrl, useDocumentTitle,
} from '@hydrooj/ui-next';
import '../styles.css';
import {
    CONTEST_DIFFICULTY_CHOICES, CONTEST_DIVS, CONTEST_KIND_META, ContestKind,
    DIFFICULTY_LABELS, TICKET_TYPE_META, TICKET_TYPES, TicketType, USER_PERMISSION_ITEMS,
} from '../../shared';

const CREATE_TYPES = TICKET_TYPES.filter((type) => ['general', 'contest', 'article', 'user'].includes(TICKET_TYPE_META[type].category));

interface TargetUserInfo {
    uid: number;
    uname: string;
}

interface PermissionDraft {
    mode: 'none' | 'add' | 'revoke';
    days: string;
}

interface ArticleInfo {
    owner: number;
    uname: string;
    docId: string;
    title?: string;
}

export default function TicketCreate() {
    const { useState } = React;
    const [type, setType] = useState<TicketType>('general');
    const [contestKind, setContestKind] = useState<ContestKind>('official');
    const [hasDomain, setHasDomain] = useState(false);
    const [articleId, setArticleId] = useState('');
    const [articleInfo, setArticleInfo] = useState<ArticleInfo | null>(null);
    const [articleError, setArticleError] = useState('');
    const [targetUser, setTargetUser] = useState('');
    const [targetInfo, setTargetInfo] = useState<TargetUserInfo | null>(null);
    const [targetError, setTargetError] = useState('');
    const [permissionState, setPermissionState] = useState<Record<string, PermissionDraft>>(() => Object.fromEntries(
        USER_PERMISSION_ITEMS.map((item) => [item.key, { mode: 'none', days: '0' }]),
    ));
    const [closeAllTickets, setCloseAllTickets] = useState(false);
    const buildUrl = useBuildUrl();
    useDocumentTitle('创建工单');
    const action = buildUrl('ticket_create');
    const meta = TICKET_TYPE_META[type];
    const isContest = type === 'contest';
    const isArticle = meta.category === 'article';
    const isUser = meta.category === 'user';
    const permissionChanges = USER_PERMISSION_ITEMS
        .filter((item) => permissionState[item.key]?.mode !== 'none')
        .map((item) => {
            const draft = permissionState[item.key];
            return draft.mode === 'revoke'
                ? { key: item.key, mode: draft.mode, days: Math.max(0, Number(draft.days) || 0) }
                : { key: item.key, mode: draft.mode };
        });
    const hasRevoke = permissionChanges.some((item) => item.mode === 'revoke');

    const lookupTarget = async () => {
        const name = targetUser.trim();
        if (!name) {
            setTargetInfo(null);
            setTargetError('');
            return;
        }
        try {
            const url = buildUrl('ticket_api_user', { name: encodeURIComponent(name) });
            const res = await fetch(url, { headers: { Accept: 'application/json' } });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.ok && data.user) {
                setTargetInfo(data.user);
                setTargetError('');
            } else {
                setTargetInfo(null);
                setTargetError('没有找到这个用户。');
            }
        } catch (e) {
            setTargetInfo(null);
            setTargetError('用户查询失败，请稍后再试。');
        }
    };

    const lookupArticle = async () => {
        const id = articleId.trim();
        if (!id) {
            setArticleInfo(null);
            setArticleError('');
            return;
        }
        try {
            const url = buildUrl('ticket_api_article', { id: encodeURIComponent(id) });
            const res = await fetch(url, { headers: { Accept: 'application/json' } });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data?.ok && data.article) {
                setArticleInfo(data.article);
                setArticleError('');
            } else {
                setArticleInfo(null);
                setArticleError('没有找到这篇文章，或文章没有作者。');
            }
        } catch (e) {
            setArticleInfo(null);
            setArticleError('文章查询失败，请稍后再试。');
        }
    };

    return (
        <div className="hx-page">
            <div className="hx-ticket-back">
                <Link to="ticket_main">← 返回工单列表</Link>
            </div>
            <section className="hx-card hx-ticket-create-card">
                <div className="hx-ticket-page-head">
                    <div>
                        <h1 className="hx-page-title">创建工单</h1>
                        <p className="hx-page-subtitle">{meta.description}</p>
                    </div>
                </div>
                <form method="post" action={action} className="hx-ticket-form">
                    <input type="hidden" name="operation" value="create" />
                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-type">工单类型</label>
                        <select
                            id="ticket-type"
                            name="type"
                            className="hx-select"
                            value={type}
                            onChange={(event) => setType(event.target.value as TicketType)}
                        >
                            {CREATE_TYPES.map((item) => (
                                <option key={item} value={item}>{TICKET_TYPE_META[item].label}</option>
                            ))}
                        </select>
                    </div>

                    {isContest ? (
                        <>
                            <div className="hx-ticket-field">
                                <label htmlFor="contest-kind">投稿比赛类型</label>
                                <select
                                    id="contest-kind"
                                    name="contestKind"
                                    className="hx-select"
                                    value={contestKind}
                                    onChange={(event) => setContestKind(event.target.value as ContestKind)}
                                >
                                    {(Object.keys(CONTEST_KIND_META) as ContestKind[]).map((kind) => (
                                        <option key={kind} value={kind}>{CONTEST_KIND_META[kind].label}</option>
                                    ))}
                                </select>
                            </div>
                            {contestKind === 'official' ? (
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-div">难度组别</label>
                                    <select id="contest-div" name="div" className="hx-select" defaultValue="Div.4">
                                        {CONTEST_DIVS.map((div) => (
                                            <option key={div} value={div}>{div}</option>
                                        ))}
                                    </select>
                                </div>
                            ) : (
                                <div className="hx-ticket-inline-fields">
                                    <div className="hx-ticket-field">
                                        <label htmlFor="contest-min">难度下限</label>
                                        <select id="contest-min" name="difficultyMin" className="hx-select" defaultValue="1">
                                            {CONTEST_DIFFICULTY_CHOICES.map((level) => (
                                                <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="hx-ticket-field">
                                        <label htmlFor="contest-max">难度上限</label>
                                        <select id="contest-max" name="difficultyMax" className="hx-select" defaultValue="5">
                                            {CONTEST_DIFFICULTY_CHOICES.map((level) => (
                                                <option key={level} value={level}>{DIFFICULTY_LABELS[level]}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}
                            <div className="hx-ticket-inline-fields">
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-wx">微信（可选）</label>
                                    <input id="contest-wx" name="contactWx" className="hx-input" maxLength={120} />
                                </div>
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-qq">QQ（可选）</label>
                                    <input id="contest-qq" name="contactQq" className="hx-input" maxLength={120} />
                                </div>
                            </div>
                            <div className="hx-ticket-field">
                                <label htmlFor="contest-date">计划比赛日期（可选）</label>
                                <input id="contest-date" type="date" name="contestDate" className="hx-input" />
                            </div>
                            <div className="hx-ticket-field">
                                <label htmlFor="contest-progress">比赛完成程度</label>
                                <textarea
                                    id="contest-progress"
                                    name="progress"
                                    className="hx-textarea"
                                    rows={3}
                                    required
                                    placeholder="例如：已有完整想法，题目正在准备"
                                />
                            </div>
                            <label className="hx-ticket-checkbox">
                                <input
                                    type="checkbox"
                                    checked={hasDomain}
                                    onChange={(event) => setHasDomain(event.target.checked)}
                                />
                                已经有域
                            </label>
                            {hasDomain ? (
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-domain">域的位置</label>
                                    <input
                                        id="contest-domain"
                                        name="domainPosition"
                                        className="hx-input"
                                        required
                                        placeholder="已有域的标识或链接"
                                    />
                                </div>
                            ) : null}
                        </>
                    ) : null}

                    {isArticle ? (
                        <>
                            <div className="hx-ticket-field">
                                <label htmlFor="article-id">关联文章编号</label>
                                <input
                                    id="article-id"
                                    name="articleId"
                                    className="hx-input"
                                    required
                                    value={articleId}
                                    placeholder="输入文章编号后自动显示作者"
                                    onChange={(event) => {
                                        setArticleId(event.target.value);
                                        setArticleInfo(null);
                                        setArticleError('');
                                    }}
                                    onBlur={() => { void lookupArticle(); }}
                                />
                                {articleInfo ? (
                                    <p className="hx-ticket-hint">
                                        作者：{articleInfo.uname}（ID: {articleInfo.owner}）
                                        {articleInfo.title ? ` · ${articleInfo.title}` : ''}
                                    </p>
                                ) : null}
                                {articleError ? <p className="hx-ticket-error">{articleError}</p> : null}
                            </div>
                            {type === 'article_recommend' ? (
                                <div className="hx-ticket-field">
                                    <label htmlFor="pin-amount">置顶状态</label>
                                    <select id="pin-amount" name="pinAmount" className="hx-select" defaultValue="1">
                                        <option value="1">1（通过后自动置顶量 10）</option>
                                        <option value="2">2（通过后自动置顶量 20）</option>
                                        <option value="3">3（通过后自动置顶量 30）</option>
                                    </select>
                                </div>
                            ) : null}
                        </>
                    ) : null}

                    {isUser ? (
                        <>
                            <div className="hx-ticket-field">
                                <label htmlFor="target-user">关联用户</label>
                                <input
                                    id="target-user"
                                    name="targetUser"
                                    className="hx-input"
                                    required
                                    value={targetUser}
                                    placeholder="输入用户名或用户 ID"
                                    onChange={(event) => {
                                        setTargetUser(event.target.value);
                                        setTargetInfo(null);
                                        setTargetError('');
                                    }}
                                    onBlur={() => { void lookupTarget(); }}
                                />
                                {targetInfo ? (
                                    <p className="hx-ticket-hint">用户：{targetInfo.uname}（ID: {targetInfo.uid}）</p>
                                ) : null}
                                {targetError ? <p className="hx-ticket-error">{targetError}</p> : null}
                            </div>
                            <div className="hx-ticket-field">
                                <label>申请用户状态</label>
                                <p className="hx-ticket-hint">每个权限互相独立，可以分别选择添加或撤销；撤销时填写时长（天，0 为永久）。如需封禁用户，请在工单描述中说明，这里不能直接选择封禁。</p>
                                <div className="hx-ticket-permission-list">
                                    {USER_PERMISSION_ITEMS.map((item) => {
                                        const draft = permissionState[item.key];
                                        return (
                                            <div key={item.key} className="hx-ticket-permission-row">
                                                <span className="hx-ticket-permission-name">{item.label}</span>
                                                <select
                                                    className="hx-select hx-select--sm"
                                                    value={draft.mode}
                                                    onChange={(event) => setPermissionState({
                                                        ...permissionState,
                                                        [item.key]: {
                                                            ...draft,
                                                            mode: event.target.value as PermissionDraft['mode'],
                                                        },
                                                    })}
                                                >
                                                    <option value="none">不申请</option>
                                                    <option value="add">添加</option>
                                                    <option value="revoke">撤销</option>
                                                </select>
                                                {draft.mode === 'revoke' ? (
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={3650}
                                                        className="hx-input hx-ticket-days-input"
                                                        value={draft.days}
                                                        placeholder="天数（0 为永久）"
                                                        onChange={(event) => setPermissionState({
                                                            ...permissionState,
                                                            [item.key]: { ...draft, days: event.target.value },
                                                        })}
                                                    />
                                                ) : null}
                                            </div>
                                        );
                                    })}
                                </div>
                                {hasRevoke ? (
                                    <label className="hx-ticket-checkbox">
                                        <input
                                            type="checkbox"
                                            checked={closeAllTickets}
                                            onChange={(event) => setCloseAllTickets(event.target.checked)}
                                        />
                                        撤销时，将此用户所有已发布的工单全部设置成已关闭
                                    </label>
                                ) : null}
                                <input
                                    type="hidden"
                                    name="permissions"
                                    value={JSON.stringify(permissionChanges)}
                                />
                                <input
                                    type="hidden"
                                    name="closeAllTickets"
                                    value={closeAllTickets ? '1' : ''}
                                />
                            </div>
                        </>
                    ) : null}

                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-title">{isContest ? '比赛名称' : '工单标题'}</label>
                        <input
                            id="ticket-title"
                            name="title"
                            className="hx-input"
                            maxLength={120}
                            required
                            placeholder={isContest ? '填写比赛名称' : '用一句话说明问题'}
                        />
                    </div>
                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-content">{isContest ? '申请比赛的想法' : isArticle ? '工单描述（理由）' : '工单描述'}</label>
                        <textarea
                            id="ticket-content"
                            name="content"
                            className="hx-textarea"
                            rows={8}
                            required
                            placeholder={isContest ? '说明比赛的主题、题量、面向人群等' : isArticle ? '说明申请或撤销推荐的理由（支持 Markdown）' : '详细描述你的问题或建议（支持 Markdown）'}
                        />
                    </div>
                    <div className="hx-ticket-form-actions">
                        <button type="submit" className="hx-btn hx-btn--primary">提交</button>
                    </div>
                </form>
            </section>
        </div>
    );
}
