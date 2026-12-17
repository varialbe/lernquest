import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { registeredModuleIds, setModuleInfo, type CardsOverview, type DuelsResponse, type LeaderboardResponse, type MasteryResponse, type MeResponse, type ModuleId, type PathResponse, type ProfileResponse, type QuestsResponse, type ShopItem, type SpacesResponse } from '@lernquest/shared';
import { api } from './api.ts';

export const useMe = (enabled = true) =>
  useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const me = await api<MeResponse>('/api/me');
      setModuleInfo(me.modules);
      return me;
    },
    enabled,
    staleTime: 15_000,
  });
export const usePath = () => useQuery({ queryKey: ['path'], queryFn: () => api<PathResponse>('/api/path'), staleTime: 30_000 });
export const useConfig = () =>
  useQuery({ queryKey: ['config'], queryFn: () => api<{ sourceLinkBase: string; vapidPublicKey: string | null; googleLogin?: boolean }>('/api/config'), staleTime: Infinity });
export const useShop = () => useQuery({ queryKey: ['shop'], queryFn: () => api<{ items: ShopItem[] }>('/api/shop'), staleTime: Infinity });
export const useLeaderboard = (kind: string) => useQuery({ queryKey: ['lb', kind], queryFn: () => api<LeaderboardResponse>(`/api/leaderboard/${kind}`), staleTime: 20_000 });
export const useProfile = (username = 'me') => useQuery({ queryKey: ['profile', username], queryFn: () => api<ProfileResponse>(`/api/profile/${username}`) });
export const useMastery = () => useQuery({ queryKey: ['mastery'], queryFn: () => api<MasteryResponse>('/api/mastery'), staleTime: 30_000 });
export const useQuests = () => useQuery({ queryKey: ['quests'], queryFn: () => api<QuestsResponse>('/api/quests'), staleTime: 15_000 });
export const useCardsOverview = () => useQuery({ queryKey: ['cards'], queryFn: () => api<CardsOverview>('/api/cards'), staleTime: 30_000 });
export const useDuels = () => useQuery({ queryKey: ['duels'], queryFn: () => api<DuelsResponse>('/api/duels'), staleTime: 10_000, refetchInterval: 60_000 });
export const useSpaces = (enabled = true) => useQuery({ queryKey: ['spaces'], queryFn: () => api<SpacesResponse>('/api/spaces'), enabled, staleTime: 60_000 });

/** Modul-Auswahl, über Seiten hinweg gemerkt (null, falls noch kein Fach vorhanden). */
export const savedModule = (modules?: readonly { id: ModuleId }[]): ModuleId | null => {
  const available = modules ? modules.map((m) => m.id) : registeredModuleIds();
  if (!available.length) return null;
  try {
    const raw = localStorage.getItem('lq.module')?.toUpperCase();
    if (raw && available.includes(raw)) return raw;
  } catch {
    /* privater Modus */
  }
  return available[0] ?? null;
};

/** Mutation, die danach die Nutzerdaten im Cache ersetzt. */
export function useMeMutation<TVars>(fn: (v: TVars) => Promise<MeResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (me) => {
      qc.setQueryData(['me'], me);
      void qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}
