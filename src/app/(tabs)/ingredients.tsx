import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, FAB, Searchbar, Snackbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { SyncStatusBanner } from '@/components/common/SyncStatusBanner';
import { IngredientCard } from '@/components/ingredients/IngredientCard';
import { IngredientFormModal } from '@/components/ingredients/IngredientFormModal';
import { useAuthSession } from '@/features/authentication/AuthContext';
import {
  addIngredient,
  checkIngredientUsage,
  editIngredient,
  removeIngredient,
} from '@/features/ingredients/ingredientService';
import { useDebounce } from '@/hooks/useDebounce';
import { useIngredients } from '@/hooks/useIngredients';
import type { IngredientFormValues } from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Ingredient } from '@/types';

export default function IngredientsScreen() {
  const { user, notifyLocalDataChanged, triggerManualSync } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 200);
  const [onlyActive, setOnlyActive] = useState(false);

  const { ingredients, loading, reload } = useIngredients({
    activeOnly: onlyActive,
    search: debouncedSearch,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Ingredient | null>(null);
  const [snackMsg, setSnackMsg] = useState<string | null>(null);

  const activeCount = useMemo(
    () => ingredients.filter((i) => i.isActive).length,
    [ingredients]
  );

  const handleSave = async (values: IngredientFormValues) => {
    if (!user) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await editIngredient(user.uid, editing.id, values);
        setSnackMsg(`Đã cập nhật "${values.name}"`);
      } else {
        await addIngredient(user.uid, values);
        setSnackMsg(`Đã thêm nguyên liệu "${values.name}"`);
      }
      setFormOpen(false);
      setEditing(null);
      notifyLocalDataChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu nguyên liệu');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: Ingredient) => {
    if (!user) return;
    await editIngredient(user.uid, item.id, { isActive: !item.isActive });
    notifyLocalDataChanged();
    setSnackMsg(
      item.isActive
        ? `Đã ngừng sử dụng "${item.name}"`
        : `Đã kích hoạt lại "${item.name}"`
    );
  };

  const handleRequestDelete = async (item: Ingredient) => {
    if (!user) return;
    const used = await checkIngredientUsage(user.uid, item.id);
    if (used) {
      setSnackMsg(
        `"${item.name}" đã phát sinh trong phiếu/nhập hàng. Hãy gạt tắt để "Ngừng sử dụng" thay vì xóa để bảo toàn lịch sử.`
      );
      return;
    }
    setDeleting(item);
  };

  if (loading) {
    return <LoadingState message="Đang tải danh mục nguyên liệu..." />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <FlatList
        data={ingredients}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: isWeb ? 36 : 96,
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
          <View style={styles.header}>
            <SyncStatusBanner />
            <View style={isWeb ? styles.desktopTopBar : undefined}>
              <Searchbar
                placeholder="Tìm tên nguyên liệu..."
                placeholderTextColor={tokens.textSecondary}
                iconColor={tokens.textSecondary}
                value={search}
                onChangeText={setSearch}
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
                  onPress={() => {
                    setEditing(null);
                    setFormError(null);
                    setFormOpen(true);
                  }}
                  style={styles.desktopAddBtn}
                  contentStyle={styles.desktopAddBtnContent}
                >
                  Thêm nguyên liệu
                </Button>
              ) : null}
            </View>
            <View style={styles.filterRow}>
              <Text style={[styles.countText, { color: tokens.textSecondary }]}>
                {ingredients.length} nguyên liệu ({activeCount} đang hoạt động)
              </Text>
              <TouchableOpacity
                onPress={() => setOnlyActive((prev) => !prev)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: onlyActive ? tokens.primary : tokens.surface,
                    borderColor: onlyActive ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: onlyActive ? tokens.onPrimary : tokens.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  Chỉ đang dùng
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <IngredientCard
            ingredient={item}
            onEdit={(ing) => {
              setEditing(ing);
              setFormError(null);
              setFormOpen(true);
            }}
            onToggleActive={(ing) => void handleToggleActive(ing)}
            onDelete={(ing) => void handleRequestDelete(ing)}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            icon="sprout-outline"
            title="Chưa có nguyên liệu phù hợp"
            description="Thêm nguyên liệu mới để sử dụng khi lập phiếu đề xuất."
            actionLabel="Thêm nguyên liệu"
            onAction={() => {
              setEditing(null);
              setFormError(null);
              setFormOpen(true);
            }}
          />
        }
      />

      {!isWeb ? (
        <FAB
          icon="plus"
          label="Thêm nguyên liệu"
          onPress={() => {
            setEditing(null);
            setFormError(null);
            setFormOpen(true);
          }}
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

      <IngredientFormModal
        visible={formOpen}
        editingIngredient={editing}
        saving={saving}
        serverError={formError}
        onSubmit={(vals) => void handleSave(vals)}
        onDismiss={() => {
          setFormOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDialog
        visible={Boolean(deleting)}
        title="Xác nhận xóa nguyên liệu"
        message={`Xóa nguyên liệu "${deleting?.name ?? ''}"? Chỉ có thể xóa nguyên liệu chưa phát sinh giao dịch.`}
        destructive
        confirmLabel="Xóa"
        onDismiss={() => setDeleting(null)}
        onConfirm={async () => {
          if (!user || !deleting) return;
          try {
            await removeIngredient(user.uid, deleting.id);
            setSnackMsg(`Đã xóa "${deleting.name}"`);
            notifyLocalDataChanged();
          } catch (err) {
            setSnackMsg(err instanceof Error ? err.message : 'Không thể xóa nguyên liệu');
          } finally {
            setDeleting(null);
          }
        }}
      />

      <Snackbar visible={Boolean(snackMsg)} onDismiss={() => setSnackMsg(null)} duration={3200}>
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
  header: {
    marginBottom: 10,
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
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    borderRadius: 16,
  },
});
