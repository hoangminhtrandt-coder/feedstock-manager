import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { getProposals } from '@/features/proposals/proposalService';
import type { ProposalWithSummary } from '@/types';

export function useProposals() {
  const { user, dataRevision } = useAuthSession();
  const isFocused = useIsFocused();
  const [proposals, setProposals] = useState<ProposalWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedRevisionRef = useRef(-1);

  const reload = useCallback(async () => {
    if (!user) {
      setProposals([]);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const list = await getProposals(user.uid);
      setProposals(list);
      loadedRevisionRef.current = dataRevision;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách phiếu');
    } finally {
      setLoading(false);
    }
  }, [user, dataRevision]);

  useEffect(() => {
    if (!user) {
      setProposals([]);
      setLoading(false);
      loadedRevisionRef.current = -1;
      return;
    }
    if (isFocused && loadedRevisionRef.current !== dataRevision) {
      void reload();
    }
  }, [user, isFocused, dataRevision, reload]);

  return { proposals, loading, error, reload };
}
