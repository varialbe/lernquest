import { Page } from '../components/Shell.tsx';
import { useLiveT } from '../i18n/features/live.ts';

export default function LiveHost() {
  const t = useLiveT();
  return <Page><h1 className="text-2xl font-black">{t('Live-Session starten')}</h1></Page>;
}
