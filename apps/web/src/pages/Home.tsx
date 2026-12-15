import { useLocale } from '../i18n/index.tsx';
import { translateGameText } from '../i18n/catalog.ts';
import { useCommonT } from '../i18n/common.ts';
import { Link } from 'wouter';
import { PETS, petStage } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Mascot, PetImage } from '../components/Pet.tsx';
import { QuestsCard } from '../components/Quests.tsx';
import { Page } from '../components/Shell.tsx';
import { Card, ProgressBar } from '../components/ui.tsx';
import { useMe } from '../lib/queries.ts';
import { LearningPathContent } from './LearningPath.tsx';

function DailyCard() {
  const { locale } = useLocale();
  const ct = useCommonT();
  const { data: me } = useMe();
  if (!me) return null;
  const pet = me.pets.find((p) => p.petId === me.settings.activePet);
  const def = PETS.find((p) => p.id === pet?.petId);
  const s = me.stats;
  const done = s.todayXp >= s.dailyGoal;
  return (
    <Card className="flex items-center gap-3">
      <Link href="/pets" className="animate-float">
        {pet ? <PetImage petId={pet.petId} stage={petStage(pet.xp)} accessory={pet.accessory} size={76} /> : <Mascot size={76} />}
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-muted">
          {done ? ct("{p0} ist stolz auf dich!", { p0: (def ? translateGameText(def.name, locale) : ct("Dein Pet")) }) : ct("Hallo {p0}!", { p0: me.user.displayName })}
        </p>
        <p className="font-black">{done ? ct("Tagesziel geschafft 🎉") : ct("Tagesziel: {p0} / {p1} XP", { p0: s.todayXp, p1: s.dailyGoal })}</p>
        <ProgressBar value={s.todayXp / s.dailyGoal} className="mt-2" height={12} color={done ? 'var(--c-gold)' : 'var(--c-success)'} />
      </div>
      {s.dueReviews > 0 && (
        <Link href="/practice" className="flex shrink-0 flex-col items-center rounded-2xl border-2 border-line px-2 py-1.5 text-center" aria-label={ct("{p0} Fehler üben", { p0: s.dueReviews })}>
          <Icon name="dumbbell" className="text-error" />
          <span className="text-xs font-black text-error">{s.dueReviews}</span>
        </Link>
      )}
    </Card>
  );
}

export function Home() {
  return (
    <Page topLeft={<span className="text-xl font-black tracking-tight text-primary">LernQuest</span>}>
      <DailyCard />
      <QuestsCard />
      <LearningPathContent />
    </Page>
  );
}
