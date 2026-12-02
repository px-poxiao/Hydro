import { useMemo, useState } from 'react';
import { SendIcon } from '../components/icons';
import { Markdown } from '../components/markdown';
import { Avatar, Empty } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { UserDoc } from '../types/hydro';
import { formatDateTime, objectIdDate } from '../utils/contest';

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

export default function HomeMessages() {
  const data = usePageData();
  const args = data.args as unknown as HomeMessagesArgs;
  const messages = useMemo(() => args.messages || {}, [args.messages]);
  const buildUrl = useBuildUrl();
  const [activeUid, setActiveUid] = useState<number | null>(() => {
    try {
      const target = Number(new URL(data.url, window.location.origin).searchParams.get('target'));
      if (target && messages[target]) return target;
    } catch {
      // ignore
    }
    return null;
  });

  const conversations = useMemo(() => Object.values(messages)
    .map((conversation) => ({
      ...conversation,
      messages: [...conversation.messages].sort((a, b) => (a._id < b._id ? -1 : 1)),
    }))
    .sort((a, b) => latestTime(b) - latestTime(a)), [messages]);

  const current = conversations.find((conversation) => conversation._id === activeUid) || conversations[0];
  const action = buildUrl('home_messages');

  useDocumentTitle(t('Messages'));

  if (!conversations.length) {
    return (
      <div className="hx-page">
        <section className="hx-card"><Empty>{t('No messages yet.')}</Empty></section>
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
                onClick={() => setActiveUid(conversation._id)}
              >
                <Avatar user={conversation.udoc} size={40} />
                <div className="hx-message-conversation-main">
                  <div className="hx-message-conversation-name">
                    {conversation.udoc?.displayName || conversation.udoc?.uname || `#${conversation._id}`}
                  </div>
                  <div className="hx-message-conversation-preview">
                    {messageText(last).replace(/<[^>]+>/g, '').slice(0, 44) || t('No messages')}
                  </div>
                </div>
                <span className="hx-message-conversation-time">{formatDateTime(objectIdDate(last?._id))}</span>
              </button>
            );
          })}
        </aside>

        <section className="hx-card hx-message-thread">
          <div className="hx-message-thread-head">
            <Avatar user={current.udoc} size={38} />
            <div>
              <b>{current.udoc?.displayName || current.udoc?.uname || `#${current._id}`}</b>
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
            <textarea name="content" className="hx-textarea" rows={3} required placeholder={t('Write a message...')} />
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">
              <SendIcon className="hx-icon-sm" />{t('Send')}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
