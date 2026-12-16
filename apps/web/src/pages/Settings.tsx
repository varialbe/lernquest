import { Link } from 'wouter';
import { Icon } from '../components/icons.tsx';
import { Page } from '../components/Shell.tsx';
import { Spinner } from '../components/ui.tsx';
import { useMe } from '../lib/queries.ts';
import { useProfileT } from '../i18n/features/profile.ts';
import { SettingsPanel } from '../features/profile/SettingsPanel.tsx';

export default function Settings({ onLogout, onLogin }: { onLogout: () => void; onLogin: (token: string) => void }) {
  const t = useProfileT();
  const { data: me, isLoading } = useMe();
  if (isLoading || !me) return <Spinner />;

  return (
    <Page width="wide" title={<h1 className="font-display text-base font-bold tracking-tight text-ink lg:text-lg">{t('Einstellungen')}</h1>}>
      <Link href="/profile" className="mb-4 inline-flex min-h-10 items-center gap-1 rounded-lg pr-2 text-sm font-bold text-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-primary">
        <Icon name="chevronLeft" size={18} /> {t('Zurück zum Profil')}
      </Link>
      <SettingsPanel me={me} onLogout={onLogout} onLogin={onLogin} />
    </Page>
  );
}
