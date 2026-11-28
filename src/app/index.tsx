import { Redirect } from 'expo-router';
import React from 'react';
import { LoadingState } from '@/components/common/LoadingState';
import { useAuthSession } from '@/features/authentication/AuthContext';

export default function IndexRedirect() {
  const { user, isLoading } = useAuthSession();

  if (isLoading) {
    return <LoadingState message="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  return <Redirect href="/(tabs)" />;
}
