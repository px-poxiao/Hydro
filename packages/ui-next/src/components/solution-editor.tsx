import { useEffect, useState } from 'react';
import { t } from '../i18n';
import { SendIcon } from './icons';
import { Markdown } from './markdown';

export function SolutionEditor({ action, onCancel }: {
  action: string;
  onCancel: () => void;
}) {
  const [content, setContent] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setPreview(content), 250);
    return () => window.clearTimeout(timer);
  }, [content]);

  return (
    <section className="hx-card hx-sl-editor">
      <form method="post" action={action} className="hx-sl-editor-form">
        <input type="hidden" name="operation" value="submit" />
        <div className="hx-sl-editor-split">
          <div className="hx-sl-editor-pane">
            <div className="hx-sl-editor-bar">{t('Markdown')}</div>
            <textarea
              name="content"
              className="hx-sl-editor-textarea"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              required
              placeholder={t('Write in Markdown...')}
            />
          </div>
          <div className="hx-sl-editor-pane hx-sl-editor-preview">
            <div className="hx-sl-editor-bar">{t('Preview')}</div>
            <div className="hx-sl-editor-preview-body">
              {content.trim()
                ? <Markdown>{preview}</Markdown>
                : <p className="hx-sl-editor-placeholder">{t('Preview will appear here.')}</p>}
            </div>
          </div>
        </div>
        <div className="hx-sl-editor-actions">
          <button type="button" className="hx-btn hx-btn--ghost" onClick={onCancel}>{t('Cancel')}</button>
          <button type="submit" className="hx-btn hx-btn--primary">
            <SendIcon className="hx-icon-sm" />{t('Share')}
          </button>
        </div>
      </form>
    </section>
  );
}
