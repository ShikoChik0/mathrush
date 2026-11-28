import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, FileText } from 'lucide-react';
import { useAppPreferences } from '../i18n/AppPreferencesContext';

function LegalTopBar({ darkMode }: { darkMode: boolean }) {
  const { language, setLanguage, t } = useAppPreferences();
  return (
    <div className="flex items-center justify-between gap-2 mb-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-500 hover:text-indigo-400"
      >
        <ArrowLeft className="w-4 h-4" /> {t.legal.backToApp}
      </Link>
      <div
        className={`inline-flex rounded-xl border p-0.5 text-xs font-extrabold ${
          darkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => setLanguage('id')}
          className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
            language === 'id'
              ? 'bg-indigo-600 text-white'
              : darkMode
              ? 'text-slate-400 hover:text-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          ID
        </button>
        <button
          type="button"
          onClick={() => setLanguage('en')}
          className={`px-2.5 py-1 rounded-lg cursor-pointer transition ${
            language === 'en'
              ? 'bg-indigo-600 text-white'
              : darkMode
              ? 'text-slate-400 hover:text-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          EN
        </button>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  const { darkMode, t } = useAppPreferences();
  const bgCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-800';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200 shadow-sm';
  const headingCls = darkMode ? 'text-white' : 'text-slate-900';
  const bodyCls = darkMode ? 'text-slate-300' : 'text-slate-600';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`min-h-screen px-4 py-10 transition-colors ${bgCls}`}>
      <div className={`max-w-2xl mx-auto rounded-3xl border p-6 sm:p-10 ${cardCls}`}>
        <LegalTopBar darkMode={darkMode} />

        <div className="flex items-center gap-3 mb-4">
          <ShieldCheck className="w-7 h-7 text-indigo-500" />
          <h1 className={`text-2xl font-extrabold ${headingCls}`}>{t.legal.privacyTitle}</h1>
        </div>
        <p className={`text-xs mb-6 ${mutedCls}`}>{t.legal.lastUpdated}</p>

        <div className={`space-y-4 text-sm leading-relaxed ${bodyCls}`}>
          <p>{t.legal.privacyIntro}</p>
          <h2 className={`text-base font-bold pt-2 ${headingCls}`}>{t.legal.privacySec1Title}</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              <strong>{t.legal.privacySec1GuestTitle}</strong> {t.legal.privacySec1GuestBody}
            </li>
            <li>
              <strong>{t.legal.privacySec1GoogleTitle}</strong> {t.legal.privacySec1GoogleBody}
            </li>
          </ul>
          <h2 className={`text-base font-bold pt-2 ${headingCls}`}>{t.legal.privacySec2Title}</h2>
          <p>{t.legal.privacySec2Body}</p>
          <h2 className={`text-base font-bold pt-2 ${headingCls}`}>{t.legal.privacySec3Title}</h2>
          <p>
            {t.legal.privacySec3BodyBefore}
            <strong>{t.legal.privacySec3BodyPath}</strong>
            {t.legal.privacySec3BodyAfter}
          </p>
        </div>
      </div>
    </div>
  );
}

export function TermsOfServicePage() {
  const { darkMode, t } = useAppPreferences();
  const bgCls = darkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#F8FAFC] text-slate-800';
  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200 shadow-sm';
  const headingCls = darkMode ? 'text-white' : 'text-slate-900';
  const bodyCls = darkMode ? 'text-slate-300' : 'text-slate-600';
  const mutedCls = darkMode ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className={`min-h-screen px-4 py-10 transition-colors ${bgCls}`}>
      <div className={`max-w-2xl mx-auto rounded-3xl border p-6 sm:p-10 ${cardCls}`}>
        <LegalTopBar darkMode={darkMode} />

        <div className="flex items-center gap-3 mb-4">
          <FileText className="w-7 h-7 text-indigo-500" />
          <h1 className={`text-2xl font-extrabold ${headingCls}`}>{t.legal.termsTitle}</h1>
        </div>
        <p className={`text-xs mb-6 ${mutedCls}`}>{t.legal.lastUpdated}</p>

        <div className={`space-y-4 text-sm leading-relaxed ${bodyCls}`}>
          <h2 className={`text-base font-bold ${headingCls}`}>{t.legal.termsSec1Title}</h2>
          <p>{t.legal.termsSec1Body}</p>
          <h2 className={`text-base font-bold pt-2 ${headingCls}`}>{t.legal.termsSec2Title}</h2>
          <p>{t.legal.termsSec2Body}</p>
          <h2 className={`text-base font-bold pt-2 ${headingCls}`}>{t.legal.termsSec3Title}</h2>
          <p>{t.legal.termsSec3Body}</p>
        </div>
      </div>
    </div>
  );
}
