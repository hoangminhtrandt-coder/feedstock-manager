import { MaterialCommunityIcons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, HelperText, IconButton, Snackbar, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerField } from '@/components/common/DatePickerField';
import { KeyboardSafeView } from '@/components/common/KeyboardSafeView';
import { LoadingState } from '@/components/common/LoadingState';
import { QuantityInput } from '@/components/common/QuantityInput';
import { useAuthSession } from '@/features/authentication/AuthContext';
import {
  createProposal,
  getProposalDetail,
  updateProposal,
} from '@/features/proposals/proposalService';
import { useIngredients } from '@/hooks/useIngredients';
import {
  proposalFormSchema,
  type ProposalFormInput,
  type ProposalFormValues,
} from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import { generateProposalCode, getTodayDateKey } from '@/utils/date';
import { formatQuantityForInput } from '@/utils/number';

export default function CreateOrEditProposalScreen() {
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const isEditing = Boolean(editId);
  const router = useRouter();
  const { user, notifyLocalDataChanged } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const { ingredients: activeIngredients, loading: loadingIngredients } = useIngredients({
    activeOnly: true,
  });

  const [loadingExisting, setLoadingExisting] = useState(isEditing);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [snackError, setSnackError] = useState<string | null>(null);

  const today = getTodayDateKey();

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProposalFormInput, unknown, ProposalFormValues>({
    resolver: zodResolver(proposalFormSchema),
    defaultValues: {
      code: generateProposalCode(),
      title: '',
      startDate: today,
      endDate: today,
      notes: '',
      items: [],
    },
  });

  const { fields, append, remove, swap } = useFieldArray({
    control,
    name: 'items',
  });

  const startDateValue = watch('startDate');

  useEffect(() => {
    if (!editId || !user) {
      setLoadingExisting(false);
      return;
    }
    let mounted = true;
    void (async () => {
      try {
        const detail = await getProposalDetail(user.uid, editId);
        if (detail && mounted) {
          reset({
            code: detail.code,
            title: detail.title,
            startDate: detail.startDate,
            endDate: detail.endDate,
            notes: detail.notes,
            items: detail.items.map((item) => ({
              id: item.id,
              ingredientId: item.ingredientId,
              ingredientNameSnapshot: item.ingredientNameSnapshot,
              unitSnapshot: item.unitSnapshot,
              proposedQuantity: formatQuantityForInput(item.proposedQuantity),
              notes: item.notes,
            })),
          });
        }
      } finally {
        if (mounted) setLoadingExisting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [editId, user, reset]);

  const selectedIds = useMemo(
    () => new Set(fields.map((i) => i.ingredientId)),
    [fields]
  );

  const availableToAdd = useMemo(
    () => activeIngredients.filter((ing) => !selectedIds.has(ing.id)),
    [activeIngredients, selectedIds]
  );

  const onSubmit = async (values: ProposalFormValues) => {
    if (!user) return;
    setSaving(true);
    setSnackError(null);
    try {
      const saved =
        isEditing && editId
          ? await updateProposal(user.uid, editId, values)
          : await createProposal(user.uid, user.displayName, values);

      notifyLocalDataChanged();
      router.replace(`/proposals/${saved.id}`);
    } catch (err) {
      setSnackError(err instanceof Error ? err.message : 'Không thể lưu phiếu đề xuất');
      setSaving(false);
    }
  };

  if (loadingExisting || loadingIngredients) {
    return <LoadingState message="Đang chuẩn bị biểu mẫu phiếu..." />;
  }

  return (
    <KeyboardSafeView style={{ backgroundColor: tokens.background }}>
      <Stack.Screen
        options={{ title: isEditing ? 'Chỉnh sửa phiếu đề xuất' : 'Tạo phiếu đề xuất mới' }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: Math.max(16, insets.left + 8),
            paddingRight: Math.max(16, insets.right + 8),
            paddingBottom: Math.max(48, insets.bottom + 24),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={isWeb}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.text }]}>
            Thông tin chung
          </Text>

          <Controller
            control={control}
            name="code"
            render={({ field: { value, onChange, onBlur } }) => (
              <View style={styles.field}>
                <TextInput
                  mode="outlined"
                  label="Mã phiếu *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={Boolean(errors.code)}
                />
                {errors.code ? (
                  <HelperText type="error">{errors.code.message}</HelperText>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="title"
            render={({ field: { value, onChange, onBlur } }) => (
              <View style={styles.field}>
                <TextInput
                  mode="outlined"
                  label="Tên phiếu đề xuất *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="Ví dụ: Đề xuất nhập nguyên liệu Tuần 1/11"
                  error={Boolean(errors.title)}
                />
                {errors.title ? (
                  <HelperText type="error">{errors.title.message}</HelperText>
                ) : null}
              </View>
            )}
          />

          <View style={styles.dateRow}>
            <View style={{ flex: 1 }}>
              <Controller
                control={control}
                name="startDate"
                render={({ field: { value, onChange } }) => (
                  <DatePickerField
                    label="Ngày bắt đầu kỳ *"
                    value={value}
                    onChange={onChange}
                    errorText={errors.startDate?.message}
                  />
                )}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Controller
                control={control}
                name="endDate"
                render={({ field: { value, onChange } }) => (
                  <DatePickerField
                    label="Ngày kết thúc kỳ *"
                    value={value}
                    minimumDate={startDateValue}
                    onChange={onChange}
                    errorText={errors.endDate?.message}
                  />
                )}
              />
            </View>
          </View>

          <Controller
            control={control}
            name="notes"
            render={({ field: { value, onChange, onBlur } }) => (
              <TextInput
                mode="outlined"
                label="Ghi chú phiếu"
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                multiline
                numberOfLines={2}
                placeholder="Thông tin bổ sung cho kỳ đề xuất..."
              />
            )}
          />
        </View>

        {/* Line Items */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <View style={styles.itemsHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: tokens.text }]}>
                Danh sách nguyên liệu ({fields.length})
              </Text>
              <Text style={[styles.helperSub, { color: tokens.textSecondary }]}>
                Chỉ hiển thị nguyên liệu đang hoạt động khi thêm mới. Có thể chọn tùy ý số dòng.
              </Text>
            </View>
            <Button
              mode="contained-tonal"
              icon="plus"
              onPress={() => setPickerVisible(true)}
            >
              Thêm dòng
            </Button>
          </View>

          {errors.items?.message ? (
            <Text style={[styles.arrayError, { color: tokens.shortage }]}>
              {errors.items.message}
            </Text>
          ) : null}
          {errors.items?.root?.message ? (
            <Text style={[styles.arrayError, { color: tokens.shortage }]}>
              {errors.items.root.message}
            </Text>
          ) : null}

          {fields.length === 0 ? (
            <TouchableOpacity
              onPress={() => setPickerVisible(true)}
              style={[
                styles.emptyItemsBox,
                { borderColor: tokens.border, backgroundColor: tokens.surfaceMuted },
              ]}
            >
              <MaterialCommunityIcons
                name="playlist-plus"
                size={28}
                color={tokens.primary}
              />
              <Text style={[styles.emptyItemsTitle, { color: tokens.text }]}>
                Chạm để chọn nguyên liệu từ danh mục
              </Text>
              <Text style={[styles.emptyItemsSub, { color: tokens.textSecondary }]}>
                Hỗ trợ chọn nhanh nhiều nguyên liệu cùng lúc
              </Text>
            </TouchableOpacity>
          ) : (
            fields.map((fieldItem, index) => (
              <View
                key={fieldItem.id}
                style={[
                  styles.itemRowCard,
                  { backgroundColor: tokens.background, borderColor: tokens.border },
                ]}
              >
                <View style={styles.itemRowTop}>
                  <View style={styles.orderBadge}>
                    <Text style={[styles.orderNum, { color: tokens.primary }]}>
                      #{index + 1}
                    </Text>
                    <Text style={[styles.itemName, { color: tokens.text }]}>
                      {fieldItem.ingredientNameSnapshot} ({fieldItem.unitSnapshot})
                    </Text>
                  </View>

                  <View style={styles.rowBtns}>
                    <IconButton
                      icon="arrow-up"
                      size={18}
                      iconColor={tokens.textSecondary}
                      disabled={index === 0}
                      onPress={() => swap(index, index - 1)}
                    />
                    <IconButton
                      icon="arrow-down"
                      size={18}
                      iconColor={tokens.textSecondary}
                      disabled={index === fields.length - 1}
                      onPress={() => swap(index, index + 1)}
                    />
                    <IconButton
                      icon="close-circle-outline"
                      size={18}
                      iconColor={tokens.shortage}
                      onPress={() => remove(index)}
                    />
                  </View>
                </View>

                <Controller
                  control={control}
                  name={`items.${index}.proposedQuantity`}
                  render={({ field: { value, onChange, onBlur } }) => (
                    <View style={styles.field}>
                      <QuantityInput
                        dense={!isWeb}
                        label={`Số lượng đề xuất (${fieldItem.unitSnapshot}) *`}
                        value={value}
                        onChangeQuantity={onChange}
                        onBlur={onBlur}
                        placeholder="Ví dụ: 1.300 hoặc 250,5"
                        error={Boolean(errors.items?.[index]?.proposedQuantity)}
                      />
                      {errors.items?.[index]?.proposedQuantity ? (
                        <HelperText type="error">
                          {errors.items[index]?.proposedQuantity?.message}
                        </HelperText>
                      ) : null}
                    </View>
                  )}
                />

                <Controller
                  control={control}
                  name={`items.${index}.notes`}
                  render={({ field: { value, onChange, onBlur } }) => (
                    <TextInput
                      mode="outlined"
                      dense={!isWeb}
                      label="Ghi chú dòng (tùy chọn)"
                      value={value ?? ''}
                      onChangeText={onChange}
                      onBlur={onBlur}
                    />
                  )}
                />
              </View>
            ))
          )}
        </View>

        <Button
          mode="contained"
          icon="content-save-outline"
          loading={saving}
          disabled={saving}
          onPress={() => void handleSubmit(onSubmit)()}
          contentStyle={styles.submitBtnContent}
          style={styles.submitBtn}
        >
          {isEditing ? 'Lưu cập nhật & Theo dõi' : 'Lưu phiếu & Theo dõi nhập hàng'}
        </Button>
      </ScrollView>

      {/* Ingredient Picker Modal */}
      <Modal
        visible={pickerVisible}
        transparent
        animationType={isWeb ? 'fade' : 'slide'}
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={[styles.modalBackdrop, isWeb ? styles.modalBackdropWeb : null]}>
          <View
            style={[
              styles.modalSheet,
              isWeb ? styles.modalSheetWeb : null,
              {
                backgroundColor: tokens.surface,
                borderColor: tokens.border,
                paddingBottom: isWeb ? 18 : Math.max(20, insets.bottom + 12),
                paddingLeft: Math.max(20, insets.left + 12),
                paddingRight: Math.max(20, insets.right + 12),
                maxHeight: '85%',
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: tokens.text }]}>
                Chọn nguyên liệu
              </Text>
              <Button onPress={() => setPickerVisible(false)}>Xong</Button>
            </View>

            {availableToAdd.length > 0 ? (
              <Button
                mode="outlined"
                icon="playlist-check"
                style={{ marginBottom: 10 }}
                onPress={() => {
                  for (const ing of availableToAdd) {
                    append({
                      ingredientId: ing.id,
                      ingredientNameSnapshot: ing.name,
                      unitSnapshot: ing.unit,
                      proposedQuantity: '',
                      notes: '',
                    });
                  }
                  setPickerVisible(false);
                }}
              >
                Thêm tất cả ({availableToAdd.length} nguyên liệu)
              </Button>
            ) : null}

            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={isWeb}>
              {availableToAdd.length === 0 ? (
                <Text style={[styles.allAddedText, { color: tokens.textSecondary }]}>
                  Tất cả nguyên liệu đang hoạt động đã có trong phiếu.
                </Text>
              ) : (
                availableToAdd.map((ing) => (
                  <TouchableOpacity
                    key={ing.id}
                    onPress={() => {
                      append({
                        ingredientId: ing.id,
                        ingredientNameSnapshot: ing.name,
                        unitSnapshot: ing.unit,
                        proposedQuantity: '',
                        notes: '',
                      });
                    }}
                    style={[styles.pickRow, { borderBottomColor: tokens.border }]}
                  >
                    <View>
                      <Text style={[styles.pickName, { color: tokens.text }]}>
                        {ing.name}
                      </Text>
                      <Text style={[styles.pickUnit, { color: tokens.textSecondary }]}>
                        Đơn vị: {ing.unit}
                      </Text>
                    </View>
                    <MaterialCommunityIcons
                      name="plus-circle"
                      size={24}
                      color={tokens.primary}
                    />
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Snackbar
        visible={Boolean(snackError)}
        onDismiss={() => setSnackError(null)}
        duration={3200}
        wrapperStyle={{ bottom: insets.bottom }}
      >
        {snackError}
      </Snackbar>
    </KeyboardSafeView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 48,
    gap: 14,
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 10,
  },
  helperSub: {
    fontSize: 12,
    marginTop: -6,
    marginBottom: 8,
  },
  field: {
    marginBottom: 10,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 10,
  },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  arrayError: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  emptyItemsBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyItemsTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyItemsSub: {
    fontSize: 12,
  },
  itemRowCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  itemRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  orderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  orderNum: {
    fontSize: 13,
    fontWeight: '800',
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  rowBtns: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  submitBtn: {
    borderRadius: 12,
  },
  submitBtnContent: {
    height: 50,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.62)',
    justifyContent: 'flex-end',
  },
  modalBackdropWeb: {
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  modalSheetWeb: {
    borderRadius: 18,
    borderBottomWidth: 1,
    maxWidth: 540,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  allAddedText: {
    textAlign: 'center',
    padding: 20,
    fontSize: 14,
  },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  pickName: {
    fontSize: 15,
    fontWeight: '700',
  },
  pickUnit: {
    fontSize: 12,
    marginTop: 2,
  },
});
