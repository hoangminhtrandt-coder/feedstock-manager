import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IconButton, Switch } from 'react-native-paper';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Ingredient } from '@/types';
import { formatDateVN } from '@/utils/date';

export function IngredientCard({
  ingredient,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  ingredient: Ingredient;
  onEdit: (ingredient: Ingredient) => void;
  onToggleActive: (ingredient: Ingredient) => void;
  onDelete: (ingredient: Ingredient) => void;
}) {
  const { tokens } = useAppTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
          opacity: ingredient.isActive ? 1 : 0.72,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.left}
        activeOpacity={0.75}
        onPress={() => onEdit(ingredient)}
      >
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: ingredient.isActive ? tokens.primarySoft : tokens.surfaceMuted,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="grain"
            size={22}
            color={ingredient.isActive ? tokens.primary : tokens.textSecondary}
          />
        </View>
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: tokens.text }]}>{ingredient.name}</Text>
            <View
              style={[
                styles.unitChip,
                { backgroundColor: tokens.surfaceMuted },
              ]}
            >
              <Text style={[styles.unitText, { color: tokens.textSecondary }]}>
                {ingredient.unit}
              </Text>
            </View>
          </View>
          <Text style={[styles.meta, { color: tokens.textSecondary }]}>
            {ingredient.isActive ? 'Đang hoạt động' : 'Đã ngừng sử dụng'} • Cập nhật{' '}
            {formatDateVN(ingredient.updatedAt)}
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.actions}>
        <Switch
          value={ingredient.isActive}
          onValueChange={() => onToggleActive(ingredient)}
          color={tokens.primary}
        />
        <IconButton
          icon="pencil-outline"
          size={20}
          iconColor={tokens.textSecondary}
          onPress={() => onEdit(ingredient)}
          accessibilityLabel="Sửa tên nguyên liệu"
        />
        <IconButton
          icon="trash-can-outline"
          size={20}
          iconColor={tokens.shortage}
          onPress={() => onDelete(ingredient)}
          accessibilityLabel="Xóa nguyên liệu"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
  },
  unitChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  unitText: {
    fontSize: 11,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    marginTop: 3,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
