import { useMemo, useState } from 'react';
import { FlagIcon, SendIcon, TrophyIcon } from '../components/icons';
import { Link } from '../components/link';
import { Empty, Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Pdoc, Tdoc, UiHints } from '../types/hydro';
import { alphabet } from '../utils/contest';

interface ProblemSubmitArgs {
  pdoc: Pdoc;
  tdoc?: Tdoc | null;
  langRange: Record<string, string>;
  uiHints?: UiHints;
}

export default function ProblemSubmit() {
  const args = usePageData().args as unknown as ProblemSubmitArgs;
  const { pdoc, tdoc, langRange = {}, uiHints } = args;
  const hints = uiHints?.problem;
  const buildUrl = useBuildUrl();
  const tid = tdoc?.docId;
  const pid = pdoc.pid || pdoc.docId;
  const languages = Object.entries(langRange);
  const [lang, setLang] = useState(() => hints?.defaultLang && langRange[hints.defaultLang]
    ? hints.defaultLang
    : (languages[0]?.[0] || ''));
  const [code, setCode] = useState('');
  const [fileName, setFileName] = useState('');
  const action = useMemo(() => buildUrl('problem_submit', { pid }, tid ? { tid } : {}), [buildUrl, pid, tid]);

  useDocumentTitle(`${t('Submit')} - ${pdoc.title}`);

  const contestIndex = tdoc?.pids?.indexOf(pdoc.docId) ?? -1;

  const onEditorKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const target = event.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const next = `${code.slice(0, start)}    ${code.slice(end)}`;
    setCode(next);
    requestAnimationFrame(() => {
      target.selectionStart = start + 4;
      target.selectionEnd = start + 4;
    });
  };

  if (!languages.length) {
    return <Empty>{t('No submission language available for this problem.')}</Empty>;
  }

  return (
    <div className="hx-page hx-submit-page">
      <section className="hx-card hx-submit-head">
        <div className="hx-submit-title-row">
          <div className="hx-submit-title">
            <span className="hx-problem-detail-index">
              {tdoc && contestIndex >= 0 ? alphabet(contestIndex) : `#${pid}`}
            </span>
            <div>
              <h1>{pdoc.title}</h1>
              <p>{t('Submit to Judge')}</p>
            </div>
          </div>
          <div className="hx-submit-head-actions">
            {tdoc ? (
              <Link to="contest_detail" params={{ tid }} className="hx-btn hx-btn--ghost hx-btn--sm">
                <TrophyIcon className="hx-icon-sm" />{tdoc.title}
              </Link>
            ) : null}
            <Link to="problem_detail" params={{ pid }} query={tid ? { tid } : undefined} className="hx-btn hx-btn--ghost hx-btn--sm">
              <FlagIcon className="hx-icon-sm" />{t('Back to problem')}
            </Link>
          </div>
        </div>
      </section>

      <div className="hx-submit-layout">
        <section className="hx-card hx-submit-card">
          <form method="post" action={action} encType="multipart/form-data" className="hx-submit-form">
            <div className="hx-submit-toolbar">
              <label className="hx-submit-lang">
                <span>{t('Language')}</span>
                <select className="hx-select hx-select--sm" name="lang" value={lang} onChange={(event) => setLang(event.target.value)}>
                  {languages.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <span className="hx-submit-hint">{t('Press Tab to indent')}</span>
              <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm">
                <SendIcon className="hx-icon-sm" />{t('Submit')}
              </button>
            </div>
            <textarea
              name="code"
              className="hx-submit-editor"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              onKeyDown={onEditorKeyDown}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              placeholder={'#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}'}
            />
            <div className="hx-submit-file">
              <label>
                <span>{t('Or upload a file:')}</span>
                <input
                  type="file"
                  name="file"
                  onChange={(event) => setFileName(event.target.files?.[0]?.name || '')}
                />
              </label>
              {fileName ? <Tag color="teal">{fileName}</Tag> : null}
            </div>
          </form>
        </section>

        <aside className="hx-submit-side">
          <section className="hx-card hx-problem-side-card">
            <h3 className="hx-block-title">{t('Information')}</h3>
            <div className="hx-info-row"><span>{t('Problem')}</span><b>{pdoc.pid || pdoc.docId}</b></div>
            {tdoc ? <div className="hx-info-row"><span>{t('Contest')}</span><b>{tdoc.title}</b></div> : null}
            <div className="hx-info-row"><span>{t('Language')}</span><b>{langRange[lang] || lang}</b></div>
            <div className="hx-info-row"><span>{t('Code Length')}</span><b>{code.length}</b></div>
          </section>
          {hints?.canViewDiscussion ? (
            <section className="hx-card hx-problem-side-card hx-side-nav">
              <Link to="discussion_node" params={{ type: 'problem', name: pdoc.docId }} className="hx-side-nav-link">
                <FlagIcon className="hx-icon-sm" />{t('Discussion')}
              </Link>
              {tdoc ? (
                <Link to="contest_problemlist" params={{ tid }} className="hx-side-nav-link">
                  <TrophyIcon className="hx-icon-sm" />{t('Problem List')}
                </Link>
              ) : null}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
