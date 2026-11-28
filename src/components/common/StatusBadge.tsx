import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  INGREDIENT_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  SYNC_STATUS_LABELS,
} from '@/constants';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { IngredientTrackingStatus, ProposalStatus, SyncStatus } from '@/types';

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  const { tokens } = useAppTheme();
  const isCompleted = status === 'completed';

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: isCompleted ? tokens.badgeSufficientBg : tokens.badgeInfoBg,
        },
      ]}
    >
      <Text
        style={[
          styles.text,
          { color: isCompleted ? tokens.badgeSufficientText : tokens.badgeInfoText },
        ]}
      >
        {PROPOSAL_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

export function IngredientStatusBadge({
  status,
  customLabel,
}: {
  status: IngredientTrackingStatus;
  customLabel?: string;
}) {
  const { tokens } = useAppTheme();

  let bg: string = tokens.surfaceMuted;
  let fg: string = tokens.textSecondary;

  switch (status) {
    case 'not_received':
    case 'in_progress':
      bg = tokens.badgeShortageBg;
      fg = tokens.badgeShortageText;
      break;
    case 'sufficient':
      bg = tokens.badgeSufficientBg;
      fg = tokens.badgeSufficientText;
      break;
    case 'surplus':
      bg = tokens.badgeSurplusBg;
      fg = tokens.badgeSurplusText;
      break;
  }

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>
        {customLabel ?? INGREDIENT_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

export function SyncBadge({ status }: { status: SyncStatus }) {
  const { tokens } = useAppTheme();

  const bg =
    status === 'synced'
      ? tokens.badgeSufficientBg
      : status === 'pending'
        ? tokens.badgeWarningBg
        : tokens.badgeShortageBg;

  const fg =
    status === 'synced'
      ? tokens.badgeSufficientText
      : status === 'pending'
        ? tokens.badgeWarningText
        : tokens.badgeShortageText;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{SYNC_STATUS_LABELS[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});
