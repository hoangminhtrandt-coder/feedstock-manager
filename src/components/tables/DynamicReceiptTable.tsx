import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { computeResponsiveTableLayout } from '@/components/tables/tableLayout';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { TrackingMatrix, TrackingMatrixRow } from '@/types';
import { formatDateShort } from '@/utils/date';
import { formatTableQuantity } from '@/utils/number';

const HEADER_HEIGHT = 40;
const ROW_HEIGHT = 44;

export function DynamicReceiptTable({
  matrix,
  onPressIngredientRow,
}: {
  matrix: TrackingMatrix;
  onPressIngredientRow?: (row: TrackingMatrixRow) => void;
}) {
  const { tokens } = useAppTheme();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isLandscape = windowWidth > windowHeight;

  // Fallback width matches ScrollView padding (16 * 2) + 2px card border
  const [cardInnerWidth, setCardInnerWidth] = useState<number>(Math.max(280, windowWidth - 34));

  const handleCardLayout = (event: LayoutChangeEvent) => {
    const measured = Math.floor(event.nativeEvent.layout.width) - 2;
    if (measured > 0 && Math.abs(measured - cardInnerWidth) > 1) {
      setCardInnerWidth(measured);
    }
  };

  const layout = useMemo(
    () => computeResponsiveTableLayout(cardInnerWidth, matrix.dateColumns.length),
    [cardInnerWidth, matrix.dateColumns.length]
  );

  const fontSizes = useMemo(() => {
    if (layout.fontScale === 'comfortable') {
      return { header: 13, body: 13.5, pill: 12.5 };
    }
    if (layout.fontScale === 'normal') {
      return { header: 12.5, body: 13, pill: 12 };
    }
    return { header: 12, body: 12.5, pill: 11.5 };
  }, [layout.fontScale]);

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

  const hintMessage =
    matrix.dateColumns.length === 0
      ? 'Chưa có giao dịch nhập hàng • Nhấn "+ NHẬP NGUYÊN LIỆU" để bắt đầu'
      : layout.needsHorizontalScroll
        ? `Cột Nguyên liệu & ĐX cố định • Vuốt ngang xem ${matrix.dateColumns.length} ngày nhập`
        : `Hiển thị toàn bộ ${matrix.dateColumns.length} ngày nhập • Chạm vào dòng để nhập nhanh`;

  return (
    <View style={styles.container}>
      <View style={styles.hintRow}>
        <MaterialCommunityIcons
          name={layout.needsHorizontalScroll ? 'gesture-swipe-horizontal' : 'table-check'}
          size={16}
          color={tokens.textSecondary}
        />
        <Text style={[styles.hintText, { color: tokens.textSecondary }]}>
          {hintMessage}
        </Text>
      </View>

      {/* Excel-style Grid */}
      <View
        onLayout={handleCardLayout}
        style={[styles.tableCard, { borderColor: tokens.border, backgroundColor: tokens.surface }]}
      >
        <View style={styles.tableSplit}>
          {/* Fixed Left Columns: Nguyên liệu + ĐX */}
          <View
            style={[
              styles.stickyColumns,
              { width: layout.stickyTotalWidth, borderRightColor: tokens.border },
            ]}
          >
            <View
              style={[
                styles.stickyHeaderRow,
                { backgroundColor: tokens.tableHeaderBg, borderBottomColor: tokens.border },
              ]}
            >
              <View
                style={[
                  styles.cell,
                  {
                    width: layout.ingredientWidth,
                    borderRightColor: 'rgba(255,255,255,0.18)',
                  },
                ]}
              >
                <Text
                  style={[styles.headerText, { color: tokens.tableHeaderText, fontSize: fontSizes.header }]}
                  numberOfLines={1}
                >
                  Nguyên liệu
                </Text>
              </View>
              <View
                style={[
                  styles.cell,
                  styles.numCell,
                  { width: layout.proposedWidth, borderRightWidth: 0 },
                ]}
              >
                <Text
                  style={[styles.headerText, { color: tokens.tableHeaderText, fontSize: fontSizes.header }]}
                  numberOfLines={1}
                >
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
                      { width: layout.ingredientWidth, borderRightColor: tokens.border },
                    ]}
                  >
                    <Text
                      style={[
                        styles.ingredientName,
                        { color: tokens.text, fontSize: fontSizes.body },
                      ]}
                      numberOfLines={2}
                    >
                      {row.ingredientName}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.cell,
                      styles.numCell,
                      { width: layout.proposedWidth, borderRightWidth: 0 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.proposedValue,
                        { color: tokens.text, fontSize: fontSizes.body },
                      ]}
                      numberOfLines={1}
                    >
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
            scrollEnabled={layout.needsHorizontalScroll}
            showsHorizontalScrollIndicator={layout.needsHorizontalScroll}
            bounces={false}
            style={styles.scrollPane}
            contentContainerStyle={{ minWidth: '100%' }}
          >
            <View style={{ width: layout.scrollableTotalWidth, minWidth: '100%' }}>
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
                        width: layout.dateWidth,
                        borderRightColor: 'rgba(255,255,255,0.18)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.headerText,
                        { color: tokens.tableHeaderText, fontSize: fontSizes.header },
                      ]}
                      numberOfLines={1}
                    >
                      {formatDateShort(dateKey)}
                    </Text>
                  </View>
                ))}

                <View
                  style={[
                    styles.cell,
                    { flex: 1, minWidth: layout.noteWidth, borderRightWidth: 0 },
                  ]}
                >
                  <Text
                    style={[
                      styles.headerText,
                      { color: tokens.tableHeaderText, fontSize: fontSizes.header },
                    ]}
                    numberOfLines={1}
                  >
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
                            { width: layout.dateWidth, borderRightColor: tokens.border },
                          ]}
                        >
                          <Text
                            style={[
                              hasValue ? styles.dateValue : styles.dashValue,
                              {
                                color: hasValue ? tokens.text : tokens.textSecondary,
                                fontSize: fontSizes.body,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {hasValue ? formatTableQuantity(val) : '-'}
                          </Text>
                        </View>
                      );
                    })}

                    <View
                      style={[
                        styles.noteCellWrap,
                        { flex: 1, minWidth: layout.noteWidth },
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
                          style={[
                            styles.statusNoteText,
                            { color: statusColors.fg, fontSize: fontSizes.pill },
                          ]}
                          numberOfLines={1}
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
          <View style={[styles.summaryItem, { width: isLandscape ? '23%' : '47%' }]}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng đề xuất
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.text }]}>
              {formatTableQuantity(matrix.summary.totalProposed)} Kg
            </Text>
          </View>
          <View style={[styles.summaryItem, { width: isLandscape ? '23%' : '47%' }]}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng đã nhập
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.info }]}>
              {formatTableQuantity(matrix.summary.totalReceived)} Kg
            </Text>
          </View>
          <View style={[styles.summaryItem, { width: isLandscape ? '23%' : '47%' }]}>
            <Text style={[styles.summaryLabel, { color: tokens.textSecondary }]}>
              Tổng còn thiếu
            </Text>
            <Text style={[styles.summaryValue, { color: tokens.shortage }]}>
              {formatTableQuantity(matrix.summary.totalShortage)} Kg
            </Text>
          </View>
          <View style={[styles.summaryItem, { width: isLandscape ? '23%' : '47%' }]}>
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
    width: '100%',
  },
  tableSplit: {
    flexDirection: 'row',
    width: '100%',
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
    paddingHorizontal: 8,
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
    paddingHorizontal: 8,
  },
  statusTag: {
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    fontWeight: '700',
  },
  ingredientName: {
    fontWeight: '700',
  },
  proposedValue: {
    fontWeight: '700',
  },
  dateValue: {
    fontWeight: '500',
  },
  dashValue: {},
  statusNoteText: {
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
  summaryItem: {},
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
