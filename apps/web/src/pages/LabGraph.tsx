import { Page } from '../components/Shell.tsx';
import { PublicPage } from '../components/PublicPage.tsx';
import { useLabsT } from '../i18n/features/labs.ts';

export default function LabGraph({ publicPage = false }: { publicPage?: boolean }) {
  const t = useLabsT();
  const content = <h1 className="text-2xl font-black">{t('Wissensgraph')}</h1>;
  return publicPage ? <PublicPage>{content}</PublicPage> : <Page>{content}</Page>;
}
