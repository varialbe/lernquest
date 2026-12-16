import { lazy, Suspense } from 'react';
import type { Question } from '@lernquest/shared';
import { useQuizT } from '../i18n/features/quiz.ts';
import { Markdown } from './Markdown.tsx';

const Mermaid = lazy(() => import('./Mermaid.tsx'));

/** Daten zur Frage (Graph, Code, Tabelle). Diagramme lassen sich antippen und erkunden. */
export function QuestionContext({ context }: { context: NonNullable<Question['context']> }) {
  const t = useQuizT();
  const { type, content, language, caption, frames } = context;

  return (
    <figure className="space-y-2">
      {type === 'mermaid' ? (
        <Suspense
          fallback={
            <div className="h-44 animate-pulse rounded-[16px] border border-line bg-surface-2 motion-reduce:animate-none" />
          }
        >
          <Mermaid
            code={content}
            caption={caption}
            frames={frames?.length ? [{ content, caption: caption ?? t('Start') }, ...frames] : undefined}
          />
        </Suspense>
      ) : type === 'code' ? (
        <div className="overflow-hidden rounded-[16px] border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line bg-surface-2 px-3.5 py-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
              {language || t('Code')}
            </span>
          </div>
          <div className="max-h-[54dvh] overflow-auto p-3 lg:max-h-[calc(100dvh-14rem)]">
            <Markdown
              text={`\`\`\`\`${language ?? ''}\n${content}\n\`\`\`\``}
              className="[&_pre]:my-0 [&_pre]:border-0 [&_pre]:p-3 [&_pre]:text-[14px]"
            />
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[16px] border border-line bg-surface">
          <div className="border-b border-line bg-surface-2 px-3.5 py-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t('Tabelle')}
            </span>
          </div>
          <div className="max-h-[54dvh] overflow-auto p-3 lg:max-h-[calc(100dvh-14rem)]">
            <Markdown text={content} className="text-[15px] [&_table]:my-0 [&_table]:w-full" />
          </div>
        </div>
      )}
      {caption && type !== 'mermaid' && (
        <figcaption className="px-1 text-[13px] font-medium text-muted">{caption}</figcaption>
      )}
      {caption && type === 'mermaid' && !frames?.length && (
        <figcaption className="px-1 text-[13px] font-medium text-muted">{caption}</figcaption>
      )}
    </figure>
  );
}
