import { useCallback, useEffect, useState } from 'react';
import { useAuthSession } from '@/features/authentication/AuthContext';
import { getProposals } from '@/features/proposals/proposalService';
import type { ProposalWithSummary } from '@/types';

export function useProposals() {
  const { user, dataRevision } = useAuthSession();
  const [proposals, setProposals] = useState<ProposalWithSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách phiếu');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void reload();
  }, [reload, dataRevision]);

  return { proposals, loading, error, reload };
}
