import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MODULE_COLORS, type ModuleColor, type ModuleId, type SpaceModuleDto } from '@lernquest/shared';
import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/icons.tsx';
import { Button, Card, IconButton, Modal, Pill } from '../../components/ui.tsx';
import { useEngineT } from '../../i18n/features/engine.ts';
import { api } from '../../lib/api.ts';
import { EngineIcon } from './EngineIcons.tsx';

function ColorPicker({ value, onChange }: { value: ModuleColor; onChange: (c: ModuleColor) => void }) {
  const t = useEngineT();
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Farbe')}>
      {MODULE_COLORS.map((color) => {
        const selected = value === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={t('Farbe auswählen: {color}', { color })}
            onClick={() => onChange(color)}
            className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
              selected ? 'scale-110 border-ink' : 'border-transparent hover:scale-105'
            }`}
            style={{ backgroundColor: color }}
          >
            {selected && <Icon name="check" size={14} weight={2.5} className="text-white drop-shadow" />}
          </button>
        );
      })}
    </div>
  );
}

export function SubjectManager({
  modules,
  selectedModuleId,
  onSelectModule,
  canManage,
  onFlash,
}: {
  modules: SpaceModuleDto[];
  selectedModuleId: ModuleId | null;
  onSelectModule: (id: ModuleId) => void;
  canManage: boolean;
  onFlash: (msg: string, kind?: 'info' | 'error' | 'success') => void;
}) {
  const t = useEngineT();
  const qc = useQueryClient();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<ModuleColor>(MODULE_COLORS[0]);

  const [editing, setEditing] = useState<SpaceModuleDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<ModuleColor>(MODULE_COLORS[0]);

  const [deleting, setDeleting] = useState<SpaceModuleDto | null>(null);

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['spaces'] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
      qc.invalidateQueries({ queryKey: ['path'] }),
      qc.invalidateQueries({ queryKey: ['uploads'] }),
      qc.invalidateQueries({ queryKey: ['knowledge'] }),
      qc.invalidateQueries({ queryKey: ['cards'] }),
      qc.invalidateQueries({ queryKey: ['mastery'] }),
      qc.invalidateQueries({ queryKey: ['discover'] }),
    ]);
  };

  const createMod = useMutation({
    mutationFn: (body: { name: string; color: ModuleColor }) =>
      api<{ id?: ModuleId; module?: { id: ModuleId } }>('/api/modules', { method: 'POST', body }),
    onSuccess: async (res) => {
      const createdId = res.module?.id ?? res.id;
      setNewName('');
      setCreating(false);
      await invalidateAll();
      if (createdId) onSelectModule(createdId);
      onFlash(t('Fach angelegt'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const updateMod = useMutation({
    mutationFn: ({ id, name, color }: { id: ModuleId; name: string; color: ModuleColor }) =>
      api(`/api/modules/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name, color } }),
    onSuccess: async () => {
      setEditing(null);
      await invalidateAll();
      onFlash(t('Fach aktualisiert'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const deleteMod = useMutation({
    mutationFn: (id: ModuleId) => api(`/api/modules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async (_, id) => {
      setDeleting(null);
      await invalidateAll();
      if (selectedModuleId === id) {
        const remaining = modules.find((m) => m.id !== id);
        if (remaining) onSelectModule(remaining.id);
      }
      onFlash(t('Fach gelöscht'), 'success');
    },
    onError: (err) => onFlash((err as Error).message, 'error'),
  });

  const submitCreate = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    createMod.mutate({ name: trimmed, color: newColor });
  };

  const openEdit = (m: SpaceModuleDto) => {
    setEditing(m);
    setEditName(m.name);
    const matched = (MODULE_COLORS as readonly string[]).includes(m.color) ? (m.color as ModuleColor) : MODULE_COLORS[0];
    setEditColor(matched);
  };

  const submitEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    updateMod.mutate({ id: editing.id, name: trimmed, color: editColor });
  };

  const showInlineCreate = modules.length === 0 || creating;

  return (
    <section aria-labelledby="engine-subjects-heading">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EngineIcon name="folder" size={18} className="text-primary-text" />
            <h2 id="engine-subjects-heading" className="font-display text-lg font-bold text-ink">
              {canManage ? t('1. Fach wählen oder anlegen') : t('Meine Fächer')}
            </h2>
          </div>
          {canManage && modules.length > 0 && !creating && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setNewColor(MODULE_COLORS[modules.length % MODULE_COLORS.length]!);
                setCreating(true);
              }}
            >
              {t('+ Neues Fach')}
            </Button>
          )}
        </div>

        {modules.length === 0 && !canManage && (
          <p className="mt-2 text-sm text-muted">
            {t('Noch kein Fach angelegt. Lege zuerst ein Fach an, in das dein Stoff gehört.')}
          </p>
        )}

        {modules.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {modules.map((m) => {
              const selected = m.id === selectedModuleId;
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 rounded-[12px] border px-3 py-2.5 transition-colors ${
                    selected && canManage ? 'border-primary bg-primary-soft/60' : 'border-line bg-surface-2/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectModule(m.id)}
                    aria-pressed={canManage ? selected : undefined}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: m.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{m.name}</span>
                      <span className="block text-xs text-muted">
                        {m.unitCount === 1
                          ? t('{count} Vorlesung', { count: 1 })
                          : t('{count} Vorlesungen', { count: m.unitCount })}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    {selected && canManage && (
                      <Pill tone="primary" className="mr-1 hidden sm:inline-flex">
                        <Icon name="check" size={12} />
                      </Pill>
                    )}
                    <IconButton label={t('Fach bearbeiten')} size="sm" onClick={() => openEdit(m)}>
                      <EngineIcon name="edit" size={15} />
                    </IconButton>
                    <IconButton
                      label={t('Fach löschen')}
                      size="sm"
                      onClick={() => setDeleting(m)}
                      className="hover:border-error/40 hover:bg-error-soft hover:text-error-text"
                    >
                      <EngineIcon name="trash" size={15} />
                    </IconButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {canManage && showInlineCreate && (
          <form onSubmit={submitCreate} className={`${modules.length > 0 ? 'mt-3 border-t border-line pt-3' : 'mt-3'} space-y-3`}>
            {modules.length === 0 && (
              <p className="text-sm text-muted">
                {t('Noch kein Fach angelegt. Lege zuerst ein Fach an, in das dein Stoff gehört.')}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="block min-w-0 flex-1">
                <span className="mb-1 block text-xs font-semibold text-muted">{t('Name des Fachs')}</span>
                <input
                  type="text"
                  maxLength={80}
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t('z. B. Lineare Algebra')}
                  className="h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-sm font-medium text-ink outline-none placeholder:text-muted/70 focus:border-primary"
                />
              </label>
              <div className="flex shrink-0 items-center gap-2">
                <Button type="submit" size="sm" disabled={createMod.isPending || !newName.trim()}>
                  {modules.length === 0 ? t('Erstes Fach anlegen') : t('Anlegen')}
                </Button>
                {modules.length > 0 && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setCreating(false)}>
                    {t('Abbrechen')}
                  </Button>
                )}
              </div>
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-muted">{t('Farbe')}</span>
              <ColorPicker value={newColor} onChange={setNewColor} />
            </div>
          </form>
        )}
      </Card>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={t('Fach bearbeiten')} size="sm">
        <form onSubmit={submitEdit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-muted">{t('Name des Fachs')}</span>
            <input
              type="text"
              maxLength={80}
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-line-strong bg-surface-2 px-3 text-base text-ink outline-none focus:border-primary focus:bg-surface"
            />
          </label>
          <div>
            <span className="mb-1.5 block text-sm font-semibold text-muted">{t('Farbe')}</span>
            <ColorPicker value={editColor} onChange={setEditColor} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>
              {t('Abbrechen')}
            </Button>
            <Button type="submit" size="sm" disabled={updateMod.isPending || !editName.trim()}>
              {t('Speichern')}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={deleting ? t('Fach „{name}“ löschen?', { name: deleting.name }) : undefined}
        size="sm"
      >
        <p className="text-sm leading-relaxed text-muted">
          {t('Alle Vorlesungen, Level, Fragen, Wissenseinträge, Karteikarten und offenen Duelle in diesem Fach werden unwiderruflich gelöscht.')}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setDeleting(null)}>
            {t('Abbrechen')}
          </Button>
          <Button
            type="button"
            variant="error"
            size="sm"
            disabled={deleteMod.isPending}
            onClick={() => deleting && deleteMod.mutate(deleting.id)}
          >
            {t('Endgültig löschen')}
          </Button>
        </div>
      </Modal>
    </section>
  );
}
