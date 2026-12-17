import QRCode from 'qrcode';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { DUEL, moduleInfo, type DuelSummary, type ModuleId } from '@lernquest/shared';
import { Icon } from '../components/icons.tsx';
import { Avatar } from '../components/Pet.tsx';
import { Page } from '../components/Shell.tsx';
import { Button, Modal, Pill, SectionTitle, Segmented, Spinner, Toast } from '../components/ui.tsx';
import { DuelRow } from '../features/community/DuelRow.tsx';
import { sharedModulesForMember } from '../features/community/duelModules.ts';
import { useCommunityT } from '../i18n/features/community.ts';
import { api } from '../lib/api.ts';
import { savedModule, useDuels, useMe, useSpaces } from '../lib/queries.ts';
import { moduleColor } from '../lib/theme.ts';

const hoursLeft = (iso: string) => Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 3600_000));

export default function Duels() {
  const t = useCommunityT();
  const { data, isLoading } = useDuels();
  const { data: me } = useMe();
  const { data: spacesData, isLoading: spacesLoading } = useSpaces(Boolean(data?.opponents.length));
  const qc = useQueryClient();
  const [, navigate] = useLocation();
  const [picking, setPicking] = useState(false);
  const [opponent, setOpponent] = useState<string | null>(null);
  const availableModules = me?.modules ?? [];
  const selectedOpponent = data?.opponents.find((entry) => entry.username === opponent);
  const sharedModules = useMemo(
    () => selectedOpponent && spacesData
      ? sharedModulesForMember(availableModules, spacesData.spaces, selectedOpponent.username)
      : [],
    [availableModules, selectedOpponent, spacesData],
  );
  const challengeableOpponents = useMemo(
    () => (data?.opponents ?? []).filter((candidate) =>
      sharedModulesForMember(availableModules, spacesData?.spaces ?? [], candidate.username).length > 0,
    ),
    [availableModules, data?.opponents, spacesData],
  );
  const [selectedMod, setMod] = useState<ModuleId | null>(() => savedModule(availableModules));
  const mod = selectedMod && sharedModules.includes(selectedMod) ? selectedMod : (sharedModules[0] ?? null);
  const [toast, setToast] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrData, setQrData] = useState<string | null>(null);
  const inviteProcessed = useRef(false);
  const inviteUrl = useMemo(() => {
    if (!me?.user.username || typeof window === 'undefined') return null;
    const url = new URL('/duels', window.location.origin);
    url.searchParams.set('vs', me.user.username);
    return url.toString();
  }, [me?.user.username]);
  const invitedUsername = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('vs');
  const flash = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const create = useMutation({
    mutationFn: (target: string) => {
      if (!mod) throw new Error(t('Kein Fach vorhanden.'));
      return api<DuelSummary>('/api/duels', { method: 'POST', body: { opponent: target, module: mod } });
    },
    onSuccess: (duel) => {
      void qc.invalidateQueries({ queryKey: ['duels'] });
      setPicking(false);
      navigate(`/duel/${duel.id}`);
    },
    onError: (error) => flash((error as Error).message),
  });
  const decline = useMutation({
    mutationFn: (id: string) => api(`/api/duels/${id}/decline`, { method: 'POST', body: {} }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['duels'] }),
    onError: (error) => flash((error as Error).message),
  });

  useEffect(() => {
    if (!invitedUsername || !data || inviteProcessed.current) return;
    inviteProcessed.current = true;
    const target = data.opponents.find((entry) => entry.username.toLowerCase() === invitedUsername.toLowerCase());
    if (!target) {
      flash(t('Diese Einladung ist nicht verfügbar.'));
      return;
    }
    setOpponent(target.username);
    setPicking(true);
  }, [data, invitedUsername, t]);

  useEffect(() => {
    if (!inviteUrl || !qrOpen) return;
    let active = true;
    void QRCode.toDataURL(inviteUrl, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then((url) => {
      if (active) setQrData(url);
    }).catch(() => {
      if (active) setQrData(null);
    });
    return () => { active = false; };
  }, [inviteUrl, qrOpen]);

  const list = data?.duels ?? [];
  const myTurn = list.filter((duel) => duel.status === 'open' && !duel.me.played);
  const waiting = list.filter((duel) => duel.status === 'open' && duel.me.played);
  const finished = list.filter((duel) => duel.status !== 'open');
  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      flash(t('Einladungslink kopiert'));
    } catch {
      flash(t('Kopieren ist hier nicht verfügbar.'));
    }
  };

  return (
    <Page width="normal">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted">{t('COMMUNITY / DUELLE')}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{t('Duelle')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted sm:text-base">
            {t('{questions} gleiche Fragen · {hours} Stunden Zeit. Mehr richtige Antworten gewinnen, bei Gleichstand zählt die Zeit.', { questions: DUEL.questions, hours: DUEL.expiresHours })}
          </p>
        </div>
        <Button onClick={() => setPicking(true)} disabled={!challengeableOpponents.length || isLoading || spacesLoading}>
          <span className="inline-flex items-center gap-2"><Icon name="swords" size={18} />{t('Herausfordern')}</span>
        </Button>
      </div>

      <section className="mb-6 flex flex-col gap-3 rounded-[16px] border border-line bg-surface p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-text"><Icon name="qr" size={19} /></span>
          <div>
            <p className="font-semibold">{t('Jemanden einladen')}</p>
            <p className="mt-0.5 text-sm text-muted">{t('Der Link öffnet die Herausforderung für Mitlernende aus deinem Wissensbereich.')}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2 sm:pl-4">
          <Button size="sm" variant="secondary" onClick={() => void copyInvite()} disabled={!inviteUrl}>
            <span className="inline-flex items-center gap-1.5"><Icon name="copy" size={16} />{t('Einladungslink kopieren')}</span>
          </Button>
          <Button size="sm" variant="secondary" aria-label={t('QR-Code zeigen')} onClick={() => setQrOpen(true)} disabled={!inviteUrl}>
            <Icon name="qr" size={17} />
          </Button>
        </div>
      </section>

      {isLoading && <Spinner label={t('Duelle werden geladen …')} />}
      {data && list.length === 0 && (
        <div className="rounded-[16px] border border-dashed border-line-strong bg-surface px-5 py-8 text-center">
          <Icon name="swords" size={28} className="mx-auto text-muted" />
          <h2 className="mt-3 font-display text-lg font-semibold">{t('Noch keine Duelle')}</h2>
          {challengeableOpponents.length ? (
            <>
              <p className="mx-auto mt-1 max-w-lg text-sm text-muted">{t('Wähle eine Person aus deinem Wissensbereich und starte eine Runde in einem gemeinsamen Fach.')}</p>
              <Button className="mt-4" onClick={() => setPicking(true)}>{t('Erstes Duell starten')}</Button>
            </>
          ) : (
            <div className="mx-auto mt-1 max-w-lg">
              <p className="text-sm text-muted">{data.opponents.length
                ? t('Mit deinen Mitlernenden ist noch kein Fach mit passenden Fragen gemeinsam.')
                : t('Duelle sind mit Personen aus deinem Wissensbereich möglich.')}</p>
              <Link href="/bereich" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-[10px] border border-line bg-surface-2 px-4 text-sm font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-primary">
                {t('Wissensbereich öffnen')} <Icon name="arrowRight" size={16} />
              </Link>
            </div>
          )}
        </div>
      )}

      {myTurn.length > 0 && (
        <section aria-labelledby="my-turn-heading">
          <SectionTitle className="mt-5">
            <span id="my-turn-heading" className="flex items-center gap-2">{t('Du bist dran')} <Pill tone="error">{myTurn.length}</Pill></span>
          </SectionTitle>
          <div className="space-y-2">{myTurn.map((duel) => <DuelRow key={duel.id} duel={duel} onDecline={(id) => decline.mutate(id)} onRematch={() => {}} rematching={false} />)}</div>
        </section>
      )}
      {waiting.length > 0 && (
        <section aria-labelledby="waiting-heading">
          <SectionTitle className="mt-5"><span id="waiting-heading">{t('Warten auf Antwort')}</span></SectionTitle>
          <div className="space-y-2">{waiting.map((duel) => <DuelRow key={duel.id} duel={duel} onDecline={() => {}} onRematch={() => {}} rematching={false} />)}</div>
        </section>
      )}
      {finished.length > 0 && (
        <section aria-labelledby="history-heading">
          <SectionTitle className="mt-6"><span id="history-heading">{t('Letzte Duelle')}</span></SectionTitle>
          <div className="space-y-2">
            {finished.map((duel) => <DuelRow key={duel.id} duel={duel} onDecline={() => {}} onRematch={(item) => create.mutate(item.opponent.username)} rematching={create.isPending} />)}
          </div>
        </section>
      )}

      <Modal open={picking} onClose={() => setPicking(false)} title={t('Herausfordern')}>
        <p className="mb-3 text-sm text-muted">
          {invitedUsername ? t('{name} wurde vorausgewählt. Wähle ein gemeinsames Fach aus.', { name: invitedUsername }) : t('Wähle eine Person aus deinem Wissensbereich und dann ein gemeinsames Fach.')}
        </p>
        <div className="grid max-h-[45dvh] grid-cols-2 gap-2 overflow-y-auto p-0.5 sm:grid-cols-3">
          {data?.opponents.map((candidate) => {
            const selected = opponent === candidate.username;
            return (
              <button
                key={candidate.username}
                type="button"
                onClick={() => {
                  setOpponent(selected ? null : candidate.username);
                  if (!selected) {
                    const common = sharedModulesForMember(availableModules, spacesData?.spaces ?? [], candidate.username);
                    setMod(savedModule(common.map((id) => ({ id }))));
                  }
                }}
                disabled={create.isPending || spacesLoading}
                aria-pressed={selected}
                className={`flex min-w-0 flex-col items-center gap-2 rounded-[14px] border p-3 text-center transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${selected ? 'border-primary bg-primary-soft' : 'border-line bg-surface'}`}
              >
                <Avatar pet={candidate.pet} petStage={candidate.petStage} frame={candidate.frame} size={48} name={candidate.displayName} />
                <span className="w-full truncate text-sm font-semibold">{candidate.displayName}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text">{selected ? t('Ausgewählt') : t('Auswählen')} <Icon name={selected ? 'check' : 'arrowRight'} size={14} /></span>
              </button>
            );
          })}
        </div>
        {!data?.opponents.length && <p className="py-5 text-center text-sm text-muted">{t('Gerade ist niemand für ein Duell verfügbar.')}</p>}
        {opponent && !spacesLoading && sharedModules.length === 0 && (
          <p className="mt-3 text-sm text-muted">{t('Mit dieser Person gibt es noch kein gemeinsames Fach mit passenden Fragen.')}</p>
        )}
        {opponent && sharedModules.length > 0 && mod && (
          <div className="mt-4">
            <p className="mb-2 text-sm font-semibold text-ink">{t('Gemeinsames Fach')}</p>
            <Segmented
              value={mod}
              onChange={setMod}
              options={sharedModules.map((id) => ({
                value: id,
                label: moduleInfo(id).short,
                color: moduleColor(id),
                ariaLabel: moduleInfo(id).name,
              }))}
              ariaLabel={t('Gemeinsames Fach')}
              className="w-full"
            />
          </div>
        )}
        {opponent && (
          <Button full className="mt-4" disabled={!mod || create.isPending} onClick={() => create.mutate(opponent)}>
            <Icon name="swords" size={17} />
            {create.isPending ? t('Wird gestartet …') : t('Herausfordern')}
          </Button>
        )}
      </Modal>

      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title={t('Einladung per QR-Code')}>
        <p className="mb-4 text-sm text-muted">{t('Scanne den Code, um dein Profil als Gegner in deinem Wissensbereich auszuwählen.')}</p>
        <div className="mx-auto flex min-h-60 w-60 items-center justify-center rounded-[16px] border border-line bg-white p-2">
          {qrData ? <img src={qrData} alt={t('QR-Code für deine Duelleinladung')} className="h-56 w-56" /> : <Spinner size="sm" label={t('QR-Code wird erstellt …')} />}
        </div>
        <Button full variant="secondary" className="mt-4" onClick={() => void copyInvite()}>
          <span className="inline-flex items-center gap-2"><Icon name="copy" size={17} />{t('Einladungslink kopieren')}</span>
        </Button>
      </Modal>
      <Toast message={toast} kind="error" />
    </Page>
  );
}
