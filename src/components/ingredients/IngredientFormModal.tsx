import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button, Dialog, HelperText, Portal, TextInput } from 'react-native-paper';
import { DEFAULT_UNIT } from '@/constants';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import {
  ingredientFormSchema,
  type IngredientFormInput,
  type IngredientFormValues,
} from '@/schemas';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Ingredient } from '@/types';

export function IngredientFormModal({
  visible,
  editingIngredient,
  saving,
  serverError,
  onSubmit,
  onDismiss,
}: {
  visible: boolean;
  editingIngredient: Ingredient | null;
  saving: boolean;
  serverError: string | null;
  onSubmit: (values: IngredientFormValues) => void;
  onDismiss: () => void;
}) {
  const { tokens } = useAppTheme();
  const keyboardHeight = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<IngredientFormInput, unknown, IngredientFormValues>({
    resolver: zodResolver(ingredientFormSchema),
    defaultValues: {
      name: '',
      unit: DEFAULT_UNIT,
    },
  });

  useEffect(() => {
    if (visible) {
      reset({
        name: editingIngredient?.name ?? '',
        unit: editingIngredient?.unit ?? DEFAULT_UNIT,
      });
    }
  }, [visible, editingIngredient, reset]);

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onDismiss}
        style={[
          styles.dialog,
          {
            backgroundColor: tokens.surface,
            borderColor: tokens.border,
          },
          Platform.OS !== 'web' && keyboardHeight > 0
            ? {
                marginBottom: Math.min(
                  keyboardHeight * (Platform.OS === 'ios' ? 0.55 : 0.45),
                  Math.max(0, windowHeight * 0.35)
                ),
              }
            : null,
        ]}
      >
        <Dialog.Title style={{ color: tokens.text }}>
          {editingIngredient ? 'Cập nhật nguyên liệu' : 'Thêm nguyên liệu mới'}
        </Dialog.Title>
        <Dialog.Content>
          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.field}>
                <TextInput
                  mode="outlined"
                  label="Tên nguyên liệu *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={Boolean(errors.name)}
                  placeholder="Ví dụ: Khô dầu đậu nành"
                  autoFocus
                />
                {errors.name ? (
                  <HelperText type="error">{errors.name.message}</HelperText>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="unit"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.field}>
                <TextInput
                  mode="outlined"
                  label="Đơn vị tính *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={Boolean(errors.unit)}
                />
                {errors.unit ? (
                  <HelperText type="error">{errors.unit.message}</HelperText>
                ) : null}
              </View>
            )}
          />

          {serverError ? (
            <Text style={[styles.serverError, { color: tokens.shortage }]}>
              {serverError}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss} disabled={saving}>
            Hủy
          </Button>
          <Button
            mode="contained"
            loading={saving}
            disabled={saving}
            onPress={() => void handleSubmit(onSubmit)()}
          >
            {editingIngredient ? 'Lưu thay đổi' : 'Thêm mới'}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    borderRadius: 18,
    borderWidth: 1,
    width: '92%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  field: {
    marginBottom: 8,
  },
  serverError: {
    fontSize: 13,
    marginTop: 4,
  },
});
