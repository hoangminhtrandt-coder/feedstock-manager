import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { IconButton, Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { DatePickerField } from '@/components/common/DatePickerField';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { SyncBadge } from '@/components/common/StatusBadge';
import { ReceiptFormModal } from '@/components/receipts/ReceiptFormModal';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { editReceipt, removeReceipt } from '@/features/receipts/receiptService';
import { useIngredients } from '@/hooks/useIngredients';
import { useProposals } from '@/hooks/useProposals';
import { useReceipts } from '@/hooks/useReceipts';
import type { ReceiptFormValues } from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalItem, Receipt } from '@/types';
import { addDaysToDateKey, formatDateTimeVN, formatDateVN, getTodayDateKey } from '@/utils/date';
import { formatKg } from '@/utils/number';

export default function ReceiptHistoryScreen() {
  const { proposalId } = useLocalSearchParams<{ proposalId?: string }>();
  const router = useRouter();
  const { user, notifyLocalDataChanged, triggerManualSync } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const [refreshing, setRefreshing] = useState(false);

  const today = getTodayDateKey();
  const [startDate, setStartDate] = useState(addDaysToDateKey(today, -30));
  const [endDate, setEndDate] = useState(today);
  const [selectedIngredientId, setSelectedIngredientId] = useState<string | null>(null);

  const { proposals } = useProposals();
  const { ingredients } = useIngredients();
  const { receipts, loading, reload } = useReceipts({
    proposalId: proposalId || undefined,
    ingredientId: selectedIngredientId || undefined,
    startDate,
    endDate,
  });

  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingReceipt, setDeletingReceipt] = useState<Receipt | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const proposalMap = useMemo(() => {
    const map = new Map<string, { code: string; title: string; items: ProposalItem[] }>();
    for (const p of proposals) {
      map.set(p.id, { code: p.code, title: p.title, items: p.items });
    }
    return map;
  }, [proposals]);

  const editingItems = useMemo(() => {
    if (!editingReceipt) return [];
    const prop = proposalMap.get(editingReceipt.proposalId);
    if (prop && prop.items.length > 0) return prop.items;
    return [
      {
        id: editingReceipt.id,
        proposalId: editingReceipt.proposalId,
        ownerUid: editingReceipt.ownerUid,
        ingredientId: editingReceipt.ingredientId,
        ingredientNameSnapshot: editingReceipt.ingredientNameSnapshot,
        unitSnapshot: editingReceipt.unitSnapshot,
        proposedQuantity: editingReceipt.quantity,
        notes: '',
        sortOrder: 0,
        createdAt: editingReceipt.createdAt,
        updatedAt: editingReceipt.updatedAt,
      },
    ];
  }, [editingReceipt, proposalMap]);

  if (loading) {
    return <LoadingState message="Đang tải lịch sử nhập hàng..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <FlatList
        data={receipts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: Math.max(32, insets.bottom + 20),
          },
        ]}
        refreshing={refreshing}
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
        ListHeaderComponent={
          <View style={styles.filterSection}>
            <View style={styles.dateRow}>
              <View style={{ flex: 1 }}>
                <DatePickerField label="Từ ngày" value={startDate} onChange={setStartDate} />
              </View>
              <View style={{ flex: 1 }}>
                <DatePickerField
                  label="Đến ngày"
                  value={endDate}
                  minimumDate={startDate}
                  onChange={setEndDate}
                />
              </View>
            </View>

            {isWeb ? (
              <View style={styles.chipWrapRow}>
                <TouchableOpacity
                  onPress={() => setSelectedIngredientId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        selectedIngredientId === null ? tokens.primary : tokens.surface,
                      borderColor:
                        selectedIngredientId === null ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selectedIngredientId === null ? tokens.onPrimary : tokens.text,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Tất cả nguyên liệu
                  </Text>
                </TouchableOpacity>
                {ingredients.map((ing) => {
                  const active = selectedIngredientId === ing.id;
                  return (
                    <TouchableOpacity
                      key={ing.id}
                      onPress={() => setSelectedIngredientId(ing.id)}
                      style={[
                        styles.chip,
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
                        {ing.name}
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
                <TouchableOpacity
                  onPress={() => setSelectedIngredientId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        selectedIngredientId === null ? tokens.primary : tokens.surface,
                      borderColor:
                        selectedIngredientId === null ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selectedIngredientId === null ? tokens.onPrimary : tokens.text,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    Tất cả nguyên liệu
                  </Text>
                </TouchableOpacity>
                {ingredients.map((ing) => {
                  const active = selectedIngredientId === ing.id;
                  return (
                    <TouchableOpacity
                      key={ing.id}
                      onPress={() => setSelectedIngredientId(ing.id)}
                      style={[
                        styles.chip,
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
                        {ing.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <Text style={[styles.resultCount, { color: tokens.textSecondary }]}>
              Tìm thấy {receipts.length} giao dịch nhập
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const prop = proposalMap.get(item.proposalId);
          return (
            <View
              style={[
                styles.card,
                { backgroundColor: tokens.surface, borderColor: tokens.border },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.ingName, { color: tokens.text }]}>
                    {item.ingredientNameSnapshot}
                  </Text>
                  <TouchableOpacity
                    onPress={() => router.push(`/proposals/${item.proposalId}`)}
                  >
                    <Text style={[styles.proposalLink, { color: tokens.info }]}>
                      {prop ? `${prop.code} • ${prop.title}` : 'Xem phiếu đề xuất'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.qtyText, { color: tokens.primary }]}>
                  +{formatKg(item.quantity)} {item.unitSnapshot}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
                  Ngày nhập: {formatDateVN(item.receiptDate)} • Ghi lúc{' '}
                  {formatDateTimeVN(item.createdAt)}
                </Text>
                <SyncBadge status={item.syncStatus} />
              </View>

              {item.notes ? (
                <Text style={[styles.noteText, { color: tokens.textSecondary }]}>
                  Ghi chú: {item.notes}
                </Text>
              ) : null}

              <View style={styles.actions}>
                <Text style={[styles.creator, { color: tokens.textSecondary }]}>
                  Người nhập: {item.createdByName}
                </Text>
                <View style={{ flexDirection: 'row' }}>
                  <IconButton
                    icon="pencil-outline"
                    size={19}
                    iconColor={tokens.textSecondary}
                    onPress={() => {
                      setEditingReceipt(item);
                      setFormError(null);
                    }}
                  />
                  <IconButton
                    icon="trash-can-outline"
                    size={19}
                    iconColor={tokens.shortage}
                    onPress={() => setDeletingReceipt(item)}
                  />
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <EmptyState
            icon="history"
            title="Chưa có giao dịch nhập hàng"
            description="Không có giao dịch nào phù hợp với bộ lọc ngày và nguyên liệu hiện tại."
          />
        }
      />

      <ReceiptFormModal
        visible={Boolean(editingReceipt)}
        items={editingItems}
        editingReceipt={editingReceipt}
        saving={saving}
        serverError={formError}
        onDismiss={() => setEditingReceipt(null)}
        onSubmit={async (values: ReceiptFormValues & { item: ProposalItem }) => {
          if (!user || !editingReceipt) return;
          setSaving(true);
          setFormError(null);
          try {
            await editReceipt(user.uid, editingReceipt.id, {
              ingredientId: values.item.ingredientId,
              ingredientNameSnapshot: values.item.ingredientNameSnapshot,
              unitSnapshot: values.item.unitSnapshot,
              receiptDate: values.receiptDate,
              quantity: values.quantity,
              notes: values.notes,
            });
            setEditingReceipt(null);
            notifyLocalDataChanged();
            setSnackMsg('Đã cập nhật giao dịch');
          } catch (err) {
            setFormError(err instanceof Error ? err.message : 'Lỗi cập nhật');
          } finally {
            setSaving(false);
          }
        }}
      />

      <ConfirmDialog
        visible={Boolean(deletingReceipt)}
        title="Xác nhận xóa giao dịch"
        message="Bạn có chắc chắn muốn xóa giao dịch nhập nguyên liệu này?"
        destructive
        confirmLabel="Xóa"
        onDismiss={() => setDeletingReceipt(null)}
        onConfirm={async () => {
          if (!user || !deletingReceipt) return;
          await removeReceipt(user.uid, deletingReceipt.id);
          setDeletingReceipt(null);
          notifyLocalDataChanged();
          setSnackMsg('Đã xóa giao dịch');
        }}
      />

      <Snackbar
        visible={Boolean(snackMsg)}
        onDismiss={() => setSnackMsg(null)}
        duration={2500}
        wrapperStyle={{ bottom: insets.bottom }}
      >
        {snackMsg}
      </Snackbar>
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
  filterSection: {
    marginBottom: 10,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 10,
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
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  resultCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  ingName: {
    fontSize: 16,
    fontWeight: '800',
  },
  proposalLink: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    flex: 1,
  },
  noteText: {
    fontSize: 12,
    marginTop: 6,
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  creator: {
    fontSize: 11,
  },
});
