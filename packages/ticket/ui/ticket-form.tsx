import type { FormEvent, ReactNode } from 'react';
import { React } from '@hydrooj/ui-next';

const errors: Record<string, string> = {
    duplicateArticle: '这篇文章已有待处理的申请。',
    articleOwner: '只有文章作者可以申请或撤回，管理员可代为申请。',
    articleState: '当前推荐状态与申请类型不符，请检查文章和工单类型。',
    articleId: '文章已更新或未发布，请检查专栏编号和文章状态。',
    dedicated: '专栏权限已被禁用。',
    revision: '文章已更新，请确认最新内容后再试。',
    status: '工单状态已变化或正在审核，请检查最新状态。',
    title: '请填写不超过 120 个字符的标题。',
    content: '请填写内容，或选择不同的工单状态。',
    targetUser: '请检查关联用户的用户名或 UID。',
    pinAmount: '请选择推荐等级。',
};

export function TicketForm({ action, className, children }: { action: string, className?: string, children: ReactNode }) {
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(event.currentTarget);
        const decision = submitter?.dataset.decision;
        if (decision) data.set('status', decision);
        if (data.get('operation') === 'reply' && !String(data.get('content') || '').trim()) {
            if (!data.get('status')) {
                setError(errors.content);
                return;
            }
            data.delete('content');
        }
        setBusy(true);
        setError('');
        try {
            const response = await fetch(action, {
                method: 'POST', headers: { Accept: 'application/json' }, body: data, redirect: 'error',
            });
            const result = await response.json();
            if (response.ok && !result.error && result.url) {
                window.location.assign(result.url);
                return;
            }
            const field = result.error?.params?.[0];
            setError(errors[field] || (typeof field === 'string' && /\p{Script=Han}/u.test(field) ? field : '提交失败，请检查填写内容和权限。'));
        } catch {
            setError('未确认提交结果，请检查网络和工单状态后重试。');
        }
        setBusy(false);
    }
    return (
        <form method="post" action={action} className={className} onSubmit={submit} aria-busy={busy}>
            {children}
            {error && <p className="hx-ticket-error" role="alert">{error}</p>}
        </form>
    );
}
