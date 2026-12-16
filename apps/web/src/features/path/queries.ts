import type { DiscoverResponse } from '@lernquest/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.ts';

export const useDiscover = () =>
  useQuery({
    queryKey: ['discover'],
    queryFn: () => api<DiscoverResponse>('/api/discover'),
    staleTime: 30_000,
  });
