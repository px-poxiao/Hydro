/* eslint-disable max-len */
import '../styles.css';

import type { FormEvent } from 'react';
import {
    Link, React, useBuildUrl, useDocumentTitle,
} from '@hydrooj/ui-next';
import {
    CONTEST_DIFFICULTY_CHOICES, CONTEST_DIV_META, CONTEST_DIV_OPTIONS, CONTEST_KIND_META, CONTEST_KIND_OPTIONS, ContestKind,
    DIFFICULTY_LABELS, OFFICIAL_CONTEST_KINDS, TICKET_TYPE_META, TICKET_TYPES, TicketType,
    USER_PERMISSION_ITEMS,
} from '../../shared';

const CREATE_TYPES = TICKET_TYPES.filter((type) => ['general', 'contest', 'article', 'user'].includes(TICKET_TYPE_META[type].category));

interface TargetUserInfo {
    uid: number;
    uname: string;
}

interface ArticleInfo {
    owner: number;
    uname: string;
    role?: string;
    docId: string;
    title?: string;
}

function rootUserClass(user?: { role?: string } | null) {
    return user?.role === 'root' ? ' hx-user-root' : '';
}

export default function TicketCreate() {
    const { useState } = React;
    const [type, setType] = useState<TicketType>('general');
    const [contestKind, setContestKind] = useState<ContestKind>('official');
    const [articleId, setArticleId] = useState('');
    const [articleInfo, setArticleInfo] = useState<ArticleInfo | null>(null);
    const articleLookup = React.useRef(0);
    const [submitting, setSubmitting] = useState(false);
    const [articleError, setArticleError] = useState('');
    const [targetUser, setTargetUser] = useState('');
    const [targetInfo, setTargetInfo] = useState<TargetUserInfo | null>(null);
    const [targetError, setTargetError] = useState('');
    const [toast, setToast] = useState('');
    const { useEffect } = React;
    const buildUrl = useBuildUrl();
    useDocumentTitle('创建工单');
    const action = buildUrl('ticket_create');
    useEffect(() => {
        const timer = toast ? setTimeout(() => setToast(''), 2500) : null;
        return () => {
            if (timer) clearTimeout(timer);
        };
    }, [toast]);
    const meta = TICKET_TYPE_META[type];
    const isContest = type === 'contest';
    const isArticle = meta.category === 'article';
    const isUser = meta.category === 'user';
    const [revokeDays, setRevokeDays] = useState<Record<string, string>>({});
    const [grantKeys, setGrantKeys] = useState<string[]>([]);
    const permissionChanges = [
        ...Object.entries(revokeDays).filter(([, days]) => days !== '').map(([key, days]) => ({
            key, mode: 'revoke', days: Math.max(0, Number(days) || 0),
        })),
        ...grantKeys.map((key) => ({ key, mode: 'add' })),
    ];
    const setRevoke = (key: string, value: string) => setRevokeDays((prev) => {
        const next = { ...prev };
        if (value === '') delete next[key];
        else next[key] = value;
        return next;
    });
    const toggleGrant = (key: string) => setGrantKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));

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
        const lookup = ++articleLookup.current;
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
            if (lookup !== articleLookup.current) return;
            if (res.ok && data?.ok && data.article) {
                setArticleInfo(data.article);
                setArticleError('');
            } else {
                setArticleInfo(null);
                setArticleError('未找到已发布的文章，请检查专栏编号。');
            }
        } catch (e) {
            if (lookup !== articleLookup.current) return;
            setArticleInfo(null);
            setArticleError('文章查询失败，请稍后再试。');
        }
    };

    const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
        if (event.defaultPrevented) return;
        if (event.nativeEvent && (event.nativeEvent as any).submitter && (event.nativeEvent as any).submitter.disabled) return;
        const form = event.currentTarget;
        const invalid = form.querySelector(':invalid');
        if (invalid) return;
        if (isArticle) {
            event.preventDefault();
            if (submitting) return;
            articleLookup.current++;
            setSubmitting(true);
            setArticleError('');
            try {
                const res = await fetch(action, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form), redirect: 'error' });
                const data = await res.json();
                if (res.ok && data.url) window.location.assign(data.url);
                else {
                    const errors: Record<string, string> = {
                        duplicateArticle: '这篇文章已有待处理的申请。',
                        articleState: '当前推荐状态与申请类型不符，请检查文章和工单类型。',
                        articleId: '未找到已发布的文章，请检查专栏编号。',
                        content: '请填写申请理由。',
                    };
                    setArticleError(errors[data.error?.params?.[0]] || '提交失败，请检查填写内容和专栏、工单权限。');
                }
            } catch {
                setArticleError('未确认提交结果，请检查工单列表后重试。');
            } finally {
                setSubmitting(false);
            }
            return;
        }
        setToast('已提交工单，正在跳转…');
    };

    return (
        <div className="hx-page hx-ticket-create-page">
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
                <form
                    method="post"
                    action={action}
                    className="hx-ticket-form"
                    onSubmit={handleCreateSubmit}
                >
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
                                    style={{ color: CONTEST_KIND_META[contestKind]?.color }}
                                    onChange={(event) => setContestKind(event.target.value as ContestKind)}
                                >
                                    {CONTEST_KIND_OPTIONS.map((kind) => (
                                        <option
                                            key={kind}
                                            value={kind}
                                            style={{
                                                color: CONTEST_KIND_META[kind].color,
                                                backgroundColor: CONTEST_KIND_META[kind].bg,
                                            }}
                                        >
                                            {CONTEST_KIND_META[kind].label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {OFFICIAL_CONTEST_KINDS.includes(contestKind) ? (
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-div">难度组别</label>
                                    <select id="contest-div" name="div" className="hx-select" defaultValue="Div.4">
                                        {CONTEST_DIV_OPTIONS.map((div) => (
                                            <option
                                                key={div}
                                                value={div}
                                                style={CONTEST_DIV_META[div] ? {
                                                    color: CONTEST_DIV_META[div].color,
                                                    backgroundColor: CONTEST_DIV_META[div].bg,
                                                } : undefined}
                                            >
                                                {div}
                                            </option>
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
                                    <label htmlFor="contest-wx">微信（选填）</label>
                                    <input id="contest-wx" name="contactWx" className="hx-input" maxLength={120} />
                                </div>
                                <div className="hx-ticket-field">
                                    <label htmlFor="contest-qq">QQ（选填）</label>
                                    <input id="contest-qq" name="contactQq" className="hx-input" maxLength={120} />
                                </div>
                            </div>
                            <div className="hx-ticket-field">
                                <label htmlFor="related-contest-id">关联比赛编号（选填）</label>
                                <input
                                    id="related-contest-id"
                                    name="relatedContestId"
                                    className="hx-input"
                                    maxLength={120}
                                    placeholder="填写已有的比赛编号"
                                />
                            </div>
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
                                    inputMode="numeric"
                                    pattern="[1-9][0-9]*"
                                    placeholder="填写专栏数字编号，例如 123"
                                    onChange={(event) => {
                                        articleLookup.current++;
                                        setArticleId(event.target.value);
                                        setArticleInfo(null);
                                        setArticleError('');
                                    }}
                                    onBlur={() => { void lookupArticle(); }}
                                />
                                {articleInfo ? (
                                    <p className="hx-ticket-hint">
                                        作者：<span className={rootUserClass(articleInfo).trim() || undefined}>{articleInfo.uname}</span>（ID: {articleInfo.owner}）
                                        {articleInfo.title ? ` · ${articleInfo.title}` : ''}
                                    </p>
                                ) : null}
                                {articleError ? <p className="hx-ticket-error">{articleError}</p> : null}
                            </div>
                            {type === 'article_recommend' ? (
                                <div className="hx-ticket-field">
                                    <label htmlFor="pin-amount">推荐等级</label>
                                    <select id="pin-amount" name="pinAmount" className="hx-select" defaultValue="1">
                                        <option value="1">1 级</option>
                                        <option value="2">2 级</option>
                                        <option value="3">3 级</option>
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
                                <p className="hx-ticket-hint">每项权限可单独设置撤销时长（天，0 为永久）；不填写则不撤销。授予的权限立即生效。</p>
                                <div className="hx-ticket-perm-grid">
                                    <div className="hx-ticket-perm-group">
                                        <h3 className="hx-ticket-perm-title">撤销</h3>
                                        {USER_PERMISSION_ITEMS.map((item) => (
                                            <div key={item.key} className="hx-ticket-perm-line">
                                                <span className="hx-ticket-permission-name">{item.label}</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={3650}
                                                    className="hx-input hx-ticket-days-input"
                                                    placeholder="天数（0 为永久）"
                                                    value={revokeDays[item.key] ?? ''}
                                                    onChange={(event) => setRevoke(item.key, event.target.value)}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                    <div className="hx-ticket-perm-group">
                                        <h3 className="hx-ticket-perm-title">授予</h3>
                                        <div className="hx-ticket-permission-checks">
                                            {USER_PERMISSION_ITEMS.map((item) => (
                                                <label key={item.key} className="hx-ticket-check">
                                                    <input
                                                        type="checkbox"
                                                        checked={grantKeys.includes(item.key)}
                                                        onChange={() => toggleGrant(item.key)}
                                                    />
                                                    {item.label}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <input
                                    type="hidden"
                                    name="permissions"
                                    value={JSON.stringify(permissionChanges)}
                                />
                            </div>
                        </>
                    ) : null}

                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-title">工单标题</label>
                        <input
                            id="ticket-title"
                            name="title"
                            className="hx-input"
                            maxLength={120}
                            required
                            placeholder={isContest ? '填写工单标题' : '用一句话说明问题'}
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
                        <button type="submit" disabled={submitting} className="hx-btn hx-btn--primary">提交</button>
                    </div>
                    {toast ? <div className="hx-ticket-toast" role="status">{toast}</div> : null}
                </form>
                {isContest ? (
                    <details className="hx-ticket-rules">
                        <summary>比赛工单要求与说明（点击展开）</summary>
                        <div className="hx-ticket-rules-body">
                            <p><b>基本要求：</b>比赛需要负责人、出题人、验题人、全部题目完成、数据与题解。每个步骤完成或取消完成都会通过铃铛通知管理员；全部准备好后请点击「提醒管理」。管理员可以跳级审核，也可以将比赛分配给任意管理作为责任人。</p>
                            <p><b>格式与原创：</b>题面需遵守 LaTeX 与 Markdown 格式；AI 给出的 IDer 占比达到 50% 时需要标明；不能原题，一场比赛发现原题达到 2 个会受到处罚（不小心重题 1 个除外，特殊比赛或正常个人举办的比赛除外）。</p>
                            <p><b>审核流程：</b>申请举办 → 等待审核 → 初审完成 → 审核完成；审核完成后可变为即将举办 / 举办完成；打回状态为已关闭或等待更新。管理会尽力给出明确的整改意见，部分阶段会提供质量打分。</p>
                            <ul>
                                <li>申请举办：无资质要求；需填写比赛想法，可填写微信、QQ。通过后管理员会给予域，团队成员可以加入并在域中编辑比赛；域中的题目管理员可迁移到主题库。</li>
                                <li>等待审核：难度上限不超过普及的比赛，可以不造数据或由 AI 完成数据、题解可不完成、可不需验题人，但需一份 AC 代码；题意、部分数据、部分数据范围可暂缺，但需全部数据范围。难度上限不超过提高+/省选- 的比赛，题面需最终完成、可不优化表述，可没有太大数据、题解和验题人，但需 AC 代码与全部数据范围。其他难度上限的比赛，可只有完整题目（不优化表述）、一个最大数据和 AC 代码。</li>
                                <li>初审完成：初步题面、IDer 全部完成，继续完成剩余内容。</li>
                                <li>审核完成：最终比赛完成，有完整优化题面、最终数据、最终题解、出题人和验题人代码至少两份。</li>
                                <li>即将举办：审核完成后可由提交者手动标记；举办完成为最终状态。</li>
                            </ul>
                            <p><b>质量要求：</b>以「洛谷 unr 质量 5.0、Retad 质量 7.0」为参照，且相对模板的题目不会因为模板而被评低，质量需达到 4.0；部分相对模板的题目也允许出现。RJOI 倾向简单的题目，不要求极高的纯思维题；经典套路与数据结构难度也可以接受。</p>
                            <p><b>质量影响占比：</b>题目描述约 0.3、样例质量约 0.3、题目数据强度约 0.3、数据范围质量约 0.5、题目模板程度约 1.0、题面核心质量约 10、最坏情况复杂度约 2.0、代码好写程度约 1.5、思维含量约 3.0。具体题目打分占比会有所不同。</p>
                            <p><b>其他：</b>建议时限 2.00s，空间限制 1024MB，与 CCF 一致；题目特殊可自行决定。自己的比赛可以在内容里填写奖励；对于优质公开赛，RJOI 可以提供奖励（一般 0~100 元，最高约 200 元）。比赛讨论区只有一个板块，赛前可以在此发布讨论并 @ 管理员，最好联系比赛管理员置顶。官方比赛建议发布比赛工单，方便流程；比赛工单除自己以外用户不可见。</p>
                        </div>
                    </details>
                ) : null}
            </section>
        </div>
    );
}
