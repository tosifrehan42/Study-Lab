import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type ContainerSize = 'md' | 'lg' | 'xl';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  readonly size?: ContainerSize;
}

const SIZE_CLASSES: Record<ContainerSize, string> = {
  md: 'max-w-3xl',
  lg: 'max-w-5xl',
  xl: 'max-w-6xl',
};

export function Container({ size = 'lg', className, ...props }: ContainerProps) {
  return <div className={cn('mx-auto w-full px-6 sm:px-10', SIZE_CLASSES[size], className)} {...props} />;
}
