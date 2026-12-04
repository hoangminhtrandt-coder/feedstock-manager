import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform, useColorScheme } from 'react-native';
import { PaperProvider, type MD3Theme } from 'react-native-paper';
import {
  getThemePreference,
  setThemePreference,
  type ThemePreference,
} from '@/services/storage/preferences';
import {
  DarkPaperTheme,
  DarkTokens,
  LightPaperTheme,
  LightTokens,
  type SemanticTokens,
} from '@/theme';

interface AppThemeContextValue {
  preference: ThemePreference;
  isDark: boolean;
  paperTheme: MD3Theme;
  tokens: SemanticTokens;
  setPreference: (pref: ThemePreference) => Promise<void>;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPrefState] = useState<ThemePreference>('system');

  useEffect(() => {
    void getThemePreference().then(setPrefState);
  }, []);

  const setPreference = useCallback(async (pref: ThemePreference) => {
    setPrefState(pref);
    await setThemePreference(pref);
  }, []);

  const isDark =
    preference === 'dark' || (preference === 'system' && systemScheme === 'dark');

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return;
    }

    const activeTokens = isDark ? DarkTokens : LightTokens;
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    document.documentElement.style.backgroundColor = activeTokens.background;
    document.body.style.backgroundColor = activeTokens.background;
    document.body.style.color = activeTokens.text;

    const styleId = 'feedstock-desktop-theme-css';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    const thumb = isDark ? 'rgba(148, 163, 184, 0.36)' : 'rgba(100, 116, 139, 0.36)';
    const thumbHover = isDark ? 'rgba(148, 163, 184, 0.6)' : 'rgba(100, 116, 139, 0.58)';
    const track = isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(226, 232, 240, 0.6)';

    styleEl.textContent = `
      html, body, #root {
        background-color: ${activeTokens.background};
        font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      input:focus, textarea:focus, select:focus {
        outline: none !important;
      }
      ::-webkit-scrollbar {
        width: 8px;
        height: 8px;
      }
      ::-webkit-scrollbar-track {
        background: ${track};
        border-radius: 999px;
      }
      ::-webkit-scrollbar-thumb {
        background: ${thumb};
        border-radius: 999px;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: ${thumbHover};
      }
    `;
  }, [isDark]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      preference,
      isDark,
      paperTheme: isDark ? DarkPaperTheme : LightPaperTheme,
      tokens: isDark ? DarkTokens : LightTokens,
      setPreference,
    }),
    [preference, isDark, setPreference]
  );

  return (
    <AppThemeContext.Provider value={value}>
      <PaperProvider theme={value.paperTheme}>{children}</PaperProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return ctx;
}
