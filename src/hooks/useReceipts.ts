import { useCallback, useEffect, useState } from 'react';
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
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const proposalId = options?.proposalId;
  const ingredientId = options?.ingredientId;
  const startDate = options?.startDate;
  const endDate = options?.endDate;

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải lịch sử nhập');
    } finally {
      setLoading(false);
    }
  }, [user, proposalId, ingredientId, startDate, endDate]);

  useEffect(() => {
    void reload();
  }, [reload, dataRevision]);

  return { receipts, loading, error, reload };
}
