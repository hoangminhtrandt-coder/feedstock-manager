import React, { useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/common/EmptyState';
import type { StatisticsDataset } from '@/features/statistics/statisticsService';
import { CHART_COLORS } from '@/theme';
import { useAppTheme } from '@/theme/ThemeProvider';
import { formatKg } from '@/utils/number';

export function ChartSection({
  dataset,
  selectedIngredientName,
  selectedIngredientUnit,
}: {
  dataset: StatisticsDataset;
  selectedIngredientName: string | null;
  selectedIngredientUnit?: string | null;
}) {
  const { tokens } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const [stackWidth, setStackWidth] = useState<number>(
    Math.max(280, (isWeb ? Math.min(width, 1120) : width) - 32 - insets.left - insets.right)
  );
  const handleStackLayout = (event: LayoutChangeEvent) => {
    const measured = Math.floor(event.nativeEvent.layout.width);
    if (measured > 0 && Math.abs(measured - stackWidth) > 2) {
      setStackWidth(measured);
    }
  };
  const chartWidth = Math.max(240, stackWidth - 88);
  const activeUnit = selectedIngredientUnit?.trim() || 'Đơn vị';

  const dailyData = dataset.dailyReceipts.map((d) => ({
    value: d.totalKg,
    label: d.label,
    dataPointText: formatKg(d.totalKg),
  }));

  const ingredientBars = dataset.byIngredient.map((item, idx) => ({
    value: item.totalReceivedKg,
    label: item.ingredientName,
    frontColor: CHART_COLORS[idx % CHART_COLORS.length],
    topLabelComponent: () => (
      <Text style={[styles.barTopLabel, { color: tokens.textSecondary }]}>
        {formatKg(item.totalReceivedKg)}
      </Text>
    ),
  }));

  const comparisonBars = dataset.proposedVsReceived.flatMap((item) => [
    {
      value: item.proposedKg,
      label: item.ingredientName,
      spacing: 4,
      labelWidth: 56,
      frontColor: tokens.primary,
    },
    {
      value: item.receivedKg,
      frontColor: tokens.info,
    },
  ]);

  const monthlyBars = dataset.monthlyReceipts.map((m) => ({
    value: m.totalKg,
    label: m.label,
    frontColor: tokens.surplus,
    topLabelComponent: () => (
      <Text style={[styles.barTopLabel, { color: tokens.textSecondary }]}>
        {formatKg(m.totalKg)}
      </Text>
    ),
  }));

  return (
    <View style={styles.stack} onLayout={handleStackLayout}>
      {/* 1. Daily receipts */}
      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.cardTitle, { color: tokens.text }]}>
          1. Lượng nhập theo ngày {selectedIngredientName ? `(${selectedIngredientName})` : ''}
        </Text>
        <Text style={[styles.cardSubtitle, { color: tokens.textSecondary }]}>
          {selectedIngredientName
            ? `Đơn vị ${activeUnit} thuần của ${selectedIngredientName}`
            : 'Chỉ số tham khảo theo lượt nhập — chọn từng nguyên liệu bên trên để tách riêng'}
        </Text>
        {dailyData.length === 0 ? (
          <EmptyState
            icon="chart-line"
            title="Chưa có dữ liệu nhập theo ngày"
            description="Không có giao dịch nào trong khoảng thời gian đã chọn."
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={isWeb}>
            <View style={styles.chartPad}>
              <LineChart
                data={dailyData}
                width={Math.max(chartWidth, dailyData.length * 64)}
                height={190}
                initialSpacing={24}
                endSpacing={28}
                yAxisLabelWidth={52}
                xAxisLabelsHeight={26}
                color={tokens.primary}
                thickness={3}
                dataPointsColor={tokens.info}
                textColor1={tokens.text}
                textFontSize={11}
                textShiftY={-8}
                textShiftX={-4}
                yAxisTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                rulesColor={tokens.border}
                yAxisColor={tokens.border}
                xAxisColor={tokens.border}
                noOfSections={4}
                areaChart
                startFillColor={tokens.primarySoft}
                endFillColor={tokens.surface}
                startOpacity={0.5}
                endOpacity={0.05}
              />
            </View>
          </ScrollView>
        )}
      </View>

      {/* 2. Receipts by ingredient */}
      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.cardTitle, { color: tokens.text }]}>
          2. Lượng nhập theo từng nguyên liệu
        </Text>
        <Text style={[styles.cardSubtitle, { color: tokens.textSecondary }]}>
          Tách biệt hoàn toàn theo từng loại nguyên liệu (theo đơn vị riêng)
        </Text>
        {ingredientBars.length === 0 ? (
          <EmptyState
            icon="chart-bar"
            title="Chưa có giao dịch nguyên liệu"
            description="Nhập hàng để xem phân bổ theo từng nguyên liệu."
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={isWeb}>
            <View style={styles.chartPad}>
              <BarChart
                data={ingredientBars}
                width={Math.max(chartWidth, ingredientBars.length * 76)}
                height={200}
                barWidth={34}
                spacing={32}
                initialSpacing={20}
                endSpacing={24}
                yAxisLabelWidth={52}
                xAxisLabelsHeight={28}
                roundedTop
                topLabelContainerStyle={{ width: 68, marginLeft: -17 }}
                yAxisTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                rulesColor={tokens.border}
                yAxisColor={tokens.border}
                xAxisColor={tokens.border}
                noOfSections={4}
              />
            </View>
          </ScrollView>
        )}
      </View>

      {/* 3. Proposed vs Received */}
      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.cardTitle, { color: tokens.text }]}>
          3. So sánh Đề xuất và Thực nhập
        </Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: tokens.primary }]} />
            <Text style={[styles.legendText, { color: tokens.textSecondary }]}>
              {selectedIngredientUnit ? `Đề xuất (${selectedIngredientUnit})` : 'Đề xuất'}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: tokens.info }]} />
            <Text style={[styles.legendText, { color: tokens.textSecondary }]}>
              {selectedIngredientUnit ? `Thực nhập (${selectedIngredientUnit})` : 'Thực nhập'}
            </Text>
          </View>
        </View>
        {comparisonBars.length === 0 ? (
          <EmptyState
            icon="compare"
            title="Chưa có phiếu trong kỳ lọc"
            description="Tạo phiếu đề xuất trong kỳ này để so sánh tiến độ."
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={isWeb}>
            <View style={styles.chartPad}>
              <BarChart
                data={comparisonBars}
                width={Math.max(chartWidth, dataset.proposedVsReceived.length * 88)}
                height={200}
                barWidth={22}
                spacing={30}
                initialSpacing={20}
                endSpacing={24}
                yAxisLabelWidth={52}
                xAxisLabelsHeight={28}
                roundedTop
                yAxisTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                rulesColor={tokens.border}
                yAxisColor={tokens.border}
                xAxisColor={tokens.border}
                noOfSections={4}
              />
            </View>
          </ScrollView>
        )}
      </View>

      {/* 4. Monthly receipts */}
      <View style={[styles.card, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
        <Text style={[styles.cardTitle, { color: tokens.text }]}>
          4. Lượng nguyên liệu nhập theo tháng {selectedIngredientName ? `(${selectedIngredientName})` : ''}
        </Text>
        <Text style={[styles.cardSubtitle, { color: tokens.textSecondary }]}>
          {selectedIngredientName
            ? `Số lượng ${selectedIngredientName} theo tháng (${activeUnit})`
            : 'Chỉ số tham khảo tổng lượt nhập theo tháng'}
        </Text>
        {monthlyBars.length === 0 ? (
          <EmptyState
            icon="calendar-month"
            title="Chưa có dữ liệu theo tháng"
            description="Không có giao dịch nhập nào trong giai đoạn đã chọn."
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={isWeb}>
            <View style={styles.chartPad}>
              <BarChart
                data={monthlyBars}
                width={Math.max(chartWidth, monthlyBars.length * 82)}
                height={195}
                barWidth={34}
                spacing={34}
                initialSpacing={20}
                endSpacing={24}
                yAxisLabelWidth={52}
                xAxisLabelsHeight={28}
                roundedTop
                topLabelContainerStyle={{ width: 68, marginLeft: -17 }}
                yAxisTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: tokens.textSecondary, fontSize: 11 }}
                rulesColor={tokens.border}
                yAxisColor={tokens.border}
                xAxisColor={tokens.border}
                noOfSections={4}
              />
            </View>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cardSubtitle: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 10,
  },
  chartPad: {
    paddingTop: 22,
    paddingRight: 20,
    paddingBottom: 10,
  },
  barTopLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 6,
    marginBottom: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
  },
});
