import React from 'react';
import { TextInput, type TextInputProps } from 'react-native-paper';
import { formatLiveQuantityInput } from '@/utils/number';

interface QuantityInputProps
  extends Omit<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> {
  value: string | number | undefined;
  onChangeQuantity: (formatted: string) => void;
}

export function QuantityInput({
  value,
  onChangeQuantity,
  ...rest
}: QuantityInputProps) {
  const strValue = typeof value === 'number' ? String(value) : value ?? '';

  return (
    <TextInput
      mode="outlined"
      keyboardType="decimal-pad"
      value={strValue}
      onChangeText={(nextText) => {
        const formatted = formatLiveQuantityInput(nextText, strValue);
        onChangeQuantity(formatted);
      }}
      {...rest}
    />
  );
}
