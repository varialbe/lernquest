import { Page } from '../components/Shell.tsx';
import { useCommunityT } from '../i18n/features/community.ts';

export default function Community() {
  const t = useCommunityT();
  return <Page><h1 className="text-2xl font-black">{t('Community')}</h1></Page>;
}
