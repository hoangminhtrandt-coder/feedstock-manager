import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { getIngredients } from '@/features/ingredients/ingredientService';
import type { Ingredient } from '@/types';

export function useIngredients(options?: { activeOnly?: boolean; search?: string }) {
  const { user, dataRevision } = useAuthSession();
  const isFocused = useIsFocused();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedSignatureRef = useRef('');

  const activeOnly = options?.activeOnly;
  const search = options?.search;
  const signature = `${user?.uid ?? ''}:${dataRevision}:${Boolean(activeOnly)}:${search ?? ''}`;

  const reload = useCallback(async () => {
    if (!user) {
      setIngredients([]);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const list = await getIngredients(user.uid, { activeOnly, search });
      setIngredients(list);
      loadedSignatureRef.current = signature;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh mục nguyên liệu');
    } finally {
      setLoading(false);
    }
  }, [user, activeOnly, search, signature]);

  useEffect(() => {
    if (!user) {
      setIngredients([]);
      setLoading(false);
      loadedSignatureRef.current = '';
      return;
    }
    if (isFocused && loadedSignatureRef.current !== signature) {
      void reload();
    }
  }, [user, isFocused, signature, reload]);

  return { ingredients, loading, error, reload };
}
