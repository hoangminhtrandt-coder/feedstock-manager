import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button, HelperText, TextInput } from 'react-native-paper';
import { DatePickerField } from '@/components/common/DatePickerField';
import {
  receiptFormSchema,
  type ReceiptFormInput,
  type ReceiptFormValues,
} from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalItem, Receipt } from '@/types';
import { getTodayDateKey } from '@/utils/date';

export function ReceiptFormModal({
  visible,
  items,
  editingReceipt,
  initialIngredientId,
  saving,
  serverError,
  onSubmit,
  onDismiss,
}: {
  visible: boolean;
  items: ProposalItem[];
  editingReceipt?: Receipt | null;
  initialIngredientId?: string | null;
  saving: boolean;
  serverError: string | null;
  onSubmit: (values: ReceiptFormValues & { item: ProposalItem }) => void;
  onDismiss: () => void;
}) {
  const { tokens } = useAppTheme();

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ReceiptFormInput, unknown, ReceiptFormValues>({
    resolver: zodResolver(receiptFormSchema),
    defaultValues: {
      receiptDate: getTodayDateKey(),
      ingredientId: '',
      quantity: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!visible) return;
    if (editingReceipt) {
      reset({
        receiptDate: editingReceipt.receiptDate,
        ingredientId: editingReceipt.ingredientId,
        quantity: String(editingReceipt.quantity),
        notes: editingReceipt.notes,
      });
    } else {
      reset({
        receiptDate: getTodayDateKey(),
        ingredientId: initialIngredientId ?? items[0]?.ingredientId ?? '',
        quantity: '',
        notes: '',
      });
    }
  }, [visible, editingReceipt, initialIngredientId, items, reset]);

  const selectedIngredientId = watch('ingredientId');

  const handleValidSubmit = (values: ReceiptFormValues) => {
    const matchedItem = items.find((i) => i.ingredientId === values.ingredientId);
    if (!matchedItem) return;
    onSubmit({ ...values, item: matchedItem });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: tokens.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: tokens.text }]}>
              {editingReceipt ? 'Chỉnh sửa giao dịch nhập' : '+ Nhập nguyên liệu'}
            </Text>
            <Button onPress={onDismiss} disabled={saving}>
              Đóng
            </Button>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Controller
              control={control}
              name="receiptDate"
              render={({ field: { value, onChange } }) => (
                <DatePickerField
                  label="Ngày nhập *"
                  value={value}
                  onChange={onChange}
                  errorText={errors.receiptDate?.message}
                />
              )}
            />

            <Text style={[styles.sectionLabel, { color: tokens.textSecondary }]}>
              Chọn nguyên liệu trong phiếu *
            </Text>
            <Controller
              control={control}
              name="ingredientId"
              render={({ field: { value, onChange } }) => (
                <View style={styles.chipWrap}>
                  {items.map((item) => {
                    const active = value === item.ingredientId;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        activeOpacity={0.75}
                        onPress={() => onChange(item.ingredientId)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? tokens.primary : tokens.surfaceMuted,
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
                          {item.ingredientNameSnapshot} ({item.unitSnapshot})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            />
            {errors.ingredientId ? (
              <HelperText type="error">{errors.ingredientId.message}</HelperText>
            ) : null}

            <Controller
              control={control}
              name="quantity"
              render={({ field: { value, onChange, onBlur } }) => {
                const selectedItem = items.find(
                  (i) => i.ingredientId === selectedIngredientId
                );
                return (
                  <View style={styles.inputWrap}>
                    <TextInput
                      mode="outlined"
                      label={`Số lượng nhập (${selectedItem?.unitSnapshot ?? 'Kg'}) *`}
                      value={typeof value === 'number' ? String(value) : value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      keyboardType="decimal-pad"
                      placeholder="Ví dụ: 500 hoặc 125.5"
                      error={Boolean(errors.quantity)}
                    />
                    {errors.quantity ? (
                      <HelperText type="error">{errors.quantity.message}</HelperText>
                    ) : null}
                  </View>
                );
              }}
            />

            <Controller
              control={control}
              name="notes"
              render={({ field: { value, onChange, onBlur } }) => (
                <View style={styles.inputWrap}>
                  <TextInput
                    mode="outlined"
                    label="Ghi chú giao dịch"
                    value={value ?? ''}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder="Số xe, nhà cung cấp, chất lượng..."
                    multiline
                    numberOfLines={2}
                    error={Boolean(errors.notes)}
                  />
                  {errors.notes ? (
                    <HelperText type="error">{errors.notes.message}</HelperText>
                  ) : null}
                </View>
              )}
            />

            {serverError ? (
              <Text style={[styles.serverError, { color: tokens.shortage }]}>
                {serverError}
              </Text>
            ) : null}

            <View style={styles.footer}>
              <Button
                mode="contained"
                onPress={() => void handleSubmit(handleValidSubmit)()}
                loading={saving}
                disabled={saving}
                contentStyle={styles.saveBtnContent}
              >
                {editingReceipt ? 'Lưu thay đổi' : 'Lưu giao dịch nhập'}
              </Button>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputWrap: {
    marginBottom: 10,
  },
  serverError: {
    fontSize: 13,
    marginBottom: 8,
  },
  footer: {
    marginTop: 8,
    marginBottom: 12,
  },
  saveBtnContent: {
    height: 48,
  },
});
