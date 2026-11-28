import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export const AppPalette = {
  // Brand & Core Surfaces
  forestDark: '#14532D',
  forestPrimary: '#166534',
  forestMedium: '#15803D',
  forestSoft: '#DCFCE7',
  forestMuted: '#BBF7D0',

  // Semantic Status Colors
  info: '#0284C7',
  infoSoft: '#E0F2FE',
  shortage: '#DC2626',
  shortageSoft: '#FEE2E2',
  sufficient: '#16A34A',
  sufficientSoft: '#DCFCE7',
  surplus: '#0D9488',
  surplusSoft: '#CCFBF1',
  warning: '#D97706',
  warningSoft: '#FEF3C7',

  // Neutrals
  white: '#FFFFFF',
  slate50: '#F8FAFC',
  slate100: '#F1F5F9',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate500: '#64748B',
  slate700: '#334155',
  slate800: '#1E293B',
  slate900: '#0F172A',
  slate950: '#020617',
} as const;

export interface SemanticTokens {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  info: string;
  infoSoft: string;
  shortage: string;
  shortageSoft: string;
  sufficient: string;
  sufficientSoft: string;
  surplus: string;
  surplusSoft: string;
  warning: string;
  warningSoft: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  tableStickyBg: string;
  tableRowAltBg: string;
  tableSummaryBg: string;
  badgeShortageBg: string;
  badgeShortageBorder: string;
  badgeShortageText: string;
  badgeSufficientBg: string;
  badgeSufficientBorder: string;
  badgeSufficientText: string;
  badgeSurplusBg: string;
  badgeSurplusBorder: string;
  badgeSurplusText: string;
  badgeInfoBg: string;
  badgeInfoText: string;
  badgeWarningBg: string;
  badgeWarningText: string;
}

export const LightTokens: SemanticTokens = {
  background: AppPalette.slate50,
  surface: AppPalette.white,
  surfaceElevated: AppPalette.white,
  surfaceMuted: AppPalette.slate100,
  border: AppPalette.slate200,
  text: AppPalette.slate900,
  textSecondary: AppPalette.slate500,
  primary: AppPalette.forestPrimary,
  primarySoft: AppPalette.forestSoft,
  onPrimary: AppPalette.white,
  info: AppPalette.info,
  infoSoft: AppPalette.infoSoft,
  shortage: AppPalette.shortage,
  shortageSoft: AppPalette.shortageSoft,
  sufficient: AppPalette.sufficient,
  sufficientSoft: AppPalette.sufficientSoft,
  surplus: AppPalette.surplus,
  surplusSoft: AppPalette.surplusSoft,
  warning: AppPalette.warning,
  warningSoft: AppPalette.warningSoft,
  tableHeaderBg: AppPalette.forestDark,
  tableHeaderText: AppPalette.white,
  tableStickyBg: '#F8FAFC',
  tableRowAltBg: '#F9FAFB',
  tableSummaryBg: '#ECFDF5',
  badgeShortageBg: '#FEE2E2',
  badgeShortageBorder: '#FCA5A5',
  badgeShortageText: '#B91C1C',
  badgeSufficientBg: '#DCFCE7',
  badgeSufficientBorder: '#86EFAC',
  badgeSufficientText: '#15803D',
  badgeSurplusBg: '#CCFBF1',
  badgeSurplusBorder: '#5EEAD4',
  badgeSurplusText: '#0F766E',
  badgeInfoBg: '#E0F2FE',
  badgeInfoText: '#0369A1',
  badgeWarningBg: '#FEF3C7',
  badgeWarningText: '#B45309',
};

export const DarkTokens: SemanticTokens = {
  background: AppPalette.slate950,
  surface: AppPalette.slate900,
  surfaceElevated: AppPalette.slate800,
  surfaceMuted: AppPalette.slate800,
  border: '#334155',
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  primary: '#22C55E',
  primarySoft: '#14532D',
  onPrimary: '#052E16',
  info: '#38BDF8',
  infoSoft: '#0C4A6E',
  shortage: '#F87171',
  shortageSoft: '#991B1B',
  sufficient: '#4ADE80',
  sufficientSoft: '#166534',
  surplus: '#2DD4BF',
  surplusSoft: '#115E59',
  warning: '#FBBF24',
  warningSoft: '#92400E',
  tableHeaderBg: '#064E3B',
  tableHeaderText: '#F8FAFC',
  tableStickyBg: '#1E293B',
  tableRowAltBg: '#162032',
  tableSummaryBg: '#052E16',
  badgeShortageBg: '#991B1B',
  badgeShortageBorder: '#F87171',
  badgeShortageText: '#FFFFFF',
  badgeSufficientBg: '#166534',
  badgeSufficientBorder: '#4ADE80',
  badgeSufficientText: '#FFFFFF',
  badgeSurplusBg: '#115E59',
  badgeSurplusBorder: '#2DD4BF',
  badgeSurplusText: '#FFFFFF',
  badgeInfoBg: '#075985',
  badgeInfoText: '#E0F2FE',
  badgeWarningBg: '#92400E',
  badgeWarningText: '#FEF3C7',
};

export const LightPaperTheme: MD3Theme = {
  ...MD3LightTheme,
  roundness: 12,
  colors: {
    ...MD3LightTheme.colors,
    primary: AppPalette.forestPrimary,
    onPrimary: AppPalette.white,
    primaryContainer: AppPalette.forestSoft,
    onPrimaryContainer: AppPalette.forestDark,
    secondary: AppPalette.info,
    onSecondary: AppPalette.white,
    secondaryContainer: AppPalette.infoSoft,
    onSecondaryContainer: '#0C4A6E',
    background: LightTokens.background,
    surface: LightTokens.surface,
    surfaceVariant: LightTokens.surfaceMuted,
    onSurface: LightTokens.text,
    onSurfaceVariant: LightTokens.textSecondary,
    outline: LightTokens.border,
    error: AppPalette.shortage,
    errorContainer: AppPalette.shortageSoft,
  },
};

export const DarkPaperTheme: MD3Theme = {
  ...MD3DarkTheme,
  roundness: 12,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#22C55E',
    onPrimary: '#052E16',
    primaryContainer: '#14532D',
    onPrimaryContainer: '#DCFCE7',
    secondary: '#38BDF8',
    onSecondary: '#082F49',
    secondaryContainer: '#0C4A6E',
    onSecondaryContainer: '#E0F2FE',
    background: DarkTokens.background,
    surface: DarkTokens.surface,
    surfaceVariant: DarkTokens.surfaceMuted,
    onSurface: DarkTokens.text,
    onSurfaceVariant: DarkTokens.textSecondary,
    outline: DarkTokens.border,
    error: '#F87171',
    errorContainer: '#7F1D1D',
  },
};

export const CHART_COLORS = [
  '#166534',
  '#0284C7',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#2563EB',
  '#059669',
] as const;
