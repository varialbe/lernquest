import { Page } from '../components/Shell.tsx';
import { PublicPage } from '../components/PublicPage.tsx';
import { useLiveT } from '../i18n/features/live.ts';

export default function LiveJoin({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLiveT();
  const content = <h1 className="text-2xl font-black">{t('Live-Session beitreten')}</h1>;
  return publicPage ? <PublicPage>{content}</PublicPage> : <Page>{content}</Page>;
}
