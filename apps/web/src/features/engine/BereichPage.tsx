import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { SpaceDto, SpaceMemberDto } from '@lernquest/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { Icon } from '../../components/icons.tsx';
import { Page } from '../../components/Shell.tsx';
import { Button, Card, EmptyState, Modal, Pill, Spinner, Toast } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { api } from '../../lib/api.ts';
import { EngineIcon } from './EngineIcons.tsx';
import { buildInviteUrl } from './engineModel.ts';
import { useSpaces } from './queries.ts';
import { useMe } from '../../lib/queries.ts';

function OwnSpaceCard({
  space,
  onFlash,
}: {
  space: SpaceDto;
  onFlash: (msg: string, kind?: 'info' | 'error' | 'success') => void;
}) {
  const t = useEngineT();
  const qc = useQueryClient();

  const [nameInput, setNameInput] = useState(space.name);
  const [editingName, setEditingName] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [confirmKick, setConfirmKick] = useState<SpaceMemberDto | null>(null);

  useEffect(() => {
    setNameInput(space.name);
  }, [space.name]);

  const inviteUrl =
    space.inviteToken && typeof window !== 'undefined' ? buildInviteUrl(space.inviteToken, window.location.origin) : '';

  const invalidateSpaceDeps = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['spaces'] }),
      qc.invalidateQueries({ queryKey: ['duels'] }),
      qc.invalidateQueries({ queryKey: ['lb'] }),
    ]);
  };

  const renameSpace = useMutation({
    mutationFn: (name: string) => api(`/api/spaces/${encodeURIComponent(space.id)}`, { method: 'PATCH', body: { name } }),
    onSuccess: async () => {
      setEditingName(false);
      await qc.invalidateQueries({ queryKey: ['spaces'] });
      onFlash(t('Name gespeichert'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const rotateInvite = useMutation({
    mutationFn: () => api(`/api/spaces/${encodeURIComponent(space.id)}/invite/rotate`, { method: 'POST', body: {} }),
    onSuccess: async () => {
      setConfirmRotate(false);
      await qc.invalidateQueries({ queryKey: ['spaces'] });
      onFlash(t('Neuer Einladungslink erstellt'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const removeMember = useMutation({
    mutationFn: (username: string) =>
      api(`/api/spaces/${encodeURIComponent(space.id)}/members/${encodeURIComponent(username)}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setConfirmKick(null);
      await invalidateSpaceDeps();
      onFlash(t('Mitglied entfernt'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const submitName = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    renameSpace.mutate(trimmed);
  };

  const copyLink = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      onFlash(t('Link kopiert'), 'success');
    } catch {
      onFlash(inviteUrl, 'info');
    }
  };

  const shareLink = async () => {
    if (!inviteUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: space.name, url: inviteUrl });
        return;
      } catch (err) {
        if ((err as { name?: string }).name === 'AbortError') return;
      }
    }
    await copyLink();
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const otherMembers = space.members.filter((m) => !m.isOwner);

  return (
    <section aria-labelledby="own-space-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="own-space-heading" className="font-display text-xl font-bold text-ink">
          {t('Mein eigener Bereich')}
        </h2>
        <Link
          href="/stoff"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
        >
          <span>{t('Stoff verwalten')}</span>
          <Icon name="chevronRight" size={15} />
        </Link>
      </div>

      <Card className="space-y-5">
        {/* Bereichsname */}
        <div>
          <span className="text-xs font-semibold text-muted">{t('Bereichsname')}</span>
          {editingName ? (
            <form onSubmit={submitName} className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={60}
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                aria-label={t('Bereichsname')}
                className="h-10 min-w-[200px] flex-1 rounded-[10px] border border-line-strong bg-surface-2 px-3 text-base font-medium text-ink outline-none focus:border-primary focus:bg-surface"
              />
              <Button type="submit" size="sm" disabled={renameSpace.isPending || !nameInput.trim()}>
                {t('Speichern')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  setNameInput(space.name);
                  setEditingName(false);
                }}
              >
                {t('Abbrechen')}
              </Button>
            </form>
          ) : (
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="font-display text-lg font-semibold text-ink">{space.name}</p>
              <Button type="button" size="sm" variant="secondary" onClick={() => setEditingName(true)}>
                <EngineIcon name="edit" size={14} />
                {t('Umbenennen')}
              </Button>
            </div>
          )}
        </div>

        {/* Einladungslink */}
        {inviteUrl && (
          <div className="border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">{t('Einladungslink')}</h3>
            <p className="mt-0.5 text-xs text-muted">
              {t('Jede Person mit diesem Link kann beitreten und deine Fächer lernen (ohne eigenes Upload-Recht).')}
            </p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="min-w-0 flex-1 truncate rounded-[10px] border border-line bg-surface-2 px-3 py-2 font-mono text-xs text-ink">
                {inviteUrl}
              </code>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => void copyLink()}>
                  <Icon name="copy" size={14} />
                  {t('Link kopieren')}
                </Button>
                {canShare && (
                  <Button type="button" size="sm" variant="secondary" onClick={() => void shareLink()}>
                    <EngineIcon name="share" size={14} />
                    {t('Teilen')}
                  </Button>
                )}
                <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmRotate(true)}>
                  <Icon name="refresh" size={14} />
                  {t('Link erneuern')}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Fächer im Bereich */}
        <div className="border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink">{t('Fächer in diesem Bereich')}</h3>
          {space.modules.length === 0 ? (
            <p className="mt-1.5 text-sm text-muted">{t('Noch keine Fächer in diesem Bereich.')}</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {space.modules.map((m) => (
                <Pill key={m.id}>
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
                  <span className="text-ink">{m.name}</span>
                  <span className="text-muted">
                    · {m.unitCount === 1 ? t('{count} Vorlesung', { count: 1 }) : t('{count} Vorlesungen', { count: m.unitCount })}
                  </span>
                </Pill>
              ))}
            </div>
          )}
        </div>

        {/* Mitglieder */}
        <div className="border-t border-line pt-4">
          <h3 className="text-sm font-semibold text-ink">{t('Mitglieder ({count})', { count: space.members.length })}</h3>
          <div className="mt-2.5 divide-y divide-line rounded-[12px] border border-line bg-surface-2/40">
            {space.members.map((member) => (
              <div key={member.username} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold text-ink">{member.displayName}</span>
                    {member.isOwner && <Pill tone="primary">{t('Besitzer')}</Pill>}
                  </div>
                  <p className="font-mono text-xs text-muted">@{member.username}</p>
                </div>
                {!member.isOwner && (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger-outline"
                    onClick={() => setConfirmKick(member)}
                  >
                    {t('Entfernen')}
                  </Button>
                )}
              </div>
            ))}
          </div>
          {otherMembers.length === 0 && (
            <p className="mt-2 text-xs text-muted">
              {t('Noch keine weiteren Mitglieder. Teile deinen Link, um gemeinsam zu lernen.')}
            </p>
          )}
        </div>
      </Card>

      <Modal open={confirmRotate} onClose={() => setConfirmRotate(false)} title={t('Einladungslink erneuern?')} size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {t('Der bisherige Einladungslink wird sofort ungültig. Bereits beigetretene Mitglieder bleiben im Bereich.')}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmRotate(false)}>
            {t('Abbrechen')}
          </Button>
          <Button type="button" size="sm" disabled={rotateInvite.isPending} onClick={() => rotateInvite.mutate()}>
            {t('Link erneuern')}
          </Button>
        </div>
      </Modal>

      <Modal open={Boolean(confirmKick)} onClose={() => setConfirmKick(null)} title={t('Mitglied entfernen?')} size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {confirmKick
            ? t('„{name}“ (@{username}) sieht danach keine Fächer, Fragen oder Ranglisten dieses Bereichs mehr.', {
                name: confirmKick.displayName,
                username: confirmKick.username,
              })
            : ''}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmKick(null)}>
            {t('Abbrechen')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="error"
            disabled={removeMember.isPending}
            onClick={() => confirmKick && removeMember.mutate(confirmKick.username)}
          >
            {t('Entfernen')}
          </Button>
        </div>
      </Modal>
    </section>
  );
}

export default function BereichPage() {
  const t = useEngineT();
  const qc = useQueryClient();
  const search = useSearch();
  const joinedId = new URLSearchParams(search).get('joined');
  const { data: me } = useMe();
  const { data, isLoading, error } = useSpaces();
  const [confirmLeave, setConfirmLeave] = useState<SpaceDto | null>(null);
  const [toast, setToast] = useState<{ msg: string; kind: 'info' | 'error' | 'success' } | null>(null);

  const flash = useCallback((msg: string, kind: 'info' | 'error' | 'success' = 'info') => {
    setToast({ msg, kind });
    setTimeout(() => setToast((curr) => (curr?.msg === msg ? null : curr)), 3200);
  }, []);

  const leaveSpace = useMutation({
    mutationFn: (spaceId: string) => {
      if (!me?.user.username) throw new Error('Nicht angemeldet');
      return api(`/api/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(me.user.username)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: async () => {
      setConfirmLeave(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['spaces'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
        qc.invalidateQueries({ queryKey: ['path'] }),
        qc.invalidateQueries({ queryKey: ['knowledge'] }),
        qc.invalidateQueries({ queryKey: ['cards'] }),
        qc.invalidateQueries({ queryKey: ['mastery'] }),
        qc.invalidateQueries({ queryKey: ['duels'] }),
        qc.invalidateQueries({ queryKey: ['lb'] }),
        qc.invalidateQueries({ queryKey: ['discover'] }),
      ]);
      onFlashLeave();
    },
    onError: (err) => flash((err as Error).message, 'error'),
  });

  const onFlashLeave = () => flash(t('Du hast den Bereich verlassen'), 'success');

  if (isLoading) {
    return (
      <Page width="wide" title={t('Wissensbereich')}>
        <Spinner />
      </Page>
    );
  }

  if (error || !data) {
    return (
      <Page width="wide" title={t('Wissensbereich')}>
        <EmptyState icon={<Icon name="alert" size={22} />} title={t('Wissensbereich konnte nicht geladen werden.')} />
      </Page>
    );
  }

  const ownSpace = data.spaces.find((s) => s.isOwner) ?? null;
  const joinedSpaces = data.spaces.filter((s) => !s.isOwner);

  return (
    <Page width="wide" title={t('Wissensbereich')}>
      <Toast message={toast?.msg ?? null} kind={toast?.kind} />

      <div className="space-y-6">
        <header>
          <p className="font-mono text-xs text-muted">{t('COMMUNITY / WISSENSBEREICH')}</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">{t('Wissensbereich')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted sm:text-base">
            {t('Teile deine Fächer per Einladungslink oder lerne in fremden Bereichen mit.')}
          </p>
        </header>

        {joinedId && (
          <Card tone="success" className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-success-text">{t('Du bist dem Wissensbereich beigetreten!')}</span>
            <Link
              href="/lernpfad"
              className="inline-flex items-center gap-1 text-sm font-semibold text-success-text underline underline-offset-2"
            >
              {t('Zum Lernpfad')}
              <Icon name="arrowRight" size={14} />
            </Link>
          </Card>
        )}

        <Card tone="muted" className="flex items-start gap-3">
          <Icon name="info" size={18} className="mt-0.5 shrink-0 text-primary-text" />
          <div>
            <h2 className="text-sm font-semibold text-ink">{t('Was Mitglieder sehen')}</h2>
            <p className="mt-0.5 text-sm leading-6 text-muted">
              {t('Mitglieder eines Wissensbereichs sehen alle Fächer, Vorlesungen, Fragen und Wissenseinträge darin. Außerdem sind Anzeigename, XP, Streak, Ligaplatzierung und Duelle für andere Mitglieder sichtbar.')}
            </p>
          </div>
        </Card>

        {ownSpace && <OwnSpaceCard space={ownSpace} onFlash={flash} />}

        <section aria-labelledby="joined-spaces-heading" className="space-y-3">
          <h2 id="joined-spaces-heading" className="font-display text-xl font-bold text-ink">
            {t('Beigetretene Bereiche')}
          </h2>

          {joinedSpaces.length === 0 ? (
            <EmptyState
              icon={<Icon name="users" size={22} />}
              title={t('Noch keinem anderen Bereich beigetreten')}
              description={t('Wenn dir jemand einen Einladungslink schickt, kannst du dem Wissensbereich beitreten und gemeinsam lernen.')}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {joinedSpaces.map((space) => (
                <Card key={space.id} className="flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg font-semibold text-ink">{space.name}</h3>
                        <p className="text-xs text-muted">
                          {t('von {name}', { name: space.owner.displayName })} (@{space.owner.username}) ·{' '}
                          {t('Mitglieder ({count})', { count: space.members.length })}
                        </p>
                      </div>
                      <Pill className="shrink-0 whitespace-nowrap">{t('Nur Lernzugriff')}</Pill>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">{t('Nur Lernzugriff – nur der Besitzer lädt hoch')}</p>

                    {space.modules.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {space.modules.map((m) => (
                          <Pill key={m.id}>
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
                            <span className="text-ink">{m.name}</span>
                            <span className="text-muted">({m.unitCount})</span>
                          </Pill>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-3 text-sm text-muted">{t('Noch keine Fächer in diesem Bereich.')}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <Link
                      href="/lernpfad"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-primary-text hover:underline"
                    >
                      {t('Zum Lernpfad')}
                      <Icon name="arrowRight" size={14} />
                    </Link>
                    <Button type="button" size="sm" variant="danger-outline" onClick={() => setConfirmLeave(space)}>
                      {t('Bereich verlassen')}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal open={Boolean(confirmLeave)} onClose={() => setConfirmLeave(null)} title={t('Wissensbereich verlassen?')} size="sm">
        <p className="text-sm leading-relaxed text-muted">
          {confirmLeave
            ? t('Du verlierst den Zugriff auf alle Fächer, Fragen, Karteikarten und offenen Duelle aus „{name}“.', {
                name: confirmLeave.name,
              })
            : ''}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => setConfirmLeave(null)}>
            {t('Abbrechen')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="error"
            disabled={leaveSpace.isPending}
            onClick={() => confirmLeave && leaveSpace.mutate(confirmLeave.id)}
          >
            {t('Verlassen')}
          </Button>
        </div>
      </Modal>
    </Page>
  );
}
