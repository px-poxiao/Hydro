import { SendIcon } from '../components/icons';
import { Link } from '../components/link';
import { serverName } from '../globals';
import { useBuildUrl } from '../hooks/use-build-url';
import { useDocumentTitle } from '../hooks/use-document-title';
import { t } from '../i18n';

export default function UserRegister() {
  const buildUrl = useBuildUrl();
  useDocumentTitle(t('Sign Up'));

  return (
    <div className="hx-auth-page">
      <div className="hx-auth-card">
        <div className="hx-auth-brand">
          <span className="hx-brand-dot" />
          <span>{serverName}</span>
        </div>
        <h1 className="hx-auth-title">{t('Sign Up')}</h1>
        <p className="hx-auth-subtitle">{t('Create an account with your email address.')}</p>

        <form method="post" action={buildUrl('user_register')} className="hx-auth-form">
          <label className="hx-field">
            <span>{t('Email')}</span>
            <input
              name="mail"
              type="email"
              className="hx-input hx-input--lg"
              autoComplete="email"
              autoFocus
              required
            />
          </label>
          <p className="hx-auth-note">{t('We will send a verification email to this address.')}</p>
          <button type="submit" className="hx-btn hx-btn--primary hx-btn--block hx-auth-submit">
            <SendIcon className="hx-icon-sm" />{t('Send Verification Email')}
          </button>
        </form>

        <p className="hx-auth-footer">
          {t('Already have an account?')}<Link to="user_login" className="hx-auth-link">{t('Login')}</Link>
        </p>
      </div>
    </div>
  );
}
