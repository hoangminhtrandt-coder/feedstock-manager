import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, Divider, SegmentedButtons, Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useAuthSession } from '@/features/authentication/AuthContext';
import type { ThemePreference } from '@/services/storage/preferences';
import { useAppTheme } from '@/theme/ThemeProvider';
import { formatDateTimeVN } from '@/utils/date';

export default function AccountScreen() {
  const router = useRouter();
  const { user, syncStatus, triggerManualSync, signOut } = useAuthSession();
  const { tokens, preference, setPreference } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const initials = (user?.displayName ?? 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSyncPress = async () => {
    setSyncingNow(true);
    try {
      const result = await triggerManualSync();
      if (!result.isOnline) {
        setSnackMsg('Thiết bị đang ngoại tuyến. Sẽ tự đồng bộ khi có Internet.');
      } else if (result.failedCount > 0) {
        setSnackMsg(`Còn ${result.failedCount} mục đồng bộ lỗi. Kiểm tra chi tiết hàng đợi.`);
      } else {
        setSnackMsg('Đã đồng bộ dữ liệu lên Firebase thành công.');
      }
    } finally {
      setSyncingNow(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
          },
        ]}
      >
      {/* Profile Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.surface, borderColor: tokens.border },
        ]}
      >
        <View style={styles.profileRow}>
          {user?.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatarFallback, { backgroundColor: tokens.heroBg }]}>
              <Text style={[styles.avatarInitials, { color: tokens.heroText }]}>{initials}</Text>
            </View>
          )}
          <View style={styles.profileInfo}>
            <Text style={[styles.name, { color: tokens.text }]}>
              {user?.displayName ?? 'Người dùng'}
            </Text>
            <Text style={[styles.email, { color: tokens.textSecondary }]}>
              {user?.email ?? ''}
            </Text>
            <View style={[styles.uidBadge, { backgroundColor: tokens.surfaceMuted }]}>
              <Text style={[styles.uidText, { color: tokens.textSecondary }]} numberOfLines={1}>
                UID: {user?.uid ?? '-'}
              </Text>
            </View>
          </View>
        </View>
        <Text style={[styles.isolationNote, { color: tokens.textSecondary }]}>
          Dữ liệu được cô lập hoàn toàn theo tài khoản Google cá nhân trên Firebase &amp; SQLite cục bộ.
        </Text>
      </View>

      {/* Sync Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.surface, borderColor: tokens.border },
        ]}
      >
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: tokens.text }]}>
            Trạng thái đồng bộ Firebase
          </Text>
          <View
            style={[
              styles.onlinePill,
              {
                backgroundColor: syncStatus.isOnline
                  ? tokens.badgeSufficientBg
                  : tokens.badgeWarningBg,
              },
            ]}
          >
            <Text
              style={{
                color: syncStatus.isOnline
                  ? tokens.badgeSufficientText
                  : tokens.badgeWarningText,
                fontSize: 12,
                fontWeight: '700',
              }}
            >
              {syncStatus.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
            </Text>
          </View>
        </View>

        <View style={styles.syncStats}>
          <SyncMetric label="Chờ đồng bộ" value={syncStatus.pendingCount} color={tokens.warning} />
          <SyncMetric label="Đồng bộ lỗi" value={syncStatus.failedCount} color={tokens.shortage} />
          <SyncMetric label="Đã đồng bộ" value={syncStatus.syncedCount} color={tokens.sufficient} />
        </View>

        <Text style={[styles.lastSynced, { color: tokens.textSecondary }]}>
          Đồng bộ gần nhất:{' '}
          {syncStatus.lastSyncedAt ? formatDateTimeVN(syncStatus.lastSyncedAt) : 'Chưa có'}
        </Text>

        <View style={styles.syncActions}>
          <Button
            mode="contained"
            icon="cloud-sync-outline"
            loading={syncingNow || syncStatus.isSyncing}
            disabled={syncingNow || syncStatus.isSyncing}
            onPress={() => void handleSyncPress()}
            style={{ flex: 1 }}
          >
            Đồng bộ ngay
          </Button>
          <Button
            mode="outlined"
            onPress={() => router.push('/settings/sync')}
          >
            Chi tiết hàng đợi
          </Button>
        </View>
      </View>

      {/* Theme Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.surface, borderColor: tokens.border },
        ]}
      >
        <Text style={[styles.cardTitle, { color: tokens.text, marginBottom: 10 }]}>
          Giao diện hiển thị
        </Text>
        <SegmentedButtons
          value={preference}
          onValueChange={(val) => void setPreference(val as ThemePreference)}
          buttons={[
            { value: 'system', label: 'Hệ thống' },
            { value: 'light', label: 'Sáng' },
            { value: 'dark', label: 'Tối' },
          ]}
        />
      </View>

      {/* Quick Shortcuts */}
      <View
        style={[
          styles.card,
          { backgroundColor: tokens.surface, borderColor: tokens.border, paddingVertical: 6 },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.push('/receipts/history')}
          style={styles.menuItem}
        >
          <MaterialCommunityIcons name="history" size={22} color={tokens.primary} />
          <Text style={[styles.menuText, { color: tokens.text }]}>
            Lịch sử tất cả giao dịch nhập
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={20} color={tokens.textSecondary} />
        </TouchableOpacity>
        <Divider />
        <TouchableOpacity
          onPress={() => router.push('/settings/sync')}
          style={styles.menuItem}
        >
          <MaterialCommunityIcons name="database-sync-outline" size={22} color={tokens.info} />
          <Text style={[styles.menuText, { color: tokens.text }]}>
            Nhật ký hàng đợi SQLite
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={20} color={tokens.textSecondary} />
        </TouchableOpacity>
      </View>

        <Button
          mode="outlined"
          icon="logout"
          textColor={tokens.shortage}
          style={[styles.logoutBtn, { borderColor: tokens.shortage }]}
          onPress={() => setConfirmSignOut(true)}
        >
          Đăng xuất an toàn
        </Button>
      </ScrollView>

      <ConfirmDialog
        visible={confirmSignOut}
        title="Đăng xuất tài khoản"
        message={
          syncStatus.pendingCount > 0
            ? `Hiện còn ${syncStatus.pendingCount} thay đổi chưa đồng bộ lên Firebase. Dữ liệu cục bộ trên máy vẫn được giữ nguyên cho tài khoản này. Bạn vẫn muốn đăng xuất?`
            : 'Bạn có chắc chắn muốn đăng xuất khỏi FeedStock Manager?'
        }
        destructive
        confirmLabel="Đăng xuất"
        onDismiss={() => setConfirmSignOut(false)}
        onConfirm={async () => {
          setConfirmSignOut(false);
          await signOut();
        }}
      />

      <Snackbar visible={Boolean(snackMsg)} onDismiss={() => setSnackMsg(null)} duration={3000}>
        {snackMsg}
      </Snackbar>
    </View>
  );
}

function SyncMetric({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  const { tokens } = useAppTheme();
  return (
    <View style={styles.metricBox}>
      <Text style={[styles.metricVal, { color }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: tokens.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  avatarFallback: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
  },
  email: {
    fontSize: 13,
    marginTop: 2,
  },
  uidBadge: {
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  uidText: {
    fontSize: 11,
    fontWeight: '600',
  },
  isolationNote: {
    fontSize: 12,
    marginTop: 12,
    lineHeight: 17,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  onlinePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  syncStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  metricBox: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 20,
    fontWeight: '800',
  },
  metricLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  lastSynced: {
    fontSize: 12,
    marginBottom: 12,
  },
  syncActions: {
    flexDirection: 'row',
    gap: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  menuText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  logoutBtn: {
    borderRadius: 12,
    marginTop: 4,
  },
});
