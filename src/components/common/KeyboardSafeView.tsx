import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';

/**
 * Adaptive keyboard avoidance that handles:
 * - iOS (KeyboardAvoidingView padding)
 * - Android edge-to-edge / modals where OS adjustResize does not shrink container height
 * - Android resized windows without double-padding
 */
export function KeyboardSafeView({
  children,
  style,
  iosOffset,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  iosOffset?: number;
}) {
  const keyboardHeight = useKeyboardHeight();
  const insets = useSafeAreaInsets();
  const baseHeightRef = useRef<number>(0);
  const [currentHeight, setCurrentHeight] = useState<number>(0);
  const resolvedIosOffset = iosOffset ?? insets.top + 56;

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    if (keyboardHeight === 0 && nextHeight > baseHeightRef.current) {
      baseHeightRef.current = nextHeight;
    }
    setCurrentHeight(nextHeight);
  };

  if (Platform.OS === 'web') {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
  }

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView
        style={[{ flex: 1 }, style]}
        behavior="padding"
        keyboardVerticalOffset={resolvedIosOffset}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  const shrankBy =
    baseHeightRef.current > 0 && currentHeight > 0
      ? Math.max(0, baseHeightRef.current - currentHeight)
      : 0;
  const osAlreadyResized = keyboardHeight > 0 && shrankBy >= keyboardHeight * 0.5;
  const dynamicBottomPadding =
    keyboardHeight > 0 && !osAlreadyResized
      ? Math.max(0, keyboardHeight - insets.bottom)
      : 0;

  return (
    <View
      onLayout={handleLayout}
      style={[{ flex: 1, paddingBottom: dynamicBottomPadding }, style]}
    >
      {children}
    </View>
  );
}
