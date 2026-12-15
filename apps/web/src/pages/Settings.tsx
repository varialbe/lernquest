import { Page } from '../components/Shell.tsx';
import { useShellT } from '../i18n/features/shell.ts';

export default function Settings() {
  const t = useShellT();
  return <Page><h1 className="text-2xl font-black">{t('Einstellungen')}</h1></Page>;
}
