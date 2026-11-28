import { Link } from 'react-router-dom';
import { useAppPreferences } from '../i18n/AppPreferencesContext';
import { hapticNav } from '../services/hapticService';

export function ProfileFooter() {
  const { darkMode, t } = useAppPreferences();

  const borderCls = darkMode ? 'border-slate-800/90' : 'border-slate-200/90';
  const textCls = darkMode ? 'text-slate-400' : 'text-slate-600';
  const linkCls = darkMode
    ? 'text-slate-300 hover:text-indigo-400 underline-offset-4 hover:underline transition-colors'
    : 'text-slate-700 hover:text-indigo-600 underline-offset-4 hover:underline transition-colors';
  const dotCls = darkMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <footer
      data-testid="profile-footer"
      className={`mt-2 pt-5 pb-3 border-t text-center text-xs space-y-2 ${borderCls} ${textCls}`}
    >
      <p className="font-medium leading-relaxed">
        {t.profile.footer.builtByPrefix}{' '}
        <a
          href="https://github.com/shikochik0"
          target="_blank"
          rel="noopener noreferrer"
          onClick={hapticNav}
          className={`font-bold py-0.5 ${linkCls}`}
        >
          nekos
        </a>{' '}
        <span aria-hidden="true" className={dotCls}>
          ·
        </span>{' '}
        <a
          href="https://nekos.my.id"
          target="_blank"
          rel="noopener noreferrer"
          onClick={hapticNav}
          className={`font-bold py-0.5 ${linkCls}`}
        >
          nekos dev
        </a>
      </p>

      <nav aria-label={t.profile.footer.linksNavAria}>
        <ul className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <li>
            <a
              href="https://github.com/shikochik0/mathrush"
              target="_blank"
              rel="noopener noreferrer"
              onClick={hapticNav}
              className={`inline-flex items-center min-h-6 px-1 ${linkCls}`}
            >
              {t.profile.footer.githubLabel}
            </a>
          </li>
          <li aria-hidden="true" className={dotCls}>
            ·
          </li>
          <li>
            <a
              href="https://github.com/shikochik0/mathrush/issues/new"
              target="_blank"
              rel="noopener noreferrer"
              onClick={hapticNav}
              className={`inline-flex items-center min-h-6 px-1 ${linkCls}`}
            >
              {t.profile.footer.reportBugLabel}
            </a>
          </li>
          <li aria-hidden="true" className={dotCls}>
            ·
          </li>
          <li>
            <a
              href="https://buymeacoffee.com/shikochikom"
              target="_blank"
              rel="noopener noreferrer"
              onClick={hapticNav}
              className={`inline-flex items-center min-h-6 px-1 ${linkCls}`}
            >
              {t.profile.footer.supportLabel}
            </a>
          </li>
          <li aria-hidden="true" className={dotCls}>
            ·
          </li>
          <li>
            <Link
              to="/privacy"
              onClick={hapticNav}
              className={`inline-flex items-center min-h-6 px-1 ${linkCls}`}
            >
              {t.profile.footer.privacyLabel}
            </Link>
          </li>
          <li aria-hidden="true" className={dotCls}>
            ·
          </li>
          <li>
            <Link
              to="/terms"
              onClick={hapticNav}
              className={`inline-flex items-center min-h-6 px-1 ${linkCls}`}
            >
              {t.profile.footer.termsLabel}
            </Link>
          </li>
        </ul>
      </nav>
    </footer>
  );
}
