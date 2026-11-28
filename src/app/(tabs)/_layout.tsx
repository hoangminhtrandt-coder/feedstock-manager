import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function TabsLayout() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: tokens.surface,
          borderBottomColor: tokens.border,
          borderBottomWidth: StyleSheet.hairlineWidth,
        },
        headerTintColor: tokens.text,
        headerTitleAlign: 'left',
        headerTitleStyle: {
          fontSize: 19,
          fontWeight: '700',
          color: tokens.text,
        },
        headerShadowVisible: false,
        tabBarActiveTintColor: tokens.primary,
        tabBarInactiveTintColor: tokens.textSecondary,
        tabBarLabelPosition: 'below-icon',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: tokens.surface,
          borderTopColor: tokens.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 56 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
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
