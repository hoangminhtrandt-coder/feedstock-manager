import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStackHeader } from '@/components/common/AppStackHeader';
import { LoadingState } from '@/components/common/LoadingState';
import { AuthProvider, useAuthSession } from '@/features/authentication/AuthContext';
import { AppThemeProvider, useAppTheme } from '@/theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading } = useAuthSession();
  const { isDark, tokens } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      void SplashScreen.hideAsync();
    }
  }, [isLoading]);

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup = segments[0] === '(auth)';

    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [user, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.background }}>
        <LoadingState message="Đang khởi tạo FeedStock Manager..." />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          header: (props) => <AppStackHeader {...props} />,
          headerStyle: { backgroundColor: tokens.surface },
          headerTintColor: tokens.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: tokens.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="proposals/create"
          options={{ title: 'Phiếu đề xuất' }}
        />
        <Stack.Screen
          name="proposals/[id]"
          options={{ title: 'Theo dõi nhập nguyên liệu' }}
        />
        <Stack.Screen
          name="receipts/history"
          options={{ title: 'Lịch sử giao dịch nhập' }}
        />
        <Stack.Screen
          name="settings/sync"
          options={{ title: 'Hàng đợi đồng bộ' }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
