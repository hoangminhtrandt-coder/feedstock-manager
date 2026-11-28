import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { TrackingMatrix, TrackingMatrixRow } from '@/types';
import { formatDateShort } from '@/utils/date';
import { formatTableQuantity } from '@/utils/number';

const HEADER_HEIGHT = 38;
const ROW_HEIGHT = 42;
const INGREDIENT_COL_WIDTH = 94;
const PROPOSED_COL_WIDTH = 64;
const DATE_COL_WIDTH = 62;
const NOTE_COL_WIDTH = 114;

export function DynamicReceiptTable({
  matrix,
  onPressIngredientRow,
}: {
  matrix: TrackingMatrix;
  onPressIngredientRow?: (row: TrackingMatrixRow) => void;
}) {
  const { tokens } = useAppTheme();

  const getStatusColors = (row: TrackingMatrixRow) => {
    if (row.difference === 0) {
      return {
        bg: tokens.badgeSufficientBg,
        border: tokens.badgeSufficientBorder,
        fg: tokens.badgeSufficientText,
      };
    }
    if (row.difference < 0) {
      return {
        bg: tokens.badgeShortageBg,
        border: tokens.badgeShortageBorder,
        fg: tokens.badgeShortageText,
      };
    }
    return {
      bg: tokens.badgeSurplusBg,
      border: tokens.badgeSurplusBorder,
      fg: tokens.badgeSurplusText,
    };
  };

  return (
    <View style={styles.container}>
      <View style={styles.hintRow}>
        <MaterialCommunityIcons
          name="gesture-swipe-horizontal"
          size={16}
          color={tokens.textSecondary}
        />
        <Text style={[styles.hintText, { color: tokens.textSecondary }]}>
          {matrix.dateColumns.length > 0
            ? `Cột Nguyên liệu & ĐX cố định • Vuốt ngang xem ${matrix.dateColumns.length} ngày nhập và ghi chú`
            : 'Chưa có giao dịch nhập hàng • Nhấn "+ NHẬP NGUYÊN LIỆU" để bắt đầu'}
        </Text>
      </View>

      {/* Excel-style Grid */}
      <View style={[styles.tableCard, { borderColor: tokens.border, backgroundColor: tokens.surface }]}>
        <View style={styles.tableSplit}>
          {/* Fixed Left Columns: Nguyên liệu + ĐX */}
          <View style={[styles.stickyColumns, { borderRightColor: tokens.border }]}>
            <View
              style={[
                styles.stickyHeaderRow,
                { backgroundColor: tokens.tableHeaderBg, borderBottomColor: tokens.border },
              ]}
            >
              <View
                style={[
                  styles.cell,
                  { width: INGREDIENT_COL_WIDTH, borderRightColor: 'rgba(255,255,255,0.18)' },
                ]}
              >
                <Text style={[styles.headerText, { color: tokens.tableHeaderText }]} numberOfLines={1}>
                  Nguyên liệu
                </Text>
              </View>
              <View
                style={[
                  styles.cell,
                  styles.numCell,
                  { width: PROPOSED_COL_WIDTH, borderRightWidth: 0 },
                ]}
              >
                <Text style={[styles.headerText, { color: tokens.tableHeaderText }]} numberOfLines={1}>
                  ĐX
                </Text>
              </View>
            </View>

            {matrix.rows.map((row, idx) => {
              const rowBg = idx % 2 === 1 ? tokens.tableRowAltBg : tokens.surface;
              return (
                <TouchableOpacity
                  key={row.itemId}
                  activeOpacity={onPressIngredientRow ? 0.7 : 1}
                  onPress={() => onPressIngredientRow?.(row)}
                  style={[
                    styles.stickyDataRow,
                    { backgroundColor: rowBg, borderBottomColor: tokens.border },
                  ]}
                >
                  <View
                    style={[
                      styles.cell,
                      { width: INGREDIENT_COL_WIDTH, borderRightColor: tokens.border },
                    ]}
                  >
                    <Text
                      style={[styles.ingredientName, { color: tokens.text }]}
                      numberOfLines={2}
                    >
                      {row.ingredientName}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      styles.numCell,
                      { width: PROPOSED_COL_WIDTH, borderRightWidth: 0 },
                    ]}
                  >
                    <Text style={[styles.proposedValue, { color: tokens.text }]}>
                      {formatTableQuantity(row.proposedQuantity)}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Horizontally Scrollable Right Columns: Dynamic Dates + Ghi chú */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            bounces={false}
            style={styles.scrollPane}
          >
            <View>
              <View
                style={[
                  styles.scrollHeaderRow,
                  { backgroundColor: tokens.tableHeaderBg, borderBottomColor: tokens.border },
                ]}
              >
                {matrix.dateColumns.map((dateKey) => (
                  <View
                    key={dateKey}
                    style={[
                      styles.cell,
                      styles.numCell,
                      {
                        width: DATE_COL_WIDTH,
                        borderRightColor: 'rgba(255,255,255,0.18)',
                      },
                    ]}
                  >
                    <Text style={[styles.headerText, { color: tokens.tableHeaderText }]}>
                      {formatDateShort(dateKey)}
                    </Text>
                  </View>
                ))}

                <View
                  style={[
                    styles.cell,
                    { width: NOTE_COL_WIDTH, borderRightWidth: 0 },
                  ]}
                >
                  <Text style={[styles.headerText, { color: tokens.tableHeaderText }]}>
                    Ghi chú
                  </Text>
                </View>
              </View>

              {matrix.rows.map((row, idx) => {
                const rowBg = idx % 2 === 1 ? tokens.tableRowAltBg : tokens.surface;
                const statusColors = getStatusColors(row);

                return (
                  <View
                    key={row.itemId}
                    style={[
                      styles.scrollDataRow,
                      { backgroundColor: rowBg, borderBottomColor: tokens.border },
                    ]}
                  >
                    {matrix.dateColumns.map((dateKey) => {
                      const val = row.dailyTotals[dateKey];
                      const hasValue = typeof val === 'number' && val > 0;
                      return (
                        <View
                          key={`${row.itemId}-${dateKey}`}
                          style={[
                            styles.cell,
                            hasValue ? styles.numCell : styles.dashCell,
                            { width: DATE_COL_WIDTH, borderRightColor: tokens.border },
                          ]}
                        >
                          <Text
                            style={[
                              hasValue ? styles.dateValue : styles.dashValue,
                              { color: hasValue ? tokens.text : tokens.textSecondary },
                            ]}
                          >
                            {hasValue ? formatTableQuantity(val) : '-'}
                          </Text>
                        </View>
                      );
                    })}

                    <View
                      style={[
                        styles.noteCellWrap,
                        { width: NOTE_COL_WIDTH },
                      ]}
                    >
                      <View
                        style={[
                          styles.statusTag,
                          {
                            backgroundColor: statusColors.bg,
                            borderColor: statusColors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.statusNoteText, { color: statusColors.fg }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                        >
                          {row.statusNote}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>

      {/* Summary Footer */}
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: tokens.tableSummaryBg, borderColor: tokens.border },
        ]}
      >
        <Text style={[styles.summaryHeader, { color: tokens.primary }]}>
          Tổng hợp cuối bảng
        </Text>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng đề xuất
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.text }]}>
              {formatTableQuantity(matrix.summary.totalProposed)} Kg
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng đã nhập
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.info }]}>
              {formatTableQuantity(matrix.summary.totalReceived)} Kg
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng còn thiếu
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.shortage }]}>
              {formatTableQuantity(matrix.summary.totalShortage)} Kg
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng nhập dư
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.surplus }]}>
              {formatTableQuantity(matrix.summary.totalSurplus)} Kg
            </Text>
          </View>
        </View>
        <Text style={[styles.disclaimer, { color: tokens.textSecondary }]}>
          * Chỉ số tổng hợp mang tính tham khảo vì có thể cộng các loại nguyên liệu khác nhau.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hintText: {
    fontSize: 12,
    flex: 1,
  },
  tableCard: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  tableSplit: {
    flexDirection: 'row',
  },
  stickyColumns: {
    borderRightWidth: 2,
    zIndex: 2,
  },
  stickyHeaderRow: {
    flexDirection: 'row',
    height: HEADER_HEIGHT,
    borderBottomWidth: 1,
  },
  stickyDataRow: {
    flexDirection: 'row',
    height: ROW_HEIGHT,
    borderBottomWidth: 1,
  },
  scrollPane: {
    flex: 1,
  },
  scrollHeaderRow: {
    flexDirection: 'row',
    height: HEADER_HEIGHT,
    borderBottomWidth: 1,
  },
  scrollDataRow: {
    flexDirection: 'row',
    height: ROW_HEIGHT,
    borderBottomWidth: 1,
  },
  cell: {
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderRightWidth: 1,
  },
  numCell: {
    alignItems: 'flex-end',
  },
  dashCell: {
    alignItems: 'center',
  },
  noteCellWrap: {
    height: '100%',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  statusTag: {
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  ingredientName: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  proposedValue: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dateValue: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  dashValue: {
    fontSize: 12.5,
  },
  statusNoteText: {
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  summaryHeader: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  summaryItem: {
    width: '47%',
  },
  summaryLabel: {
    fontSize: 12,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 2,
  },
  disclaimer: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 10,
  },
});
