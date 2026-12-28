import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/utils/cn';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  hint?: string;
  footer?: ReactNode;
  tone?: 'default' | 'danger';
}

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  footer,
  tone = 'default',
}: StatCardProps) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <Icon
            className={cn('size-4', tone === 'danger' ? 'text-destructive' : 'text-muted-foreground')}
          />
        </div>
        <p
          className={cn(
            'text-2xl font-semibold tracking-tight',
            tone === 'danger' && 'text-destructive',
          )}
        >
          {value}
        </p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {footer}
      </CardContent>
    </Card>
  );
}
