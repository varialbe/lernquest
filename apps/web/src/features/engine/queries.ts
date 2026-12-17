import { useQuery } from '@tanstack/react-query';
import type { JoinPreviewResponse, SpacesResponse, UploadsResponse } from '@lernquest/shared';
import { api } from '../../lib/api.ts';
import { hasActiveUpload } from './engineModel.ts';

export const useSpaces = () =>
  useQuery({
    queryKey: ['spaces'],
    queryFn: () => api<SpacesResponse>('/api/spaces'),
    staleTime: 15_000,
  });

export const useUploads = () =>
  useQuery({
    queryKey: ['uploads'],
    queryFn: () => api<UploadsResponse>('/api/uploads'),
    staleTime: 5_000,
    refetchInterval: (query) => (hasActiveUpload(query.state.data?.uploads ?? []) ? 5_000 : false),
  });

export const useJoinPreview = (token: string) =>
  useQuery({
    queryKey: ['join', token],
    queryFn: () => api<JoinPreviewResponse>(`/api/join/${encodeURIComponent(token)}`),
    enabled: Boolean(token.trim()),
    retry: false,
    staleTime: 60_000,
  });
