import { PublicPage } from '../components/PublicPage.tsx';
import { useDemoT } from '../i18n/features/demo.ts';

export default function Demo() {
  const t = useDemoT();
  return <PublicPage><h1 className="text-2xl font-black">{t('Demo')}</h1></PublicPage>;
}
