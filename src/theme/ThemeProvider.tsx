import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';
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
