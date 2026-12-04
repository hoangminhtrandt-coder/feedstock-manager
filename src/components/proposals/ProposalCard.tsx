import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IconButton, Menu } from 'react-native-paper';
import { ProposalStatusBadge, SyncBadge } from '@/components/common/StatusBadge';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProposalWithSummary } from '@/types';
import { formatDateVN } from '@/utils/date';
import { formatKg } from '@/utils/number';

export function ProposalCard({
  proposal,
  onPress,
  onEdit,
  onClone,
  onDelete,
}: {
  proposal: ProposalWithSummary;
  onPress: () => void;
  onEdit: () => void;
  onClone: () => void;
  onDelete: () => void;
}) {
  const { tokens } = useAppTheme();
  const [menuVisible, setMenuVisible] = React.useState(false);

  const progress =
    proposal.totalProposed > 0
      ? Math.min(1, proposal.totalReceived / proposal.totalProposed)
      : 0;
  const uniqueUnits = Array.from(
    new Set(proposal.items.map((item) => item.unitSnapshot).filter(Boolean))
  );
  const unitSuffix = uniqueUnits.length === 1 ? ` ${uniqueUnits[0]}` : '';

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: tokens.surface, borderColor: tokens.border },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.codeWrap}>
          <Text style={[styles.code, { color: tokens.primary }]}>{proposal.code}</Text>
          <ProposalStatusBadge status={proposal.computedStatus} />
          {proposal.syncStatus !== 'synced' ? <SyncBadge status={proposal.syncStatus} /> : null}
        </View>
        <Menu
          visible={menuVisible}
          onDismiss={() => setMenuVisible(false)}
          contentStyle={{
            backgroundColor: tokens.surfaceElevated,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: tokens.border,
          }}
          anchor={
            <IconButton
              icon="dots-vertical"
              size={20}
              iconColor={tokens.textSecondary}
              onPress={() => setMenuVisible(true)}
            />
          }
        >
          <Menu.Item
            leadingIcon="table-eye"
            onPress={() => {
              setMenuVisible(false);
              onPress();
            }}
            title="Bảng theo dõi nhập"
          />
          <Menu.Item
            leadingIcon="pencil-outline"
            onPress={() => {
              setMenuVisible(false);
              onEdit();
            }}
            title="Chỉnh sửa phiếu"
          />
          <Menu.Item
            leadingIcon="content-copy"
            onPress={() => {
              setMenuVisible(false);
              onClone();
            }}
            title="Sao chép phiếu cũ"
          />
          <Menu.Item
            leadingIcon="trash-can-outline"
            titleStyle={{ color: tokens.shortage }}
            onPress={() => {
              setMenuVisible(false);
              onDelete();
            }}
            title="Xóa phiếu"
          />
        </Menu>
      </View>

      <Text style={[styles.title, { color: tokens.text }]} numberOfLines={2}>
        {proposal.title}
      </Text>

      <View style={styles.metaRow}>
        <MaterialCommunityIcons
          name="calendar-range"
          size={15}
          color={tokens.textSecondary}
        />
        <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
          Kỳ: {formatDateVN(proposal.startDate)} - {formatDateVN(proposal.endDate)}
        </Text>
        <Text style={[styles.metaText, { color: tokens.textSecondary }]}>
          • {proposal.items.length} nguyên liệu
        </Text>
      </View>

      <View style={[styles.progressTrack, { backgroundColor: tokens.surfaceMuted }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.round(progress * 100)}%`,
              backgroundColor:
                proposal.computedStatus === 'completed' ? tokens.sufficient : tokens.info,
            },
          ]}
        />
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Đề xuất</Text>
          <Text style={[styles.statVal, { color: tokens.text }]}>
            {formatKg(proposal.totalProposed)}
            {unitSuffix}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Đã nhập</Text>
          <Text style={[styles.statVal, { color: tokens.info }]}>
            {formatKg(proposal.totalReceived)}
            {unitSuffix}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statLabel, { color: tokens.textSecondary }]}>Thiếu / Dư</Text>
          <Text
            style={[
              styles.statVal,
              {
                color:
                  proposal.totalShortage > 0
                    ? tokens.shortage
                    : proposal.totalSurplus > 0
                      ? tokens.surplus
                      : tokens.sufficient,
              },
            ]}
          >
            {proposal.totalShortage > 0
              ? `-${formatKg(proposal.totalShortage)}`
              : proposal.totalSurplus > 0
                ? `+${formatKg(proposal.totalSurplus)}`
                : 'Đủ'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  codeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    flex: 1,
  },
  code: {
    fontSize: 12,
    fontWeight: '800',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  metaText: {
    fontSize: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statItem: {
    flex: 1,
  },
  statLabel: {
    fontSize: 11,
  },
  statVal: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
});
