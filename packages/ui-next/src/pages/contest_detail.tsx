import { ContestShell } from '../components/contest/contest-shell';
import { DownloadIcon } from '../components/icons';
import { Link } from '../components/link';
import { Markdown } from '../components/markdown';
import { Empty } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { Tdoc, Tsdoc, UiHints, UserDoc } from '../types/hydro';
import { isRootUser } from '../utils/user';

interface ContestDetailArgs {
  tdoc: Tdoc;
  tsdoc?: Tsdoc | null;
  udict?: Record<string, UserDoc>;
  files?: { name: string }[];
  urlForFile?: (name: string) => string;
  uiHints?: UiHints;
}

export default function ContestDetail() {
  const args = usePageData().args as unknown as ContestDetailArgs;
  const { tdoc, tsdoc, uiHints, udict = {}, files = [] } = args;
  const hints = uiHints?.contest;
  useDocumentTitle(tdoc.title);

  return (
    <ContestShell
      tdoc={tdoc}
      tsdoc={tsdoc}
      hints={hints}
      active="desc"
      stats={{ attend: tdoc.attend, problems: tdoc.pids?.length }}
      ownerName={udict[tdoc.owner]?.displayName || udict[tdoc.owner]?.uname}
      ownerIsRoot={isRootUser(udict[tdoc.owner])}
    >
      <div className="hx-prose">
        {hints?.isOngoing ? (
          <blockquote className="hx-blockquote hx-blockquote--warn">
            <p>{t('We will check code similarity after this contest.')}</p>
          </blockquote>
        ) : null}
        {tdoc.duration ? (
          <blockquote className="hx-blockquote hx-blockquote--note">
            <p>{t('The contest is a flexible time contest. You need to complete the contest within a specified time after you attended.')}</p>
          </blockquote>
        ) : null}
        {tdoc.content ? (
          <Markdown>{tdoc.content}</Markdown>
        ) : (
          <Empty>{t('No description')}</Empty>
        )}
      </div>
      {files.length ? (
        <div className="hx-detail-files">
          <h3>{t('Materials')}</h3>
          <ul className="hx-file-list">
            {files.map((file) => (
              <li key={file.name}>
                <Link href={args.urlForFile?.(file.name) || '#'} className="hx-file-link">
                  <DownloadIcon className="hx-icon-sm" />
                  {file.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </ContestShell>
  );
}
