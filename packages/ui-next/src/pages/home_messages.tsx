import { useMemo, useState } from 'react';
import { SendIcon } from '../components/icons';
import { Markdown } from '../components/markdown';
import { Avatar, Empty } from '../components/ui';
import { UserName } from '../components/user-name';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { UserDoc } from '../types/hydro';
import { formatDateTime, objectIdDate } from '../utils/contest';
import { rootUserClass } from '../utils/user';

interface MessageDoc {
  _id: string;
  from: number;
  to: number[];
  content?: string;
  flag?: number;
}

interface Conversation {
  _id: number;
  udoc?: UserDoc;
  messages: MessageDoc[];
}

interface HomeMessagesArgs {
  messages?: Record<string, Conversation>;
  recipient?: UserDoc;
}

const FLAG_RICHTEXT = 4;
const FLAG_I18N = 16;

function messageText(message: MessageDoc): string {
  let content = message.content || '';
  if (message.flag && message.flag & FLAG_I18N) {
    try {
      const payload = JSON.parse(content);
      content = t(payload.message, ...(payload.params || []));
    } catch {
      content = t(content);
    }
  }
  return content;
}

function latestTime(conversation: Conversation): number {
  const latest = conversation.messages[conversation.messages.length - 1];
  return objectIdDate(latest?._id)?.getTime() || 0;
}

function Inbox({ args, target }: { args: HomeMessagesArgs, target: string | null }) {
  const buildUrl = useBuildUrl();
  const [selected, setSelected] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const messages = useMemo(() => {
    const history = args.messages || {};
    const user = args.recipient;
    if (!user || String(user._id) !== target || history[user._id]) return history;
    return { ...history, [user._id]: { _id: user._id, udoc: user, messages: [] } };
  }, [args, target]);

  const conversations = useMemo(() => Object.values(messages)
    .map((conversation) => ({
      ...conversation,
      messages: [...conversation.messages].sort((a, b) => (a._id < b._id ? -1 : 1)),
    }))
    .sort((a, b) => latestTime(b) - latestTime(a)), [messages]);

  const active = selected === null ? target : String(selected);
  const current = active === null ? conversations[0] : conversations.find((item) => String(item._id) === active);
  const action = buildUrl('home_messages');

  useDocumentTitle(t('Messages'));

  if (!current) {
    return (
      <div className="hx-page">
        <section className="hx-card"><Empty>{target === null ? t('No messages yet.') : t('Recipient not found')}</Empty></section>
      </div>
    );
  }

  return (
    <div className="hx-page hx-message-page">
      <section className="hx-card hx-message-head">
        <h1 className="hx-page-title">{t('Messages')}</h1>
        <p className="hx-page-subtitle">{t('{0} conversations', conversations.length)}</p>
      </section>

      <div className="hx-message-layout">
        <aside className="hx-card hx-message-list">
          {conversations.map((conversation) => {
            const last = conversation.messages[conversation.messages.length - 1];
            return (
              <button
                key={conversation._id}
                type="button"
                className={`hx-message-conversation${conversation._id === current._id ? ' is-active' : ''}`}
                onClick={() => {
                  setSelected(conversation._id);
                  const url = buildUrl('home_messages', {}, { target: String(conversation._id) });
                  window.history.replaceState({ ...window.history.state, url }, '', url);
                }}
              >
                <Avatar user={conversation.udoc} size={40} />
                <div className="hx-message-conversation-main">
                  <div className={`hx-message-conversation-name${rootUserClass(conversation.udoc)}`}>
                    <UserName user={conversation.udoc} fallback={`#${conversation._id}`} />
                  </div>
                  <div className="hx-message-conversation-preview">
                    {last ? messageText(last).replace(/<[^>]+>/g, '').slice(0, 44) : t('No messages')}
                  </div>
                </div>
                {last && <span className="hx-message-conversation-time">{formatDateTime(objectIdDate(last._id))}</span>}
              </button>
            );
          })}
        </aside>

        <section className="hx-card hx-message-thread">
          <div className="hx-message-thread-head">
            <Avatar user={current.udoc} size={38} />
            <div>
              <b className={rootUserClass(current.udoc)}><UserName user={current.udoc} fallback={`#${current._id}`} /></b>
              <span>{t('Private conversation')}</span>
            </div>
          </div>

          <div className="hx-message-thread-body">
            {current.messages.map((message) => {
              const mine = message.from !== current._id;
              return (
                <div key={message._id} className={`hx-message-bubble-row${mine ? ' is-mine' : ''}`}>
                  <div className="hx-message-bubble">
                    <Markdown className="hx-message-content">{messageText(message)}</Markdown>
                    <div className="hx-message-meta">
                      <span>{formatDateTime(objectIdDate(message._id))}</span>
                      {message.flag && message.flag & FLAG_RICHTEXT ? <span>{t('System')}</span> : null}
                      {mine ? (
                        <form method="post" action={action} className="hx-message-delete">
                          <input type="hidden" name="operation" value="delete_message" />
                          <input type="hidden" name="messageId" value={message._id} />
                          <button type="submit" className="hx-link-btn hx-link-btn--danger">{t('Delete')}</button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <form method="post" action={action} className="hx-message-send">
            <input type="hidden" name="operation" value="send" />
            <input type="hidden" name="uid" value={current._id} />
            <textarea
              name="content"
              className="hx-textarea"
              rows={3}
              required
              placeholder={t('Write a message...')}
              value={drafts[current._id] || ''}
              onChange={(event) => setDrafts({ ...drafts, [current._id]: event.target.value })}
            />
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">
              <SendIcon className="hx-icon-sm" />{t('Send')}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export default function HomeMessages() {
  const data = usePageData();
  const targets = new URL(data.url, window.location.origin).searchParams.getAll('target');
  const target = targets.length > 1 ? '' : targets[0] ?? null;
  return <Inbox key={data.url} args={data.args as HomeMessagesArgs} target={target} />;
}
