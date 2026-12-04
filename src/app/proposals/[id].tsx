import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button, FAB, IconButton, Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import {
  IngredientStatusBadge,
  ProposalStatusBadge,
  SyncBadge,
} from '@/components/common/StatusBadge';
import { SyncStatusBanner } from '@/components/common/SyncStatusBanner';
import { ReceiptFormModal } from '@/components/receipts/ReceiptFormModal';
import { DynamicReceiptTable } from '@/components/tables/DynamicReceiptTable';
import { useAuthSession } from '@/features/authentication/AuthContext';
import {
  shareProposalExcelReport,
  shareProposalPdfReport,
} from '@/features/export/exportService';
import { getProposalDetail } from '@/features/proposals/proposalService';
import {
  editReceipt,
  recordReceipt,
  removeReceipt,
} from '@/features/receipts/receiptService';
import { buildTrackingMatrix } from '@/models/calculations';
import type { ReceiptFormValues } from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalItem, ProposalWithSummary, Receipt } from '@/types';
import { formatDateTimeVN, formatDateVN } from '@/utils/date';
import { formatKg } from '@/utils/number';

export default function ProposalTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user, dataRevision, notifyLocalDataChanged, triggerManualSync } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';

  const [detail, setDetail] = useState<ProposalWithSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null);
  const [preselectedIngredientId, setPreselectedIngredientId] = useState<string | null>(null);
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const [deletingReceipt, setDeletingReceipt] = useState<Receipt | null>(null);
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!user || !id) {
      setLoading(false);
      return;
    }
    try {
      const result = await getProposalDetail(user.uid, id);
      setDetail(result);
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, dataRevision]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await triggerManualSync();
      await loadDetail();
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return <LoadingState message="Đang tải bảng theo dõi nhập nguyên liệu..." />;
  }

  if (!detail) {
    return (
      <View style={{ flex: 1, padding: 16, backgroundColor: tokens.background }}>
        <EmptyState
          icon="file-alert-outline"
          title="Không tìm thấy phiếu đề xuất"
          description="Phiếu có thể đã bị xóa hoặc thuộc về tài khoản khác."
          actionLabel="Quay lại danh sách"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const matrix = buildTrackingMatrix(detail, detail.items, detail.receipts);

  const handleSaveReceipt = async (
    values: ReceiptFormValues & { item: ProposalItem }
  ) => {
    if (!user) return;
    setSavingReceipt(true);
    setReceiptError(null);
    try {
      if (editingReceipt) {
        await editReceipt(user.uid, editingReceipt.id, {
          ingredientId: values.item.ingredientId,
          ingredientNameSnapshot: values.item.ingredientNameSnapshot,
          unitSnapshot: values.item.unitSnapshot,
          receiptDate: values.receiptDate,
          quantity: values.quantity,
          notes: values.notes,
        });
        setSnackMsg('Đã cập nhật giao dịch nhập hàng');
      } else {
        await recordReceipt(user.uid, user.displayName, {
          proposalId: detail.id,
          ingredientId: values.item.ingredientId,
          ingredientNameSnapshot: values.item.ingredientNameSnapshot,
          unitSnapshot: values.item.unitSnapshot,
          receiptDate: values.receiptDate,
          quantity: values.quantity,
          notes: values.notes,
        });
        setSnackMsg('Đã ghi nhận giao dịch nhập nguyên liệu');
      }
      setReceiptModalOpen(false);
      setEditingReceipt(null);
      setPreselectedIngredientId(null);
      notifyLocalDataChanged();
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Không thể lưu giao dịch nhập');
    } finally {
      setSavingReceipt(false);
    }
  };

  const handleExport = async (kind: 'excel' | 'pdf') => {
    setExportingType(kind);
    try {
      if (kind === 'excel') {
        const res = await shareProposalExcelReport(matrix);
        setSnackMsg(
          res === 'canceled' ? 'Đã hủy lưu báo cáo Excel' : 'Đã xuất file Excel (.xlsx) thành công'
        );
      } else {
        const res = await shareProposalPdfReport(matrix);
        setSnackMsg(
          res === 'canceled' ? 'Đã hủy lưu báo cáo PDF' : 'Đã xuất báo cáo PDF thành công'
        );
      }
    } catch (err) {
      setSnackMsg(
        err instanceof Error ? `Lỗi xuất báo cáo: ${err.message}` : 'Không thể xuất báo cáo'
      );
    } finally {
      setExportingType(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <Stack.Screen
        options={{
          title: detail.code,
          headerRight: () => (
            <IconButton
              icon="pencil-outline"
              size={22}
              iconColor={tokens.text}
              accessibilityLabel="Chỉnh sửa phiếu"
              onPress={() =>
                router.push({
                  pathname: '/proposals/create',
                  params: { editId: detail.id },
                })
              }
            />
          ),
        }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: isWeb ? 40 : Math.max(100, insets.bottom + 92),
          },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <SyncStatusBanner />

        {/* Proposal Metadata Header */}
        <View
          style={[
            styles.headerCard,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <View style={styles.badgeRow}>
            <ProposalStatusBadge status={matrix.summary.overallStatus} />
            <SyncBadge status={detail.syncStatus} />
          </View>

          <Text style={[styles.proposalTitle, { color: tokens.text }]}>
            {detail.title}
          </Text>

          <Text style={[styles.metaLine, { color: tokens.textSecondary }]}>
            Kỳ đề xuất: {formatDateVN(detail.startDate)} - {formatDateVN(detail.endDate)}
          </Text>
          <Text style={[styles.metaLine, { color: tokens.textSecondary }]}>
            Người tạo: {detail.createdByName} • Cập nhật {formatDateTimeVN(detail.updatedAt)}
          </Text>
          {detail.notes ? (
            <Text style={[styles.notesText, { color: tokens.text }]}>
              Ghi chú: {detail.notes}
            </Text>
          ) : null}

          <View style={styles.exportRow}>
            {isWeb ? (
              <Button
                mode="contained"
                icon="plus"
                onPress={() => {
                  setEditingReceipt(null);
                  setPreselectedIngredientId(detail.items[0]?.ingredientId ?? null);
                  setReceiptError(null);
                  setReceiptModalOpen(true);
                }}
                style={{ flex: 1.25 }}
              >
                Nhập nguyên liệu
              </Button>
            ) : null}
            <Button
              mode="outlined"
              icon="microsoft-excel"
              loading={exportingType === 'excel'}
              disabled={exportingType !== null}
              onPress={() => void handleExport('excel')}
              style={{ flex: 1 }}
            >
              Xuất Excel
            </Button>
            <Button
              mode="outlined"
              icon="file-pdf-box"
              loading={exportingType === 'pdf'}
              disabled={exportingType !== null}
              onPress={() => void handleExport('pdf')}
              style={{ flex: 1 }}
            >
              Xuất PDF
            </Button>
          </View>
        </View>

        {/* Excel-style Dynamic Receipt Tracking Matrix */}
        <DynamicReceiptTable
          matrix={matrix}
          onPressIngredientRow={(row) => {
            setEditingReceipt(null);
            setPreselectedIngredientId(row.ingredientId);
            setReceiptError(null);
            setReceiptModalOpen(true);
          }}
        />

        {/* Ingredient Status Breakdown */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.text }]}>
            Chi tiết tiến độ từng nguyên liệu
          </Text>
          {matrix.rows.map((row) => (
            <View
              key={row.itemId}
              style={[styles.statusRow, { borderBottomColor: tokens.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusName, { color: tokens.text }]}>
                  {row.ingredientName}
                </Text>
                <Text style={[styles.statusSub, { color: tokens.textSecondary }]}>
                  ĐX: {formatKg(row.proposedQuantity)} {row.unit} • Đã nhập:{' '}
                  {formatKg(row.totalReceived)} {row.unit}
                </Text>
                {row.itemNotes ? (
                  <Text style={[styles.itemNoteSub, { color: tokens.textSecondary }]}>
                    Ghi chú dòng: {row.itemNotes}
                  </Text>
                ) : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <IngredientStatusBadge status={row.status} />
                <Text style={[styles.diffLabel, { color: tokens.textSecondary }]}>
                  {row.statusNote}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Recent Receipt Transactions for this Proposal */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <View style={styles.txHeader}>
            <Text style={[styles.sectionTitle, { color: tokens.text, marginBottom: 0 }]}>
              Giao dịch nhập trong phiếu ({detail.receipts.length})
            </Text>
            <Button
              compact
              onPress={() =>
                router.push({
                  pathname: '/receipts/history',
                  params: { proposalId: detail.id },
                })
              }
            >
              Xem lịch sử
            </Button>
          </View>

          {detail.receipts.length === 0 ? (
            <Text style={[styles.emptyTxText, { color: tokens.textSecondary }]}>
              Chưa có giao dịch nhập hàng nào cho phiếu này.
            </Text>
          ) : (
            [...detail.receipts]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((r) => (
                <View
                  key={r.id}
                  style={[styles.txRow, { borderBottomColor: tokens.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.txTop}>
                      <Text style={[styles.txIng, { color: tokens.text }]}>
                        {r.ingredientNameSnapshot}
                      </Text>
                      <Text style={[styles.txQty, { color: tokens.primary }]}>
                        +{formatKg(r.quantity)} {r.unitSnapshot}
                      </Text>
                    </View>
                    <Text style={[styles.txMeta, { color: tokens.textSecondary }]}>
                      Ngày nhập: {formatDateVN(r.receiptDate)} • Ghi lúc{' '}
                      {formatDateTimeVN(r.createdAt)} • {r.createdByName}
                    </Text>
                    {r.notes ? (
                      <Text style={[styles.txNote, { color: tokens.textSecondary }]}>
                        Ghi chú: {r.notes}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.txActions}>
                    <IconButton
                      icon="pencil-outline"
                      size={19}
                      iconColor={tokens.textSecondary}
                      onPress={() => {
                        setEditingReceipt(r);
                        setPreselectedIngredientId(null);
                        setReceiptError(null);
                        setReceiptModalOpen(true);
                      }}
                    />
                    <IconButton
                      icon="trash-can-outline"
                      size={19}
                      iconColor={tokens.shortage}
                      onPress={() => setDeletingReceipt(r)}
                    />
                  </View>
                </View>
              ))
          )}
        </View>
      </ScrollView>

      {/* Prominent "+ NHẬP NGUYÊN LIỆU" CTA on mobile (desktop uses inline button in header card) */}
      {!isWeb ? (
        <FAB
          icon="plus"
          label="NHẬP NGUYÊN LIỆU"
          onPress={() => {
            setEditingReceipt(null);
            setPreselectedIngredientId(detail.items[0]?.ingredientId ?? null);
            setReceiptError(null);
            setReceiptModalOpen(true);
          }}
          style={[
            styles.fab,
            {
              backgroundColor: tokens.primary,
              bottom: Math.max(16, insets.bottom + 10),
              right: Math.max(16, insets.right + 12),
            },
          ]}
          color={tokens.onPrimary}
        />
      ) : null}

      <ReceiptFormModal
        visible={receiptModalOpen}
        items={detail.items}
        editingReceipt={editingReceipt}
        initialIngredientId={preselectedIngredientId}
        saving={savingReceipt}
        serverError={receiptError}
        onSubmit={(vals) => void handleSaveReceipt(vals)}
        onDismiss={() => {
          setReceiptModalOpen(false);
          setEditingReceipt(null);
        }}
      />

      <ConfirmDialog
        visible={Boolean(deletingReceipt)}
        title="Xác nhận xóa giao dịch nhập"
        message={`Xóa lần nhập ${
          deletingReceipt
            ? `${formatKg(deletingReceipt.quantity)} ${deletingReceipt.unitSnapshot} ${deletingReceipt.ingredientNameSnapshot}`
            : ''
        }? Bảng theo dõi và trạng thái phiếu sẽ được tính lại ngay lập tức.`}
        destructive
        confirmLabel="Xóa giao dịch"
        onDismiss={() => setDeletingReceipt(null)}
        onConfirm={async () => {
          if (!user || !deletingReceipt) return;
          await removeReceipt(user.uid, deletingReceipt.id);
          setDeletingReceipt(null);
          notifyLocalDataChanged();
          setSnackMsg('Đã xóa giao dịch nhập hàng');
        }}
      />

      <Snackbar
        visible={Boolean(snackMsg)}
        onDismiss={() => setSnackMsg(null)}
        duration={2800}
        wrapperStyle={{ bottom: insets.bottom }}
      >
        {snackMsg}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 100,
    gap: 14,
    width: '100%',
    maxWidth: 1200,
    alignSelf: 'center',
  },
  headerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  proposalTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  metaLine: {
    fontSize: 12,
    marginTop: 2,
  },
  notesText: {
    fontSize: 13,
    marginTop: 8,
  },
  exportRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  statusName: {
    fontSize: 14,
    fontWeight: '700',
  },
  statusSub: {
    fontSize: 12,
    marginTop: 2,
  },
  itemNoteSub: {
    fontSize: 11,
    marginTop: 2,
    fontStyle: 'italic',
  },
  diffLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  txHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  emptyTxText: {
    fontSize: 13,
    paddingVertical: 12,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  txTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  txIng: {
    fontSize: 14,
    fontWeight: '700',
  },
  txQty: {
    fontSize: 14,
    fontWeight: '800',
  },
  txMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  txNote: {
    fontSize: 12,
    marginTop: 2,
    fontStyle: 'italic',
  },
  txActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    borderRadius: 16,
  },
});
