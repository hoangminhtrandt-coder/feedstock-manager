import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Button } from 'react-native-paper';
import { useAppTheme } from '@/theme/ThemeProvider';
import {
  dateKeyToVietnamMidnightDate,
  formatDateVN,
  isValidDateKey,
  toHoChiMinhDateKey,
} from '@/utils/date';

export function DatePickerField({
  label,
  value,
  onChange,
  errorText,
  minimumDate,
  maximumDate,
  disabled = false,
}: {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (nextDateKey: string) => void;
  errorText?: string;
  minimumDate?: string;
  maximumDate?: string;
  disabled?: boolean;
}) {
  const { tokens, isDark } = useAppTheme();
  const [open, setOpen] = useState(false);

  const safeDate = isValidDateKey(value)
    ? dateKeyToVietnamMidnightDate(value)
    : dateKeyToVietnamMidnightDate(toHoChiMinhDateKey());

  const handleNativeChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setOpen(false);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    onChange(toHoChiMinhDateKey(selected));
  };

  if (Platform.OS === 'web') {
    const todayKey = toHoChiMinhDateKey(new Date());
    const canPickToday =
      (!minimumDate || todayKey >= minimumDate) &&
      (!maximumDate || todayKey <= maximumDate);

    return (
      <View style={styles.wrapper}>
        <View style={styles.webLabelRow}>
          <Text style={[styles.label, { color: tokens.textSecondary, marginBottom: 0 }]}>
            {label}
          </Text>
          {!disabled && canPickToday && value !== todayKey ? (
            <TouchableOpacity onPress={() => onChange(todayKey)} activeOpacity={0.7}>
              <Text style={[styles.todayLink, { color: tokens.primary }]}>Hôm nay</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <View
          style={[
            styles.webField,
            {
              backgroundColor: tokens.surface,
              borderColor: errorText ? tokens.shortage : tokens.border,
              opacity: disabled ? 0.6 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="calendar-month-outline"
            size={19}
            color={tokens.primary}
          />
          {React.createElement('input', {
            type: 'date',
            disabled,
            value: isValidDateKey(value) ? value : '',
            min: minimumDate && isValidDateKey(minimumDate) ? minimumDate : undefined,
            max: maximumDate && isValidDateKey(maximumDate) ? maximumDate : undefined,
            onChange: (e: { target: { value: string } }) => {
              const next = e.target.value.trim();
              if (isValidDateKey(next)) {
                onChange(next);
              }
            },
            style: {
              flex: 1,
              width: '100%',
              minWidth: 0,
              border: 'none',
              backgroundColor: 'transparent',
              color: tokens.text,
              colorScheme: isDark ? 'dark' : 'light',
              fontSize: 14,
              fontWeight: 600,
              fontFamily: 'inherit',
              padding: '2px 0',
              outline: 'none',
              cursor: disabled ? 'not-allowed' : 'pointer',
            },
          })}
        </View>
        {errorText ? (
          <Text style={[styles.errorText, { color: tokens.shortage }]}>{errorText}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
      <TouchableOpacity
        disabled={disabled}
        activeOpacity={0.75}
        onPress={() => {
          setOpen(true);
        }}
        style={[
          styles.field,
          {
            backgroundColor: tokens.surface,
            borderColor: errorText ? tokens.shortage : tokens.border,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <MaterialCommunityIcons
          name="calendar-month-outline"
          size={20}
          color={tokens.primary}
        />
        <Text style={[styles.valueText, { color: tokens.text }]}>
          {isValidDateKey(value) ? formatDateVN(value) : 'Chọn ngày'}
        </Text>
        <MaterialCommunityIcons
          name="chevron-down"
          size={18}
          color={tokens.textSecondary}
        />
      </TouchableOpacity>
      {errorText ? (
        <Text style={[styles.errorText, { color: tokens.shortage }]}>{errorText}</Text>
      ) : null}

      {open && Platform.OS === 'android' ? (
        <DateTimePicker
          value={safeDate}
          mode="date"
          display="default"
          timeZoneName="Asia/Ho_Chi_Minh"
          minimumDate={
            minimumDate && isValidDateKey(minimumDate)
              ? dateKeyToVietnamMidnightDate(minimumDate)
              : undefined
          }
          maximumDate={
            maximumDate && isValidDateKey(maximumDate)
              ? dateKeyToVietnamMidnightDate(maximumDate)
              : undefined
          }
          onChange={handleNativeChange}
        />
      ) : null}

      {open && Platform.OS === 'ios' ? (
        <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: tokens.surface, borderColor: tokens.border },
              ]}
            >
              <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                <Text style={[styles.modalTitle, { color: tokens.text }]}>{label}</Text>
                <DateTimePicker
                  value={safeDate}
                  mode="date"
                  display="inline"
                  locale="vi-VN"
                  timeZoneOffsetInMinutes={420}
                  themeVariant={isDark ? 'dark' : 'light'}
                  minimumDate={
                    minimumDate && isValidDateKey(minimumDate)
                      ? dateKeyToVietnamMidnightDate(minimumDate)
                      : undefined
                  }
                  maximumDate={
                    maximumDate && isValidDateKey(maximumDate)
                      ? dateKeyToVietnamMidnightDate(maximumDate)
                      : undefined
                  }
                  onChange={handleNativeChange}
                />
                <View style={styles.modalActions}>
                  <Button onPress={() => setOpen(false)}>Xong</Button>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
  },
  webLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  todayLink: {
    fontSize: 12,
    fontWeight: '700',
  },
  webField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 46,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  valueText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    alignSelf: 'center',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
  },
});
