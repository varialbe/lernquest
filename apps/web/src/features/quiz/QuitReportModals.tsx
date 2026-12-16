import { useState } from 'react';
import type { ClientQuestion, RunKind } from '@lernquest/shared';
import { Mascot } from '../../components/Pet.tsx';
import { Button, Modal } from '../../components/ui.tsx';
import { useQuizT } from '../../i18n/features/quiz.ts';
import { api } from '../../lib/api.ts';

export function QuitModal({
  open,
  runKind,
  free,
  onClose,
  onConfirm,
}: {
  open: boolean;
  runKind?: RunKind;
  free?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useQuizT();
  const message =
    runKind === 'duel'
      ? t('Du kannst das Duell später neu beginnen – mit denselben Fragen.')
      : runKind === 'exam'
        ? t('Dieser Klausur-Check wird dann nicht gewertet.')
        : free
          ? t('Dein Fortschritt in diesem Level geht verloren.')
          : t('Dein Fortschritt in diesem Level geht verloren.');

  return (
    <Modal open={open} onClose={onClose} title={t('Wirklich aufhören?')}>
      <div className="flex items-center gap-3">
        <Mascot pose="sad" size={84} />
        <p className="text-[15px] text-muted">{message}</p>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        <Button full onClick={onClose}>
          {t('Weiterlernen')}
        </Button>
        <Button full variant="danger-outline" onClick={onConfirm}>
          {t('Beenden')}
        </Button>
      </div>
    </Modal>
  );
}

export function ReportDialog({
  q,
  open,
  onClose,
}: {
  q: ClientQuestion;
  open: boolean;
  onClose: (sent: boolean) => void;
}) {
  const t = useQuizT();
  const [reason, setReason] = useState<'wrong_answer' | 'unclear' | 'typo' | 'other'>('wrong_answer');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      await api('/api/reports', {
        method: 'POST',
        body: { questionId: q.id, reason, comment: comment || undefined },
      });
      onClose(true);
    } catch {
      onClose(false);
    } finally {
      setBusy(false);
    }
  };

  const reasons = [
    ['wrong_answer', 'Die markierte Antwort ist falsch'],
    ['unclear', 'Die Frage ist unklar'],
    ['typo', 'Tipp- oder Formelfehler'],
    ['other', 'Etwas anderes'],
  ] as const;

  return (
    <Modal open={open} onClose={() => onClose(false)} title={t('Frage melden')}>
      <div className="space-y-2">
        {reasons.map(([v, label]) => (
          <label
            key={v}
            className={`flex cursor-pointer items-center gap-3 rounded-[12px] border p-3 text-sm font-medium transition-colors ${
              reason === v ? 'border-primary bg-primary-soft text-ink' : 'border-line bg-surface text-ink hover:border-line-strong'
            }`}
          >
            <input
              type="radio"
              name="reason"
              className="accent-[var(--c-primary)]"
              checked={reason === v}
              onChange={() => setReason(v)}
            />
            {t(label)}
          </label>
        ))}
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1000}
          placeholder={t('Optional: Was genau stimmt nicht?')}
          className="mt-1 h-24 w-full resize-none rounded-[12px] border border-line bg-surface-2 p-3 text-sm text-ink outline-none focus:border-primary"
        />
      </div>
      <Button full className="mt-4" onClick={send} disabled={busy}>
        {t('Melden')}
      </Button>
    </Modal>
  );
}
