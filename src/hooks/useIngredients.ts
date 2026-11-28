import { useCallback, useEffect, useState } from 'react';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { getIngredients } from '@/features/ingredients/ingredientService';
import type { Ingredient } from '@/types';

export function useIngredients(options?: { activeOnly?: boolean; search?: string }) {
  const { user, dataRevision } = useAuthSession();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeOnly = options?.activeOnly;
  const search = options?.search;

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh mục nguyên liệu');
    } finally {
      setLoading(false);
    }
  }, [user, activeOnly, search]);

  useEffect(() => {
    void reload();
  }, [reload, dataRevision]);

  return { ingredients, loading, error, reload };
}
