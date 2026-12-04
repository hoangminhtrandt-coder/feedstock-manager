import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Button } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingState } from '@/components/common/LoadingState';
import { SyncStatusBanner } from '@/components/common/SyncStatusBanner';
import { ProposalCard } from '@/components/proposals/ProposalCard';
import { useAuthSession } from '@/features/authentication/AuthContext';
import {
  cloneProposal,
  deleteProposal,
} from '@/features/proposals/proposalService';
import { computeDashboardKpis } from '@/features/statistics/statisticsService';
import { useIngredients } from '@/hooks/useIngredients';
import { useProposals } from '@/hooks/useProposals';
import { useAppTheme } from '@/theme/ThemeProvider';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';

export default function HomeDashboardScreen() {
  const router = useRouter();
  const { user, triggerManualSync, notifyLocalDataChanged } = useAuthSession();
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isLandscape = width > height;
  const kpiCardWidth = isLandscape ? '23.8%' : '48.5%';
  const { proposals, loading: loadingProposals, reload: reloadProposals } = useProposals();
  const { ingredients, loading: loadingIngredients, reload: reloadIngredients } = useIngredients();
  const [refreshing, setRefreshing] = useState(false);
  const [deletingProposalId, setDeletingProposalId] = useState<string | null>(null);

  const kpis = useMemo(
    () => computeDashboardKpis(proposals, ingredients),
    [proposals, ingredients]
  );

  const activeProposals = useMemo(
    () => proposals.filter((p) => p.computedStatus === 'in_progress').slice(0, 5),
    [proposals]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await triggerManualSync();
      await Promise.all([reloadProposals(), reloadIngredients()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (loadingProposals || loadingIngredients) {
    return <LoadingState message="Đang tải tổng quan kho nguyên liệu..." />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.background }}
      contentContainerStyle={[
        styles.content,
        {
          paddingLeft: Math.max(16, insets.left + 8),
          paddingRight: Math.max(16, insets.right + 8),
        },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
      }
    >
      {/* Header Welcome */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: tokens.heroBg, borderColor: tokens.heroBorder },
        ]}
      >
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.greeting, { color: tokens.heroSubText }]}>Xin chào,</Text>
            <Text style={[styles.userName, { color: tokens.heroText }]} numberOfLines={1}>
              {user?.displayName ?? 'Người dùng'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push('/receipts/history')}
            style={[styles.historyChip, { backgroundColor: tokens.heroChipBg }]}
          >
            <MaterialCommunityIcons name="history" size={16} color={tokens.heroText} />
            <Text style={[styles.historyChipText, { color: tokens.heroText }]}>
              Lịch sử nhập
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={[styles.heroSub, { color: tokens.heroSubText }]}>
          Theo dõi tiến độ nhập nguyên liệu theo từng kỳ đề xuất chính xác và đồng bộ đa thiết bị.
        </Text>
      </View>

      <SyncStatusBanner />

      {/* 4 KPI Summary Cards */}
      <View style={styles.kpiGrid}>
        <KpiCard
          label="Tổng số phiếu"
          value={kpis.totalProposals}
          icon="file-document-outline"
          color={tokens.primary}
          softColor={tokens.primarySoft}
          cardWidth={kpiCardWidth}
          onPress={() => router.push('/(tabs)/proposals')}
        />
        <KpiCard
          label="Phiếu đang nhập"
          value={kpis.inProgressProposals}
          icon="truck-delivery-outline"
          color={tokens.info}
          softColor={tokens.infoSoft}
          cardWidth={kpiCardWidth}
          onPress={() => router.push('/(tabs)/proposals')}
        />
        <KpiCard
          label="Phiếu hoàn thành"
          value={kpis.completedProposals}
          icon="check-circle-outline"
          color={tokens.sufficient}
          softColor={tokens.sufficientSoft}
          cardWidth={kpiCardWidth}
          onPress={() => router.push('/(tabs)/proposals')}
        />
        <KpiCard
          label="Nguyên liệu quản lý"
          value={kpis.activeIngredientsCount}
          icon="sprout-outline"
          color={tokens.surplus}
          softColor={tokens.surplusSoft}
          cardWidth={kpiCardWidth}
          onPress={() => router.push('/(tabs)/ingredients')}
        />
      </View>

      {/* Quick Actions */}
      <View style={styles.quickActions}>
        <Button
          mode="contained"
          icon="plus"
          onPress={() => router.push('/proposals/create')}
          style={styles.quickBtn}
          contentStyle={styles.quickBtnContent}
        >
          Tạo phiếu đề xuất
        </Button>
        <Button
          mode="outlined"
          icon="chart-bar"
          onPress={() => router.push('/(tabs)/statistics')}
          style={styles.quickBtn}
          contentStyle={styles.quickBtnContent}
        >
          Xem biểu đồ
        </Button>
      </View>

      {/* Active Proposals Section */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: tokens.text }]}>
          Phiếu đang theo dõi nhập ({kpis.inProgressProposals})
        </Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/proposals')}>
          <Text style={[styles.seeAll, { color: tokens.primary }]}>Xem tất cả</Text>
        </TouchableOpacity>
      </View>

      {activeProposals.length === 0 ? (
        <EmptyState
          icon="clipboard-check-outline"
          title={
            proposals.length === 0
              ? 'Chưa có phiếu đề xuất nào'
              : 'Tất cả phiếu đã hoàn thành'
          }
          description={
            proposals.length === 0
              ? 'Bắt đầu bằng việc tạo phiếu đề xuất nguyên liệu đầu tiên của bạn.'
              : 'Nhấn "Tạo phiếu đề xuất" để mở kỳ nhập nguyên liệu mới.'
          }
          actionLabel="Tạo phiếu mới"
          onAction={() => router.push('/proposals/create')}
        />
      ) : (
        activeProposals.map((proposal) => (
          <ProposalCard
            key={proposal.id}
            proposal={proposal}
            onPress={() => router.push(`/proposals/${proposal.id}`)}
            onEdit={() =>
              router.push({
                pathname: '/proposals/create',
                params: { editId: proposal.id },
              })
            }
            onClone={async () => {
              if (!user) return;
              const cloned = await cloneProposal(user.uid, proposal.id, user.displayName);
              notifyLocalDataChanged();
              router.push(`/proposals/${cloned.id}`);
            }}
            onDelete={() => setDeletingProposalId(proposal.id)}
          />
        ))
      )}

      <ConfirmDialog
        visible={Boolean(deletingProposalId)}
        title="Xác nhận xóa phiếu"
        message="Phiếu đề xuất và toàn bộ giao dịch nhập của phiếu này sẽ bị xóa. Hành động không thể hoàn tác."
        destructive
        confirmLabel="Xóa phiếu"
        onDismiss={() => setDeletingProposalId(null)}
        onConfirm={async () => {
          if (!user || !deletingProposalId) return;
          await deleteProposal(user.uid, deletingProposalId);
          setDeletingProposalId(null);
          notifyLocalDataChanged();
        }}
      />
    </ScrollView>
  );
}

function KpiCard({
  label,
  value,
  icon,
  color,
  softColor,
  cardWidth,
  onPress,
}: {
  label: string;
  value: number;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  softColor: string;
  cardWidth: `${number}%`;
  onPress: () => void;
}) {
  const { tokens } = useAppTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.78}
      onPress={onPress}
      style={[
        styles.kpiCard,
        Platform.OS === 'web'
          ? styles.kpiCardWeb
          : {
              width: cardWidth,
            },
        {
          backgroundColor: tokens.surface,
          borderColor: tokens.border,
        },
      ]}
    >
      <View style={[styles.kpiIcon, { backgroundColor: softColor }]}>
        <MaterialCommunityIcons name={icon} size={20} color={color} />
      </View>
      <Text style={[styles.kpiValue, { color: tokens.text }]}>{value}</Text>
      <Text style={[styles.kpiLabel, { color: tokens.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    marginBottom: 14,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greeting: {
    color: '#BBF7D0',
    fontSize: 13,
    fontWeight: '600',
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  historyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  historyChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  heroSub: {
    color: '#DCFCE7',
    fontSize: 13,
    marginTop: 10,
    lineHeight: 18,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  kpiCardWeb: {
    width: undefined,
    flex: 1,
    minWidth: 190,
  },
  kpiIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  quickActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  quickBtn: {
    flex: 1,
    borderRadius: 12,
  },
  quickBtnContent: {
    height: 46,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '700',
  },
});
