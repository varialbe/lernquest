import { Page } from '../components/Shell.tsx';
import { useExamT } from '../i18n/features/exam.ts';

export default function ExamSetup() {
  const t = useExamT();
  return <Page><h1 className="text-2xl font-black">{t('Klausur vorbereiten')}</h1></Page>;
}
