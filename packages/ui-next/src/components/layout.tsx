import { useEffect, useMemo, useRef, useState } from 'react';
import { usePageData, useUserContext } from '../context/page-data';
import { brandName } from '../globals';
import { useBuildUrl } from '../hooks/use-build-url';
import { t } from '../i18n';
import { rootUserClass } from '../utils/user';
import {
  BellIcon, BookIcon, ChevronLeftIcon, DiscussionIcon, FileIcon, FlagIcon, HomeIcon,
  LoginIcon, MenuIcon, MessageIcon, SettingsIcon, TrophyIcon, UserIcon,
} from './icons';
import { Link } from './link';
import { Avatar } from './ui';
import { UserName } from './user-name';

interface NavItem {
  key: string;
  route: string;
  label: string;
  icon: React.FC<React.SVGProps<SVGSVGElement>>;
  match: (pageName: string, template: string) => boolean;
}

const NAV: NavItem[] = [
  {
    key: 'home',
    route: 'homepage',
    label: t('Home'),
    icon: HomeIcon,
    match: (name, template) => name === 'homepage' || template === 'home_domain.html',
  },
  {
    key: 'problems',
    route: 'problem_main',
    label: t('Problems'),
    icon: BookIcon,
    match: (name, template) => name.startsWith('problem_') || template.startsWith('problem_'),
  },
  {
    key: 'contests',
    route: 'contest_main',
    label: t('Contests'),
    icon: TrophyIcon,
    match: (name, template) => name.startsWith('contest_') || template.startsWith('contest_'),
  },
  {
    key: 'records',
    route: 'record_main',
    label: t('Records'),
    icon: FlagIcon,
    match: (name, template) => name.startsWith('record_') || template.startsWith('record_'),
  },
  {
    key: 'tickets',
    route: 'ticket_main',
    label: '工单列表',
    icon: FileIcon,
    match: (name, template) => name.startsWith('ticket_') || template.startsWith('ticket_'),
  },
  {
    key: 'discussions',
    route: 'discussion_main',
    label: '讨论区',
    icon: DiscussionIcon,
    match: (name, template) => name.startsWith('discussion_') || template.startsWith('discussion_'),
  },
  {
    key: 'articles',
    route: 'article_main',
    label: '专栏文章',
    icon: FileIcon,
    match: (name, template) => name.startsWith('article_') || template.startsWith('article_'),
  },
];

const COLLAPSE_KEY = 'ui-next/sidebar-collapsed';

export default function DefaultLayout({ children }: React.PropsWithChildren) {
  const { name, template, url, args } = usePageData();
  const user = useUserContext() as any;
  const buildUrl = useBuildUrl();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const queue = args.UiContext?.reviewQueue;
  const queueRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = queueRef.current;
    if (!menu) return undefined;
    menu.open = false;
    const dismiss = (event: MouseEvent) => {
      if (!menu.open || !(event.target instanceof Element)) return;
      if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (menu.open && event.key === 'Escape') {
        menu.open = false;
        menu.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('click', dismiss, true);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('click', dismiss, true);
      document.removeEventListener('keydown', escape);
    };
  }, [url, queue]);

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [collapsed]);

  const active = useMemo(() => NAV.find((item) => item.match(name || '', template || ''))?.key, [name, template]);
  const legacyHref = useMemo(() => {
    try {
      const target = new URL(url || (window.location.pathname + window.location.search), window.location.origin);
      target.searchParams.set('ui', 'legacy');
      return `${target.pathname}${target.search}`;
    } catch {
      return '#';
    }
  }, [url]);
  const loggedIn = !!user?._id;
  const displayName = user?.displayName || user?.uname || '';
  const ticketUnread = Number((args as any)?.UiContext?.ticketUnread) || 0;

  return (
    <div className="hx-app">
      <header className="hx-topbar">
        <button
          type="button"
          className="hx-icon-btn hx-topbar-menu"
          onClick={() => setMobileOpen((value) => !value)}
          aria-label="menu"
        >
          <MenuIcon />
        </button>
        <Link to="homepage" className="hx-brand">
          <span className="hx-brand-mark" />
          <span>{brandName}</span>
        </Link>
        <div className="hx-topbar-right">
          {loggedIn ? (
            <>
              {queue && (
                <details ref={queueRef} className="hx-review-queue">
                  <summary className="hx-top-link hx-top-bell" title="管理待办" aria-label="管理待办">
                    <FileIcon className="hx-top-link-icon" />
                    {!!(queue.tickets + queue.articles + queue.solutions) && (
                      <span className="hx-top-badge">{queue.tickets + queue.articles + queue.solutions}</span>
                    )}
                  </summary>
                  <nav className="hx-card">
                    <Link to="ticket_main" query={{ status: 'general:pending,contest:applying,contest:waiting' }}>待处理工单 <b>{queue.tickets}</b></Link>
                    <Link to="article_main" query={{ view: 'review', category: '题解' }}>题解审核 <b>{queue.solutions}</b></Link>
                    <Link to="article_main" query={{ view: 'review', category: 'other' }}>专栏审核 <b>{queue.articles}</b></Link>
                  </nav>
                </details>
              )}
              <Link
                to="ticket_notifications"
                className={`hx-top-link hx-top-bell${ticketUnread > 0 ? ' has-unread' : ''}`}
                title="通知"
                aria-label={`通知${ticketUnread > 0 ? `，${ticketUnread} 条未读` : ''}`}
              >
                <BellIcon className="hx-top-link-icon" />
                {ticketUnread > 0 ? (
                  <span className="hx-top-badge">{ticketUnread > 99 ? '99+' : ticketUnread}</span>
                ) : null}
              </Link>
              <Link to="home_messages" className="hx-top-link" title={t('Messages')}>
                <MessageIcon className="hx-top-link-icon" />消息
              </Link>
              <Link to="user_detail" params={{ uid: user._id }} className={`hx-top-user${rootUserClass(user)}`}>
                <UserName user={user}>{displayName}</UserName>
              </Link>
              <Link to="user_detail" params={{ uid: user._id }} className="hx-top-avatar" title={t('My Profile')}>
                <Avatar user={user} size={34} />
              </Link>
              <form method="post" action={buildUrl('user_logout')} className="hx-inline-form">
                <button type="submit" className="hx-top-link hx-top-logout">{t('Logout')}</button>
              </form>
            </>
          ) : (
            <>
              <Link to="user_login" className="hx-top-link">
                <LoginIcon className="hx-top-link-icon" />
                {t('Login')}
              </Link>
              <Link to="user_register" className="hx-btn hx-btn--primary hx-btn--sm">{t('Sign Up')}</Link>
            </>
          )}
        </div>
      </header>

      <div className={`hx-layout${mobileOpen ? ' is-mobile-open' : ''}`}>
        <aside className={`hx-sidebar${collapsed ? ' is-collapsed' : ''}`}>
          <button
            type="button"
            className="hx-sb-toggle"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? '展开侧栏' : '收起侧栏'}
          >
            <ChevronLeftIcon />
          </button>
          <nav className="hx-sidebar-nav">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.key}
                  to={item.route}
                  className={`hx-sidebar-link${active === item.key ? ' is-active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                  title={item.label}
                >
                  <Icon className="hx-sidebar-icon" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="hx-sidebar-bottom">
            {args.uiHints?.canManageUsers ? (
              <a
                href={buildUrl('manage_user_priv')}
                className={`hx-sidebar-link${name === 'manage_user_priv' ? ' is-active' : ''}`}
                title={t('User Management')}
              >
                <SettingsIcon className="hx-sidebar-icon" />
                <span>{t('User Management')}</span>
              </a>
            ) : null}
            {loggedIn ? (
              <Link to="user_detail" params={{ uid: user._id }} className="hx-sidebar-link" title={t('My Profile')}>
                <UserIcon className="hx-sidebar-icon" />
                <span>{t('My Profile')}</span>
              </Link>
            ) : null}
          </div>
        </aside>

        <main className="hx-main">
          {children}
          <footer className="hx-footer">
            <span className="hx-footer-copy">
              Powered by <a href="https://hydro.js.org" target="_blank" rel="noreferrer">Hydro</a>, Modified by {brandName}
            </span>
            {!template?.startsWith('article_') && <a href={legacyHref}>{t('Open classic UI')}</a>}
          </footer>
        </main>
      </div>
    </div>
  );
}
