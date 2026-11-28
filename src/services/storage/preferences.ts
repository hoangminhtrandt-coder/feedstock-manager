import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_PREF_KEY = '@feedstock_theme_mode';
const LAST_USER_UID_KEY = '@feedstock_last_uid';

export type ThemePreference = 'system' | 'light' | 'dark';

export async function getThemePreference(): Promise<ThemePreference> {
  try {
    const val = await AsyncStorage.getItem(THEME_PREF_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') {
      return val;
    }
    return 'system';
  } catch {
    return 'system';
  }
}

export async function setThemePreference(mode: ThemePreference): Promise<void> {
  await AsyncStorage.setItem(THEME_PREF_KEY, mode);
}

export async function getLastSignedInUid(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_USER_UID_KEY);
  } catch {
    return null;
  }
}

export async function setLastSignedInUid(uid: string | null): Promise<void> {
  if (uid) {
    await AsyncStorage.setItem(LAST_USER_UID_KEY, uid);
  } else {
    await AsyncStorage.removeItem(LAST_USER_UID_KEY);
  }
}
