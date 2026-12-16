import { useQuery } from '@tanstack/react-query';
import type { ExamsResponse, TrainingNextResponse } from '@lernquest/shared';
import { api } from '../../lib/api.ts';

export const useTrainingNext = () =>
  useQuery({
    queryKey: ['training-next'],
    queryFn: () => api<TrainingNextResponse>('/api/training/next'),
    staleTime: 10_000,
    refetchOnMount: 'always',
  });

export const useExams = () =>
  useQuery({
    queryKey: ['exams'],
    queryFn: () => api<ExamsResponse>('/api/exams'),
    staleTime: 10_000,
    refetchOnMount: 'always',
  });
