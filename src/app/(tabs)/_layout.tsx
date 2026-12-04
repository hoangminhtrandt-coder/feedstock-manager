import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const { tokens } = useAppTheme();
  const { syncStatus, triggerManualSync } = useAuthSession();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const bottomInset = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: tokens.surface,
          borderBottomColor: tokens.border,
          borderBottomWidth: isWeb ? 1 : StyleSheet.hairlineWidth,
        },
        headerTintColor: tokens.text,
        headerTitleAlign: 'left',
        headerTitleStyle: {
          fontSize: 19,
          fontWeight: '700',
          color: tokens.text,
        },
        headerShadowVisible: false,
        headerRight: isWeb
          ? () => (
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={syncStatus.isSyncing}
                onPress={() => void triggerManualSync()}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginRight: 16,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: tokens.border,
                  backgroundColor: tokens.surfaceMuted,
                  opacity: syncStatus.isSyncing ? 0.65 : 1,
                }}
              >
                <MaterialCommunityIcons
                  name={syncStatus.isOnline ? 'cloud-sync-outline' : 'cloud-off-outline'}
                  size={17}
                  color={syncStatus.isOnline ? tokens.primary : tokens.warning}
                />
                <Text
                  style={{
                    color: tokens.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {syncStatus.isSyncing
                    ? 'Đang đồng bộ...'
                    : syncStatus.pendingCount > 0
                      ? `Đồng bộ (${syncStatus.pendingCount})`
                      : 'Đồng bộ'}
                </Text>
              </TouchableOpacity>
            )
          : undefined,
        tabBarActiveTintColor: tokens.primary,
        tabBarInactiveTintColor: tokens.textSecondary,
        tabBarLabelPosition: 'below-icon',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: tokens.surface,
          borderTopColor: tokens.border,
          borderTopWidth: isWeb ? 1 : StyleSheet.hairlineWidth,
          height: isWeb ? 68 : 56 + bottomInset,
          paddingBottom: isWeb ? 8 : bottomInset,
          paddingTop: isWeb ? 6 : 6,
        },
        tabBarItemStyle: isWeb
          ? {
              maxWidth: 200,
              paddingVertical: 2,
            }
          : undefined,
        tabBarLabelStyle: {
          fontSize: isWeb ? 12 : 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="home-variant-outline"
              color={typeof color === 'string' ? color : tokens.primary}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="proposals"
        options={{
          title: 'Phiếu',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="file-document-multiple-outline"
              color={typeof color === 'string' ? color : tokens.primary}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="statistics"
        options={{
          title: 'Thống kê',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="chart-box-outline"
              color={typeof color === 'string' ? color : tokens.primary}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ingredients"
        options={{
          title: 'Danh mục',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="sprout-outline"
              color={typeof color === 'string' ? color : tokens.primary}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Tài khoản',
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons
              name="account-circle-outline"
              color={typeof color === 'string' ? color : tokens.primary}
              size={size}
            />
          ),
        }}
      />
    </Tabs>
  );
}
