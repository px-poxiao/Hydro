import {
    Link, React, useBuildUrl, useDocumentTitle,
} from '@hydrooj/ui-next';
import '../styles.css';
import {
    TICKET_TYPE_META, TICKET_TYPES, TicketType,
} from '../../shared';

const GENERAL_TYPES = TICKET_TYPES.filter((type) => TICKET_TYPE_META[type].category === 'general');

export default function TicketCreate() {
    const { useState } = React;
    const [type, setType] = useState<TicketType>('general');
    const buildUrl = useBuildUrl();
    useDocumentTitle('创建工单');
    const action = buildUrl('ticket_create');
    const meta = TICKET_TYPE_META[type];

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
                            {GENERAL_TYPES.map((item) => (
                                <option key={item} value={item}>{TICKET_TYPE_META[item].label}</option>
                            ))}
                        </select>
                    </div>
                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-title">工单标题</label>
                        <input
                            id="ticket-title"
                            name="title"
                            className="hx-input"
                            maxLength={120}
                            required
                            placeholder="用一句话说明问题"
                        />
                    </div>
                    <div className="hx-ticket-field">
                        <label htmlFor="ticket-content">工单描述</label>
                        <textarea
                            id="ticket-content"
                            name="content"
                            className="hx-textarea"
                            rows={8}
                            required
                            placeholder="详细描述你的问题或建议（支持 Markdown）"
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
