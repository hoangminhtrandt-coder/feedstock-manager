import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme } from '@/theme/ThemeProvider';

export function EmptyState({
  icon = 'clipboard-text-outline',
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { tokens } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: tokens.surface, borderColor: tokens.border },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: tokens.primarySoft }]}>
        <MaterialCommunityIcons name={icon} size={32} color={tokens.primary} />
      </View>
      <Text style={[styles.title, { color: tokens.text }]}>{title}</Text>
      {description ? (
        <Text style={[styles.desc, { color: tokens.textSecondary }]}>{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button mode="contained" onPress={onAction} style={styles.btn}>
          {actionLabel}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    marginVertical: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  desc: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  btn: {
    marginTop: 16,
  },
});
