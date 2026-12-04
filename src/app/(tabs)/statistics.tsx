import React, { useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DatePickerField } from '@/components/common/DatePickerField';
import { LoadingState } from '@/components/common/LoadingState';
import { ChartSection } from '@/components/dashboard/ChartSection';
import { PERIOD_FILTER_LABELS } from '@/constants';
import { computeStatisticsDataset } from '@/features/statistics/statisticsService';
import { useIngredients } from '@/hooks/useIngredients';
import { useProposals } from '@/hooks/useProposals';
import { useReceipts } from '@/hooks/useReceipts';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { PeriodFilterPreset } from '@/types';
import { formatDateVN, getTodayDateKey } from '@/utils/date';

const PERIOD_OPTIONS: PeriodFilterPreset[] = [
  'today',
  'last_7_days',
  'current_month',
  'previous_month',
  'current_year',
  'custom',
];

export default function StatisticsScreen() {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const { proposals, loading: loadingP } = useProposals();
  const { ingredients, loading: loadingI } = useIngredients();
  const { receipts, loading: loadingR } = useReceipts();

  const today = getTodayDateKey();
  const [preset, setPreset] = useState<PeriodFilterPreset>('current_month');
  const [customStart, setCustomStart] = useState(today);
  const [customEnd, setCustomEnd] = useState(today);
  const [selectedIngredientId, setSelectedIngredientId] = useState<string | null>(null);

  const dataset = useMemo(
    () =>
      computeStatisticsDataset({
        proposals,
        ingredients,
        receipts,
        preset,
        customRange: { startDate: customStart, endDate: customEnd },
        selectedIngredientId,
      }),
    [proposals, ingredients, receipts, preset, customStart, customEnd, selectedIngredientId]
  );

  const selectedIngredient = useMemo(
    () => ingredients.find((i) => i.id === selectedIngredientId) ?? null,
    [ingredients, selectedIngredientId]
  );
  const selectedIngredientName = selectedIngredient?.name ?? null;
  const selectedIngredientUnit = selectedIngredient?.unit ?? null;

  if (loadingP || loadingI || loadingR) {
    return <LoadingState message="Đang tổng hợp thống kê..." />;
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
    >
      {/* Period Filters */}
      <Text style={[styles.filterHeading, { color: tokens.text }]}>
        Khoảng thời gian
      </Text>
      {isWeb ? (
        <View style={styles.chipWrapRow}>
          {PERIOD_OPTIONS.map((key) => {
            const active = preset === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setPreset(key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.primary : tokens.surface,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onPrimary : tokens.text },
                  ]}
                >
                  {PERIOD_FILTER_LABELS[key]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {PERIOD_OPTIONS.map((key) => {
            const active = preset === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setPreset(key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.primary : tokens.surface,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onPrimary : tokens.text },
                  ]}
                >
                  {PERIOD_FILTER_LABELS[key]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {preset === 'custom' ? (
        <View style={styles.customRangeRow}>
          <View style={{ flex: 1 }}>
            <DatePickerField
              label="Từ ngày"
              value={customStart}
              onChange={setCustomStart}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DatePickerField
              label="Đến ngày"
              value={customEnd}
              minimumDate={customStart}
              onChange={setCustomEnd}
            />
          </View>
        </View>
      ) : (
        <Text style={[styles.rangeCaption, { color: tokens.textSecondary }]}>
          Đang xem từ {formatDateVN(dataset.range.startDate)} đến{' '}
          {formatDateVN(dataset.range.endDate)} (Asia/Ho_Chi_Minh)
        </Text>
      )}

      {/* Single Ingredient Filter (avoids mixing heterogeneous Kg across charts) */}
      <Text style={[styles.filterHeading, { color: tokens.text }]}>
        Lọc theo nguyên liệu
      </Text>
      {isWeb ? (
        <View style={styles.chipWrapRow}>
          <TouchableOpacity
            onPress={() => setSelectedIngredientId(null)}
            style={[
              styles.chip,
              {
                backgroundColor: selectedIngredientId === null ? tokens.info : tokens.surface,
                borderColor: selectedIngredientId === null ? tokens.info : tokens.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: selectedIngredientId === null ? tokens.onInfo : tokens.text },
              ]}
            >
              Tất cả nguyên liệu
            </Text>
          </TouchableOpacity>

          {ingredients.map((ing) => {
            const active = selectedIngredientId === ing.id;
            return (
              <TouchableOpacity
                key={ing.id}
                onPress={() => setSelectedIngredientId(ing.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.info : tokens.surface,
                    borderColor: active ? tokens.info : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onInfo : tokens.text },
                  ]}
                >
                  {ing.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <TouchableOpacity
            onPress={() => setSelectedIngredientId(null)}
            style={[
              styles.chip,
              {
                backgroundColor: selectedIngredientId === null ? tokens.info : tokens.surface,
                borderColor: selectedIngredientId === null ? tokens.info : tokens.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: selectedIngredientId === null ? tokens.onInfo : tokens.text },
              ]}
            >
              Tất cả nguyên liệu
            </Text>
          </TouchableOpacity>

          {ingredients.map((ing) => {
            const active = selectedIngredientId === ing.id;
            return (
              <TouchableOpacity
                key={ing.id}
                onPress={() => setSelectedIngredientId(ing.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? tokens.info : tokens.surface,
                    borderColor: active ? tokens.info : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? tokens.onInfo : tokens.text },
                  ]}
                >
                  {ing.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <ChartSection
        dataset={dataset}
        selectedIngredientName={selectedIngredientName}
        selectedIngredientUnit={selectedIngredientUnit}
      />
    </ScrollView>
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
  filterHeading: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 12,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 12,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  customRangeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 4,
  },
  rangeCaption: {
    fontSize: 12,
    marginBottom: 12,
  },
});
