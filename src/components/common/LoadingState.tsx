import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';
import { useAppTheme } from '@/theme/ThemeProvider';

export function LoadingState({ message = 'Đang tải dữ liệu...' }: { message?: string }) {
  const { tokens } = useAppTheme();

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={tokens.primary} />
      <Text style={[styles.text, { color: tokens.textSecondary }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
  },
});
