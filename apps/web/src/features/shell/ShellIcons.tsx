import type { SVGProps } from 'react';
import { Icon, type IconName } from '../../components/icons.tsx';

/** Zusätzliche Outline-Icons für Navigation und Community-Einstieg. */
const localPaths = {
  knowledge:
    'M6 7a2 2 0 1 0 0 .01M18 7a2 2 0 1 0 0 .01M12 17a2 2 0 1 0 0 .01M7.7 8.1l3.2 7.1M16.3 8.1l-3.2 7.1M8 7h8',
  duel: 'M14.5 4.5L20 4l-.5 5.5-8.5 8.5-3-3zM9.5 4.5L4 4l.5 5.5 4 4M5 19l3-3m11 3l-3-3',
  live: 'M12 12.5a1 1 0 1 0 0-.01M8.5 9a5 5 0 0 0 0 7M15.5 9a5 5 0 0 1 0 7M5.5 6a9 9 0 0 0 0 13M18.5 6a9 9 0 0 1 0 13',
  upload: 'M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
} as const;

export type ShellIconName = IconName | keyof typeof localPaths;

export function ShellIcon({ name, size = 20, weight = 2, ...rest }: { name: ShellIconName; size?: number; weight?: number } & Omit<SVGProps<SVGSVGElement>, 'stroke'>) {
  if (name in localPaths) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
        <path d={localPaths[name as keyof typeof localPaths]} />
      </svg>
    );
  }
  return <Icon name={name as IconName} size={size} weight={weight} {...rest} />;
}
