import { LoginIcon } from '../components/icons';
import { Link } from '../components/link';
import { usePageData } from '../context/page-data';
import { brandName } from '../globals';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';

interface LoginMethod {
  id: string;
  text: string;
}

interface LoginArgs {
  redirect?: string;
  builtInLogin?: boolean;
  loginMethods?: LoginMethod[];
}

export default function UserLogin() {
  const args = usePageData().args as unknown as LoginArgs;
  const {
    redirect = '', builtInLogin = true, loginMethods = [],
  } = args;
  const buildUrl = useBuildUrl();
  const legacyParams = new URLSearchParams({ ui: 'legacy' });
  if (redirect) legacyParams.set('redirect', redirect);
  const legacyLoginUrl = `${buildUrl('user_login')}?${legacyParams.toString()}`;
  useDocumentTitle(t('Login'));

  return (
    <div className="hx-auth-page">
      <div className="hx-auth-card">
        <div className="hx-auth-brand">
          <span className="hx-brand-dot" />
          <span>{brandName}</span>
        </div>
        <h1 className="hx-auth-title">{t('Login')}</h1>
        <p className="hx-auth-subtitle">{t('Welcome back, sign in to continue.')}</p>

        <form method="post" action={buildUrl('user_login')} className="hx-auth-form">
          <input type="hidden" name="redirect" value={redirect} />
          {builtInLogin ? (
            <>
              <label className="hx-field">
                <span>{t('Username')}</span>
                <input
                  name="uname"
                  type="text"
                  className="hx-input hx-input--lg"
                  autoComplete="username webauthn"
                  autoFocus
                  required
                />
              </label>
              <label className="hx-field">
                <span>{t('Password')}</span>
                <input name="password" type="password" className="hx-input hx-input--lg" autoComplete="current-password" required />
              </label>
              <div className="hx-auth-inline">
                <label className="hx-checkbox">
                  <input type="checkbox" name="rememberme" />
                  <span>{t('Remember me')}</span>
                </label>
                <Link to="user_lostpass" className="hx-auth-link">{t('Forgot password?')}</Link>
              </div>
              <details className="hx-auth-advanced">
                <summary>{t('Two Factor Authentication')}</summary>
                <label className="hx-field">
                  <span>{t('6-Digit Code')}</span>
                  <input name="tfa" type="text" className="hx-input" inputMode="numeric" autoComplete="one-time-code" />
                </label>
                <p>{t('Accounts using a security key should use the classic UI.')}</p>
              </details>
              <button type="submit" name="login_submit" className="hx-btn hx-btn--primary hx-btn--block hx-auth-submit">
                <LoginIcon className="hx-icon-sm" />{t('Login')}
              </button>
              <a href={legacyLoginUrl} className="hx-auth-webauthn">
                <LoginIcon className="hx-icon-sm" />{t('Use a security key')}
              </a>
            </>
          ) : (
            <p className="hx-auth-note">{t('Built-in login is disabled. Please use one of the login methods below.')}</p>
          )}

          {loginMethods.length ? (
            <div className="hx-auth-methods">
              <div className="hx-auth-divider"><span>{t('Or continue with')}</span></div>
              {loginMethods.map((method) => (
                <Link
                  key={method.id}
                  to="user_oauth"
                  params={{ type: method.id }}
                  query={{ redirect }}
                  className="hx-btn hx-btn--ghost hx-btn--block"
                >
                  {t(method.text)}
                </Link>
              ))}
            </div>
          ) : null}
        </form>

        <p className="hx-auth-footer">
          {t('No account?')}<Link to="user_register" className="hx-auth-link">{t('Sign Up')}</Link>
        </p>
      </div>
    </div>
  );
}
