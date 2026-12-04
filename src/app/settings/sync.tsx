import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { SyncBadge } from '@/components/common/StatusBadge';
import { listSyncQueueLocal } from '@/database/sqlite/repositories';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { SyncQueueItem } from '@/types';
import { formatDateTimeVN } from '@/utils/date';

const ENTITY_LABELS: Record<SyncQueueItem['entityType'], string> = {
  profile: 'Hồ sơ người dùng',
  ingredient: 'Nguyên liệu',
  proposal: 'Phiếu đề xuất',
  receipt: 'Giao dịch nhập',
};

export default function SyncQueueScreen() {
  const { user, syncStatus, triggerManualSync, dataRevision } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<SyncQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadQueue = useCallback(async () => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    try {
      const list = await listSyncQueueLocal(user.uid);
      setItems(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue, dataRevision, syncStatus.pendingCount, syncStatus.failedCount]);

  if (loading) {
    return <LoadingState message="Đang kiểm tra hàng đợi SQLite..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: Math.max(32, insets.bottom + 20),
          },
        ]}
        ListHeaderComponent={
          <View
            style={[
              styles.summaryCard,
              { backgroundColor: tokens.surface, borderColor: tokens.border },
            ]}
          >
            <Text style={[styles.title, { color: tokens.text }]}>
              Hàng đợi đồng bộ cục bộ (SQLite)
            </Text>
            <Text style={[styles.sub, { color: tokens.textSecondary }]}>
              Trạng thái mạng: {syncStatus.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'} • Chờ:{' '}
              {syncStatus.pendingCount} • Lỗi: {syncStatus.failedCount}
            </Text>
            <Text style={[styles.sub, { color: tokens.textSecondary }]}>
              Đồng bộ thành công gần nhất:{' '}
              {syncStatus.lastSyncedAt ? formatDateTimeVN(syncStatus.lastSyncedAt) : 'Chưa có'}
            </Text>

            <Button
              mode="contained"
              icon="cloud-sync-outline"
              loading={syncing || syncStatus.isSyncing}
              disabled={syncing || syncStatus.isSyncing}
              style={{ marginTop: 12 }}
              onPress={async () => {
                setSyncing(true);
                try {
                  await triggerManualSync();
                  await loadQueue();
                } finally {
                  setSyncing(false);
                }
              }}
            >
              Đồng bộ lại thủ công
            </Button>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.rowCard,
              { backgroundColor: tokens.surface, borderColor: tokens.border },
            ]}
          >
            <View style={styles.rowTop}>
              <Text style={[styles.entityTitle, { color: tokens.text }]}>
                {ENTITY_LABELS[item.entityType]} ({item.operation})
              </Text>
              <SyncBadge status={item.status} />
            </View>
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>
              ID: {item.entityId}
            </Text>
            <Text style={[styles.meta, { color: tokens.textSecondary }]}>
              Cập nhật: {formatDateTimeVN(item.updatedAt)} • Thử lại: {item.retryCount}
            </Text>
            {item.lastError ? (
              <Text style={[styles.errorText, { color: tokens.shortage }]}>
                Lỗi: {item.lastError}
              </Text>
            ) : null}
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="cloud-check-outline"
            title="Hàng đợi trống"
            description="Chưa có thao tác nào được ghi nhận trong hàng đợi đồng bộ."
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: 16,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  sub: {
    fontSize: 12,
    marginTop: 2,
  },
  rowCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  entityTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  meta: {
    fontSize: 11,
    marginTop: 2,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '600',
  },
});
