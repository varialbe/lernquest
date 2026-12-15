import { Page } from '../components/Shell.tsx';
import { useLabsT } from '../i18n/features/labs.ts';

export default function Labs() {
  const t = useLabsT();
  return <Page><h1 className="text-2xl font-black">{t('Labs')}</h1></Page>;
}
