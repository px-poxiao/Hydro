import { useMemo, useState } from 'react';
import { SearchIcon, SettingsIcon } from '../components/icons';
import { Link } from '../components/link';
import { Empty, Tag } from '../components/ui';
import { usePageData } from '../context/page-data';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';
import type { UserDoc } from '../types/hydro';

interface ManageUserPrivArgs {
  udocs: UserDoc[];
  defaultPriv: number;
  Priv: Record<string, number>;
}

export default function ManageUserPriv() {
  const args = usePageData().args as unknown as ManageUserPrivArgs;
  const { udocs = [], defaultPriv = 0, Priv = {} } = args;
  const buildUrl = useBuildUrl();
  const action = buildUrl('manage_user_priv');
  const [keyword, setKeyword] = useState('');
  const [activeUid, setActiveUid] = useState<number | null>(null);
  const [selectedPriv, setSelectedPriv] = useState(0);
  const privileges = Object.entries(Priv);

  useDocumentTitle(t('User Management'));

  const filtered = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    if (!query) return udocs;
    return udocs.filter((udoc) => `${udoc._id}`.includes(query)
      || `${udoc.uname || ''}`.toLowerCase().includes(query)
      || `${udoc.displayName || ''}`.toLowerCase().includes(query));
  }, [udocs, keyword]);

  const openEditor = (udoc: UserDoc) => {
    setActiveUid(udoc._id);
    setSelectedPriv(Number(udoc.priv) || 0);
  };

  const togglePriv = (value: number, checked: boolean) => {
    setSelectedPriv((current) => (checked ? (current | value) : (current & ~value)));
  };

  const activeUser = udocs.find((udoc) => udoc._id === activeUid);

  return (
    <div className="hx-page hx-user-manage-page">
      <section className="hx-card hx-user-manage-head">
        <div>
          <h1 className="hx-page-title"><SettingsIcon className="hx-page-title-icon" />{t('User Management')}</h1>
          <p className="hx-page-subtitle">{t('{0} users', filtered.length)} · {t('Default privilege')}: <code>{defaultPriv}</code></p>
        </div>
        <label className="hx-search hx-search--sm">
          <SearchIcon className="hx-search-icon" />
          <input type="search" value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={t('Search UID or username...')} />
        </label>
      </section>

      {activeUser ? (
        <section className="hx-card hx-user-priv-editor">
          <div className="hx-user-priv-editor-head">
            <div>
              <h3 className="hx-block-title">{t('Set Privilege')}: {activeUser.uname}</h3>
              <p className="hx-muted">UID {activeUser._id} · {t('Current value')}: {activeUser.priv ?? 0}</p>
            </div>
            <button type="button" className="hx-link-btn" onClick={() => setActiveUid(null)}>{t('Close')}</button>
          </div>
          <div className="hx-user-priv-grid">
            {privileges.map(([name, value]) => (
              <label key={name} className="hx-checkbox hx-user-priv-item">
                <input
                  type="checkbox"
                  checked={(selectedPriv & value) === value}
                  onChange={(event) => togglePriv(value, event.target.checked)}
                  disabled={Number(activeUser.priv) === -1}
                />
                <span>{t(name)} <code>{value}</code></span>
              </label>
            ))}
          </div>
          <div className="hx-user-priv-actions">
            <form method="post" action={action}>
              <input type="hidden" name="uid" value={activeUser._id} />
              <input type="hidden" name="priv" value={selectedPriv} />
              <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm" disabled={Number(activeUser.priv) === -1}>{t('Save')}</button>
            </form>
            <form method="post" action={action}>
              <input type="hidden" name="uid" value={activeUser._id} />
              <input type="hidden" name="priv" value={0} />
              <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">{t('Ban')}</button>
            </form>
            <form method="post" action={action}>
              <input type="hidden" name="uid" value={activeUser._id} />
              <input type="hidden" name="priv" value={defaultPriv} />
              <button type="submit" className="hx-btn hx-btn--ghost hx-btn--sm">{t('Restore default')}</button>
            </form>
          </div>
        </section>
      ) : null}

      <section className="hx-card hx-user-manage-list">
        {!filtered.length ? <Empty>{t('No users found.')}</Empty> : (
          <div className="hx-table-scroll">
            <table className="hx-table">
              <thead>
                <tr>
                  <th style={{ width: 90 }}>{t('User ID')}</th>
                  <th>{t('Username')}</th>
                  <th style={{ width: 120 }}>{t('Privilege')}</th>
                  <th style={{ width: 130 }}>{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((udoc) => (
                  <tr key={udoc._id}>
                    <td>{udoc._id}</td>
                    <td>
                      <Link to="user_detail" params={{ uid: udoc._id }} className="hx-user-manage-name">
                        {udoc.displayName || udoc.uname || `#${udoc._id}`}
                      </Link>
                      {Number(udoc.priv) === 0 ? <Tag color="red">{t('Banned')}</Tag> : null}
                    </td>
                    <td><code>{udoc.priv ?? 0}</code></td>
                    <td>
                      <button type="button" className="hx-btn hx-btn--ghost hx-btn--xs" onClick={() => openEditor(udoc)}>
                        {t('Edit')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
