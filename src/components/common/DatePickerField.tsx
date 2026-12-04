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
import { Button, TextInput } from 'react-native-paper';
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
  const [webDraft, setWebDraft] = useState(value);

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

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: tokens.textSecondary }]}>{label}</Text>
      <TouchableOpacity
        disabled={disabled}
        activeOpacity={0.75}
        onPress={() => {
          setWebDraft(value);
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

      {open && Platform.OS === 'web' ? (
        <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: tokens.surface, borderColor: tokens.border },
              ]}
            >
              <Text style={[styles.modalTitle, { color: tokens.text }]}>{label}</Text>
              {React.createElement('input', {
                type: 'date',
                value: isValidDateKey(webDraft) ? webDraft : '',
                min: minimumDate,
                max: maximumDate,
                onChange: (e: { target: { value: string } }) => setWebDraft(e.target.value),
                style: {
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: `1px solid ${tokens.border}`,
                  backgroundColor: isDark ? '#0B1220' : '#F8FAFC',
                  color: tokens.text,
                  colorScheme: isDark ? 'dark' : 'light',
                  fontSize: 15,
                  outline: 'none',
                },
              })}
              <TextInput
                mode="outlined"
                label="Hoặc nhập YYYY-MM-DD"
                value={webDraft}
                onChangeText={setWebDraft}
                placeholder="2026-11-28"
              />
              <View style={styles.modalActions}>
                <Button onPress={() => setWebDraft(toHoChiMinhDateKey(new Date()))}>
                  Hôm nay
                </Button>
                <Button onPress={() => setOpen(false)}>Hủy</Button>
                <Button
                  mode="contained"
                  onPress={() => {
                    if (isValidDateKey(webDraft.trim())) {
                      onChange(webDraft.trim());
                      setOpen(false);
                    }
                  }}
                >
                  Áp dụng
                </Button>
              </View>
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
