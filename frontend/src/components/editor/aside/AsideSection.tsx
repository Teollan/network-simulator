import type { ReactNode } from 'react';
import { cn } from 'cn';

interface AsideSectionProps {
  title: string;
  description?: string;
  className?: string;
  children?: ReactNode;
}

export const AsideSection = ({
  title,
  description,
  className,
  children,
}: AsideSectionProps) => (
  <section className={cn('flex flex-col gap-3', className)}>
    <header className="flex flex-col gap-1">
      <h2 className="text-sm font-semibold">
        {title}
      </h2>

      {description && (
        <p className="text-xs text-muted-foreground">
          {description}
        </p>
      )}
    </header>

    {children}
  </section>
);
