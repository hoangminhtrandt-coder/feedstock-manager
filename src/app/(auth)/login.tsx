import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { useAppTheme } from '@/theme/ThemeProvider';

export default function LoginScreen() {
  const {
    signInWithGoogle,
    isSigningIn,
    authError,
    firebaseReady,
    firebaseIssues,
    clearAuthError,
  } = useAuthSession();
  const { tokens } = useAppTheme();

  const isWeb = Platform.OS === 'web';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWeb ? styles.scrollContentWeb : null,
        ]}
        showsVerticalScrollIndicator={isWeb}
      >
        {/* Hero Card */}
        <View
          style={[
            styles.hero,
            isWeb ? styles.heroWeb : null,
            { backgroundColor: tokens.heroBg, borderColor: tokens.heroBorder },
          ]}
        >
          <View style={[styles.logoCircle, isWeb ? styles.logoCircleWeb : null]}>
            <MaterialCommunityIcons name="warehouse" size={isWeb ? 34 : 40} color="#14532D" />
          </View>
          <Text style={[styles.appName, { color: tokens.heroText }]}>FeedStock Manager</Text>
          <Text style={[styles.tagline, { color: tokens.heroSubText }]}>
            Quản lý đề xuất &amp; theo dõi nhập nguyên liệu chuyên nghiệp
          </Text>
        </View>

        {/* Sign-in Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: tokens.surface, borderColor: tokens.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: tokens.text }]}>
            Đăng nhập tài khoản
          </Text>
          <Text style={[styles.cardSubtitle, { color: tokens.textSecondary }]}>
            Dữ liệu phiếu đề xuất, danh mục nguyên liệu và lịch sử nhập hàng được bảo vệ riêng theo tài khoản Google và đồng bộ tự động qua Firebase.
          </Text>

          <View style={styles.featureList}>
            <FeatureRow
              icon="table-check"
              text="Bảng theo dõi nhập động chuẩn Excel theo từng ngày"
            />
            <FeatureRow
              icon="cloud-sync-outline"
              text="Lưu cục bộ SQLite khi mất mạng, tự đồng bộ khi có Internet"
            />
            <FeatureRow
              icon="file-excel-outline"
              text="Xuất báo cáo Excel (.xlsx) và PDF A4 nhanh chóng"
            />
          </View>

          {authError ? (
            <View
              style={[
                styles.alertBox,
                { backgroundColor: tokens.shortageSoft, borderColor: tokens.shortage },
              ]}
            >
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={20}
                color={tokens.shortage}
              />
              <Text style={[styles.alertText, { color: tokens.shortage }]}>
                {authError}
              </Text>
              <Button compact onPress={clearAuthError} textColor={tokens.shortage}>
                Đóng
              </Button>
            </View>
          ) : null}

          {!firebaseReady ? (
            <View
              style={[
                styles.configWarning,
                { backgroundColor: tokens.warningSoft, borderColor: tokens.warning },
              ]}
            >
              <Text style={[styles.configTitle, { color: tokens.warning }]}>
                Chưa cấu hình biến môi trường Firebase (.env)
              </Text>
              {firebaseIssues.map((issue) => (
                <Text key={issue} style={[styles.configItem, { color: tokens.text }]}>
                  • {issue}
                </Text>
              ))}
              <Text style={[styles.configHint, { color: tokens.textSecondary }]}>
                Sao chép `.env.example` thành `.env`, điền cấu hình từ Firebase Console và khởi động lại Expo.
              </Text>
            </View>
          ) : null}

          <Button
            mode="contained"
            icon="google"
            onPress={() => void signInWithGoogle()}
            loading={isSigningIn}
            disabled={isSigningIn}
            contentStyle={styles.googleBtnContent}
            labelStyle={styles.googleBtnLabel}
            style={styles.googleBtn}
          >
            Continue with Google
          </Button>

          <Text style={[styles.securityNote, { color: tokens.textSecondary }]}>
            Xác thực an toàn qua Firebase Authentication &amp; Google Sign-In. Ứng dụng không lưu mật khẩu Google của bạn.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FeatureRow({
  icon,
  text,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  text: string;
}) {
  const { tokens } = useAppTheme();
  return (
    <View style={styles.featureRow}>
      <View style={[styles.featureIcon, { backgroundColor: tokens.primarySoft }]}>
        <MaterialCommunityIcons name={icon} size={18} color={tokens.primary} />
      </View>
      <Text style={[styles.featureText, { color: tokens.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
    gap: 18,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  scrollContentWeb: {
    paddingVertical: 16,
    gap: 14,
  },
  hero: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  heroWeb: {
    borderRadius: 20,
    paddingVertical: 20,
    paddingHorizontal: 22,
  },
  logoCircle: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  logoCircleWeb: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginBottom: 10,
  },
  appName: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  tagline: {
    color: '#DCFCE7',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  cardSubtitle: {
    fontSize: 14,
    marginTop: 6,
    lineHeight: 20,
  },
  featureList: {
    marginTop: 18,
    marginBottom: 18,
    gap: 12,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  configWarning: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
    gap: 4,
  },
  configTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  configItem: {
    fontSize: 12,
  },
  configHint: {
    fontSize: 11,
    marginTop: 4,
  },
  googleBtn: {
    borderRadius: 12,
  },
  googleBtnContent: {
    height: 52,
  },
  googleBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  securityNote: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 17,
  },
});
