import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ColorValue,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/theme/ThemeProvider';

export interface AppStackHeaderProps {
  back?: {
    title?: string | undefined;
  };
  options: {
    title?: string;
    headerBackVisible?: boolean;
    headerStyle?: unknown;
    headerTintColor?: ColorValue;
    headerLeft?: (props: {
      tintColor?: ColorValue;
      canGoBack?: boolean;
      label?: string;
    }) => React.ReactNode;
    headerRight?: (props: {
      tintColor?: ColorValue;
      canGoBack?: boolean;
    }) => React.ReactNode;
  };
  navigation: {
    canGoBack: () => boolean;
    goBack: () => void;
  };
  route: {
    name: string;
  };
}

/**
 * Shared Material-style stack header so iOS renders identically to Android
 * (no "(tabs)" back label pill and no iOS 26 glass icon circles).
 */
export function AppStackHeader({
  back,
  options,
  navigation,
  route,
}: AppStackHeaderProps) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();

  const canGoBack = Boolean(back) || navigation.canGoBack();
  const showBack = options.headerBackVisible !== false && canGoBack;
  const titleText = options.title ?? route.name;
  const tintColor = options.headerTintColor ?? tokens.text;

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: tokens.surface,
          borderBottomColor: tokens.border,
          paddingTop: insets.top,
          paddingLeft: Math.max(8, insets.left),
          paddingRight: Math.max(8, insets.right),
        },
      ]}
    >
      <View style={styles.bar}>
        {options.headerLeft ? (
          options.headerLeft({ tintColor, canGoBack })
        ) : showBack ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            hitSlop={10}
            activeOpacity={0.65}
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={24}
              color={typeof tintColor === 'string' ? tintColor : tokens.text}
            />
          </TouchableOpacity>
        ) : null}

        <Text
          numberOfLines={1}
          style={[
            styles.title,
            {
              color: typeof tintColor === 'string' ? tintColor : tokens.text,
              marginLeft: showBack || options.headerLeft ? 4 : 12,
            },
          ]}
        >
          {titleText}
        </Text>

        {options.headerRight ? (
          <View style={styles.rightSlot}>
            {options.headerRight({ tintColor, canGoBack })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: Platform.OS === 'web' ? 1 : StyleSheet.hairlineWidth,
  },
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 1200 : undefined,
    alignSelf: 'center',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: 19,
    fontWeight: '700',
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
