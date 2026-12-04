import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, FAB, Searchbar, Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DatePickerField } from '@/components/common/DatePickerField';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { SyncStatusBanner } from '@/components/common/SyncStatusBanner';
import { ProposalCard } from '@/components/proposals/ProposalCard';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { cloneProposal, deleteProposal } from '@/features/proposals/proposalService';
import { useDebounce } from '@/hooks/useDebounce';
import { useProposals } from '@/hooks/useProposals';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalStatus } from '@/types';
import { getTodayDateKey, parseDateKey } from '@/utils/date';

type DateFilterMode = 'all' | 'day' | 'month' | 'year';

export default function ProposalsScreen() {
  const router = useRouter();
  const { user, notifyLocalDataChanged, triggerManualSync } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const { proposals, loading, reload } = useProposals();
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 200);
  const [statusFilter, setStatusFilter] = useState<'all' | ProposalStatus>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');

  const today = getTodayDateKey();
  const todayParts = parseDateKey(today);
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(todayParts.month);
  const [selectedYear, setSelectedYear] = useState(todayParts.year);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const availableYears = useMemo(() => {
    const years = new Set<number>([todayParts.year]);
    for (const p of proposals) {
      years.add(parseDateKey(p.startDate).year);
      years.add(parseDateKey(p.endDate).year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [proposals, todayParts.year]);

  const filteredProposals = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return proposals.filter((p) => {
      if (statusFilter !== 'all' && p.computedStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (dateFilterMode === 'day') {
        return p.startDate <= selectedDay && p.endDate >= selectedDay;
      }
      if (dateFilterMode === 'month') {
        const monthPrefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
        const startMonth = p.startDate.slice(0, 7);
        const endMonth = p.endDate.slice(0, 7);
        return startMonth <= monthPrefix && endMonth >= monthPrefix;
      }
      if (dateFilterMode === 'year') {
        const startYear = parseDateKey(p.startDate).year;
        const endYear = parseDateKey(p.endDate).year;
        return startYear <= selectedYear && endYear >= selectedYear;
      }
      return true;
    });
  }, [
    proposals,
    debouncedSearch,
    statusFilter,
    dateFilterMode,
    selectedDay,
    selectedMonth,
    selectedYear,
  ]);

  if (loading) {
    return <LoadingState message="Đang tải danh sách phiếu..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <FlatList
        data={filteredProposals}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: isWeb ? 36 : 96,
          },
        ]}
        onRefresh={() => {
          void (async () => {
            setRefreshing(true);
            try {
              await triggerManualSync();
              await reload();
            } finally {
              setRefreshing(false);
            }
          })();
        }}
        refreshing={refreshing}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <SyncStatusBanner />

            <View style={isWeb ? styles.desktopTopBar : undefined}>
              <Searchbar
                placeholder="Tìm mã phiếu, tên phiếu..."
                placeholderTextColor={tokens.textSecondary}
                iconColor={tokens.textSecondary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={[
                  styles.searchbar,
                  isWeb ? styles.searchbarWeb : null,
                  { backgroundColor: tokens.surface, borderColor: tokens.border },
                ]}
                inputStyle={[styles.searchbarInput, { color: tokens.text }]}
              />
              {isWeb ? (
                <Button
                  mode="contained"
                  icon="plus"
                  onPress={() => router.push('/proposals/create')}
                  style={styles.desktopAddBtn}
                  contentStyle={styles.desktopAddBtnContent}
                >
                  Tạo phiếu mới
                </Button>
              ) : null}
            </View>

            {/* Status Chips */}
            {isWeb ? (
              <View style={styles.chipWrapRow}>
                {(
                  [
                    { key: 'all', label: `Tất cả (${proposals.length})` },
                    {
                      key: 'in_progress',
                      label: `Đang nhập (${
                        proposals.filter((p) => p.computedStatus === 'in_progress').length
                      })`,
                    },
                    {
                      key: 'completed',
                      label: `Hoàn thành (${
                        proposals.filter((p) => p.computedStatus === 'completed').length
                      })`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      onPress={() => setStatusFilter(tab.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.surface,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? tokens.onPrimary : tokens.text },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {(
                  [
                    { key: 'all', label: `Tất cả (${proposals.length})` },
                    {
                      key: 'in_progress',
                      label: `Đang nhập (${
                        proposals.filter((p) => p.computedStatus === 'in_progress').length
                      })`,
                    },
                    {
                      key: 'completed',
                      label: `Hoàn thành (${
                        proposals.filter((p) => p.computedStatus === 'completed').length
                      })`,
                    },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      onPress={() => setStatusFilter(tab.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.primary : tokens.surface,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? tokens.onPrimary : tokens.text },
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {/* Date Filter Mode */}
            {isWeb ? (
              <View style={styles.chipWrapRow}>
                {(
                  [
                    { key: 'all', label: 'Mọi thời gian' },
                    { key: 'day', label: 'Theo ngày' },
                    { key: 'month', label: 'Theo tháng' },
                    { key: 'year', label: 'Theo năm' },
                  ] as const
                ).map((m) => {
                  const active = dateFilterMode === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      onPress={() => setDateFilterMode(m.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.badgeInfoBg : tokens.surface,
                          borderColor: active ? tokens.info : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? tokens.badgeInfoText : tokens.textSecondary },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {(
                  [
                    { key: 'all', label: 'Mọi thời gian' },
                    { key: 'day', label: 'Theo ngày' },
                    { key: 'month', label: 'Theo tháng' },
                    { key: 'year', label: 'Theo năm' },
                  ] as const
                ).map((m) => {
                  const active = dateFilterMode === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      onPress={() => setDateFilterMode(m.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? tokens.badgeInfoBg : tokens.surface,
                          borderColor: active ? tokens.info : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? tokens.badgeInfoText : tokens.textSecondary },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {dateFilterMode === 'day' ? (
              <DatePickerField
                label="Chọn ngày thuộc kỳ phiếu"
                value={selectedDay}
                onChange={setSelectedDay}
              />
            ) : null}

            {dateFilterMode === 'month' ? (
              <View style={styles.monthYearBox}>
                {isWeb ? (
                  <View style={styles.chipWrapRow}>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                      const active = selectedMonth === m;
                      return (
                        <TouchableOpacity
                          key={m}
                          onPress={() => setSelectedMonth(m)}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? tokens.primary : tokens.surface,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? tokens.onPrimary : tokens.text,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            Tháng {m}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                      const active = selectedMonth === m;
                      return (
                        <TouchableOpacity
                          key={m}
                          onPress={() => setSelectedMonth(m)}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? tokens.primary : tokens.surface,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? tokens.onPrimary : tokens.text,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            Tháng {m}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
                {isWeb ? (
                  <View style={styles.chipWrapRow}>
                    {availableYears.map((y) => {
                      const active = selectedYear === y;
                      return (
                        <TouchableOpacity
                          key={y}
                          onPress={() => setSelectedYear(y)}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? tokens.info : tokens.surface,
                              borderColor: active ? tokens.info : tokens.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? tokens.onInfo : tokens.text,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            {y}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {availableYears.map((y) => {
                      const active = selectedYear === y;
                      return (
                        <TouchableOpacity
                          key={y}
                          onPress={() => setSelectedYear(y)}
                          style={[
                            styles.smallChip,
                            {
                              backgroundColor: active ? tokens.info : tokens.surface,
                              borderColor: active ? tokens.info : tokens.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? tokens.onInfo : tokens.text,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            {y}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            ) : null}

            {dateFilterMode === 'year' ? (
              isWeb ? (
                <View style={styles.chipWrapRow}>
                  {availableYears.map((y) => {
                    const active = selectedYear === y;
                    return (
                      <TouchableOpacity
                        key={y}
                        onPress={() => setSelectedYear(y)}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? tokens.info : tokens.surface,
                            borderColor: active ? tokens.info : tokens.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? tokens.onInfo : tokens.text,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          Năm {y}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipRow}
                >
                  {availableYears.map((y) => {
                    const active = selectedYear === y;
                    return (
                      <TouchableOpacity
                        key={y}
                        onPress={() => setSelectedYear(y)}
                        style={[
                          styles.smallChip,
                          {
                            backgroundColor: active ? tokens.info : tokens.surface,
                            borderColor: active ? tokens.info : tokens.border,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? tokens.onInfo : tokens.text,
                            fontSize: 12,
                            fontWeight: '700',
                          }}
                        >
                          Năm {y}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <ProposalCard
            proposal={item}
            onPress={() => router.push(`/proposals/${item.id}`)}
            onEdit={() =>
              router.push({
                pathname: '/proposals/create',
                params: { editId: item.id },
              })
            }
            onClone={async () => {
              if (!user) return;
              const cloned = await cloneProposal(user.uid, item.id, user.displayName);
              notifyLocalDataChanged();
              setSnackMsg(`Đã sao chép thành phiếu ${cloned.code}`);
              router.push(`/proposals/${cloned.id}`);
            }}
            onDelete={() => setDeletingId(item.id)}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="file-document-outline"
            title="Không tìm thấy phiếu đề xuất"
            description="Thử thay đổi bộ lọc hoặc tạo một phiếu đề xuất nguyên liệu mới."
            actionLabel="Tạo phiếu mới"
            onAction={() => router.push('/proposals/create')}
          />
        }
      />

      {!isWeb ? (
        <FAB
          icon="plus"
          label="Tạo phiếu"
          onPress={() => router.push('/proposals/create')}
          style={[
            styles.fab,
            {
              backgroundColor: tokens.primary,
              right: Math.max(16, insets.right + 12),
            },
          ]}
          color={tokens.onPrimary}
        />
      ) : null}

      <ConfirmDialog
        visible={Boolean(deletingId)}
        title="Xác nhận xóa phiếu"
        message="Bạn có chắc chắn muốn xóa phiếu đề xuất này cùng toàn bộ giao dịch nhập của nó?"
        destructive
        confirmLabel="Xóa phiếu"
        onDismiss={() => setDeletingId(null)}
        onConfirm={async () => {
          if (!user || !deletingId) return;
          await deleteProposal(user.uid, deletingId);
          setDeletingId(null);
          notifyLocalDataChanged();
          setSnackMsg('Đã xóa phiếu đề xuất');
        }}
      />

      <Snackbar visible={Boolean(snackMsg)} onDismiss={() => setSnackMsg(null)} duration={2500}>
        {snackMsg}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: 16,
    paddingBottom: 96,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  headerBlock: {
    marginBottom: 8,
  },
  desktopTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  searchbar: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    elevation: 0,
    height: 48,
  },
  searchbarWeb: {
    flex: 1,
    marginBottom: 0,
  },
  searchbarInput: {
    minHeight: 0,
    paddingVertical: 0,
    fontSize: 15,
    alignSelf: 'center',
  },
  desktopAddBtn: {
    borderRadius: 12,
  },
  desktopAddBtnContent: {
    height: 48,
    paddingHorizontal: 6,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 10,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  smallChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  monthYearBox: {
    marginBottom: 4,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    borderRadius: 16,
  },
});
