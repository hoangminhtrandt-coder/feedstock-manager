import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { useAppTheme } from '@/theme/ThemeProvider';
import { formatDateTimeVN } from '@/utils/date';

export function SyncStatusBanner() {
  const { syncStatus, triggerManualSync } = useAuthSession();
  const { tokens } = useAppTheme();

  if (syncStatus.isOnline && !syncStatus.isSyncing && syncStatus.pendingCount === 0 && syncStatus.failedCount === 0) {
    return null;
  }

  let bg = tokens.badgeInfoBg;
  let fg = tokens.badgeInfoText;
  let border = tokens.info;
  let icon: keyof typeof MaterialCommunityIcons.glyphMap = 'cloud-sync-outline';
  let title = 'Đang đồng bộ dữ liệu...';
  let subtitle = '';

  if (!syncStatus.isOnline) {
    bg = tokens.badgeWarningBg;
    fg = tokens.badgeWarningText;
    border = tokens.warning;
    icon = 'cloud-off-outline';
    title = 'Đang ngoại tuyến (Offline)';
    subtitle =
      syncStatus.pendingCount > 0
        ? `${syncStatus.pendingCount} thay đổi đang chờ mạng để đồng bộ`
        : 'Dữ liệu mới sẽ được lưu cục bộ trên máy';
  } else if (syncStatus.isSyncing) {
    bg = tokens.badgeInfoBg;
    fg = tokens.badgeInfoText;
    border = tokens.info;
    title = 'Đang đồng bộ lên Firebase...';
    subtitle = `${syncStatus.pendingCount} bản ghi đang xử lý`;
  } else if (syncStatus.failedCount > 0) {
    bg = tokens.badgeShortageBg;
    fg = tokens.badgeShortageText;
    border = tokens.badgeShortageBorder;
    icon = 'cloud-alert';
    title = `Có ${syncStatus.failedCount} mục đồng bộ lỗi`;
    subtitle = 'Chạm để thử đồng bộ lại ngay';
  } else if (syncStatus.pendingCount > 0) {
    bg = tokens.badgeWarningBg;
    fg = tokens.badgeWarningText;
    border = tokens.warning;
    icon = 'cloud-upload-outline';
    title = `${syncStatus.pendingCount} mục chờ đồng bộ`;
    subtitle = syncStatus.lastSyncedAt
      ? `Lần cuối: ${formatDateTimeVN(syncStatus.lastSyncedAt)} • Chạm để đồng bộ`
      : 'Chạm để đồng bộ ngay';
  }

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => void triggerManualSync()}
      style={[styles.banner, { backgroundColor: bg, borderColor: border }]}
    >
      {syncStatus.isSyncing ? (
        <ActivityIndicator size={18} color={fg} />
      ) : (
        <MaterialCommunityIcons name={icon} size={20} color={fg} />
      )}
      <View style={styles.textCol}>
        <Text style={[styles.title, { color: fg }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: fg }]}>{subtitle}</Text> : null}
      </View>
      {!syncStatus.isSyncing && syncStatus.isOnline ? (
        <MaterialCommunityIcons name="refresh" size={18} color={fg} />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    opacity: 0.9,
  },
});
