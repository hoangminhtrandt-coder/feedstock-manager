import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Button, HelperText, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerField } from '@/components/common/DatePickerField';
import { QuantityInput } from '@/components/common/QuantityInput';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import {
  receiptFormSchema,
  type ReceiptFormInput,
  type ReceiptFormValues,
} from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalItem, Receipt } from '@/types';
import { getTodayDateKey } from '@/utils/date';
import { formatQuantityForInput } from '@/utils/number';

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
  const keyboardHeight = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();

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
        quantity: formatQuantityForInput(editingReceipt.quantity),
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

  const isWeb = Platform.OS === 'web';
  const sheetMaxHeight = isWeb
    ? Math.min(Math.max(360, windowHeight - 48), 660)
    : keyboardHeight > 0
      ? Math.max(260, windowHeight - keyboardHeight - insets.top - 16)
      : windowHeight * 0.88;

  const sheetContent = (
    <View
      style={[
        styles.backdrop,
        isWeb ? styles.backdropWeb : null,
        Platform.OS === 'android' && keyboardHeight > 0
          ? { paddingBottom: keyboardHeight }
          : null,
      ]}
    >
      <View
        style={[
          styles.sheet,
          isWeb ? styles.sheetWeb : null,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.border,
            maxHeight: sheetMaxHeight,
            paddingBottom: isWeb
              ? 18
              : Math.max(20, keyboardHeight > 0 ? 12 : insets.bottom + 12),
            paddingLeft: Math.max(20, insets.left + 12),
            paddingRight: Math.max(20, insets.right + 12),
          },
        ]}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: tokens.text }]}>
            {editingReceipt ? 'Chỉnh sửa giao dịch nhập' : '+ Nhập nguyên liệu'}
          </Text>
          <Button onPress={onDismiss} disabled={saving}>
            Đóng
          </Button>
        </View>

        <ScrollView
          style={styles.formScroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={isWeb}
        >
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
                  <QuantityInput
                    label={`Số lượng nhập (${selectedItem?.unitSnapshot ?? 'Kg'}) *`}
                    value={value}
                    onChangeQuantity={onChange}
                    onBlur={onBlur}
                    placeholder="Ví dụ: 1.300 hoặc 250,5"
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

        </ScrollView>

        {serverError ? (
          <Text style={[styles.serverError, { color: tokens.shortage }]}>
            {serverError}
          </Text>
        ) : null}

        <View style={[styles.footer, { borderTopColor: tokens.border }]}>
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
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isWeb ? 'fade' : 'slide'}
      onRequestClose={onDismiss}
    >
      {Platform.OS === 'ios' ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {sheetContent}
        </KeyboardAvoidingView>
      ) : (
        sheetContent
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.62)',
    justifyContent: 'flex-end',
  },
  backdropWeb: {
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetWeb: {
    borderRadius: 18,
    borderBottomWidth: 1,
    maxWidth: 560,
  },
  formScroll: {
    flexShrink: 1,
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
    paddingTop: 12,
    borderTopWidth: 1,
  },
  saveBtnContent: {
    height: 48,
  },
});
