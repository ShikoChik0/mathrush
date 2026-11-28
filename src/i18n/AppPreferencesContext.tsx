import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { id, type TranslationDictionary } from './id';
import { en } from './en';
import { formatI18nTemplate, translateErrorMessage } from './errorMapper';
import {
  applyPreferencesToDom,
  loadStoredPreferences,
  pushPreferencesToCloud,
  reconcilePreferencesWithCloud,
  resolveDarkMode,
  resolveEffectiveLanguage,
  resolveSystemPrefersDark,
  saveUserPreferenceChange,
  subscribeSystemThemeChange,
  type AppLanguage,
  type AppTheme,
  type CloudPreferencesRecord,
} from '../services/preferencesService';

interface AppPreferencesContextValue {
  language: AppLanguage;
  theme: AppTheme;
  darkMode: boolean;
  t: TranslationDictionary;
  formatText: (template: string, vars?: Record<string, string | number>) => string;
  translateError: (rawMessage: string) => string;
  setLanguage: (lang: AppLanguage) => void;
  setTheme: (theme: AppTheme) => void;
  syncPreferencesFromProfile: (cloudProfile: CloudPreferencesRecord | null | undefined) => Promise<void>;
  refreshFromStorage: () => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

const initialStored = loadStoredPreferences();
const initialLang = resolveEffectiveLanguage(initialStored);
const initialSystemDark = resolveSystemPrefersDark();
applyPreferencesToDom(initialLang, resolveDarkMode(initialStored.theme, initialSystemDark));

export function AppPreferencesProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(() => initialLang);
  const [theme, setThemeState] = useState<AppTheme>(() => initialStored.theme);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => initialSystemDark);

  const darkMode = resolveDarkMode(theme, systemPrefersDark);
  const t = useMemo<TranslationDictionary>(() => (language === 'en' ? en : id), [language]);

  useEffect(() => {
    return subscribeSystemThemeChange((prefersDark) => {
      setSystemPrefersDark(prefersDark);
    });
  }, []);

  useEffect(() => {
    applyPreferencesToDom(language, darkMode);
    if (typeof document !== 'undefined') {
      document.title = t.htmlTitle;
    }
  }, [language, darkMode, t.htmlTitle]);

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    const saved = saveUserPreferenceChange({ language: nextLang });
    setLanguageState(saved.language);
    setThemeState(saved.theme);
    if (saved.stored.updatedAt) {
      void pushPreferencesToCloud(saved.language, saved.theme, saved.stored.updatedAt);
    }
  }, []);

  const setTheme = useCallback((nextTheme: AppTheme) => {
    const saved = saveUserPreferenceChange({ theme: nextTheme });
    setLanguageState(saved.language);
    setThemeState(saved.theme);
    if (saved.stored.updatedAt) {
      void pushPreferencesToCloud(saved.language, saved.theme, saved.stored.updatedAt);
    }
  }, []);

  const syncPreferencesFromProfile = useCallback(
    async (cloudProfile: CloudPreferencesRecord | null | undefined) => {
      const reconciled = await reconcilePreferencesWithCloud(cloudProfile);
      setLanguageState(reconciled.language);
      setThemeState(reconciled.theme);
    },
    []
  );

  const refreshFromStorage = useCallback(() => {
    const latest = loadStoredPreferences();
    setLanguageState(resolveEffectiveLanguage(latest));
    setThemeState(latest.theme);
  }, []);

  useEffect(() => {
    const handleSynced = () => refreshFromStorage();
    window.addEventListener('mathrush:preferences-updated', handleSynced);
    return () => window.removeEventListener('mathrush:preferences-updated', handleSynced);
  }, [refreshFromStorage]);

  const formatText = useCallback(
    (template: string, vars?: Record<string, string | number>) => formatI18nTemplate(template, vars),
    []
  );

  const translateError = useCallback(
    (rawMessage: string) => translateErrorMessage(rawMessage, language),
    [language]
  );

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      language,
      theme,
      darkMode,
      t,
      formatText,
      translateError,
      setLanguage,
      setTheme,
      syncPreferencesFromProfile,
      refreshFromStorage,
    }),
    [
      language,
      theme,
      darkMode,
      t,
      formatText,
      translateError,
      setLanguage,
      setTheme,
      syncPreferencesFromProfile,
      refreshFromStorage,
    ]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error('useAppPreferences must be used within AppPreferencesProvider');
  }
  return ctx;
}
