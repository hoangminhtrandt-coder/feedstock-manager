import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { getReceipts } from '@/features/receipts/receiptService';
import type { Receipt } from '@/types';

export function useReceipts(options?: {
  proposalId?: string;
  ingredientId?: string;
  startDate?: string;
  endDate?: string;
}) {
  const { user, dataRevision } = useAuthSession();
  const isFocused = useIsFocused();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedSignatureRef = useRef('');

  const proposalId = options?.proposalId;
  const ingredientId = options?.ingredientId;
  const startDate = options?.startDate;
  const endDate = options?.endDate;
  const signature = `${user?.uid ?? ''}:${dataRevision}:${proposalId ?? ''}:${ingredientId ?? ''}:${startDate ?? ''}:${endDate ?? ''}`;

  const reload = useCallback(async () => {
    if (!user) {
      setReceipts([]);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const list = await getReceipts(user.uid, {
        proposalId,
        ingredientId,
        startDate,
        endDate,
      });
      setReceipts(list);
      loadedSignatureRef.current = signature;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải lịch sử nhập');
    } finally {
      setLoading(false);
    }
  }, [user, proposalId, ingredientId, startDate, endDate, signature]);

  useEffect(() => {
    if (!user) {
      setReceipts([]);
      setLoading(false);
      loadedSignatureRef.current = '';
      return;
    }
    if (isFocused && loadedSignatureRef.current !== signature) {
      void reload();
    }
  }, [user, isFocused, signature, reload]);

  return { receipts, loading, error, reload };
}
