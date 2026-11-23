import { Card } from '@/components/ui/card';

export function ComingSoon({ phase, items }: { phase: number; items: string[] }) {
  return (
    <Card className="p-6">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Arrives in Phase {phase}
      </p>
      <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <span aria-hidden>·</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
