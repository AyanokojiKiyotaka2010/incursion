import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { requirePageUser } from '@/lib/rbac';
import { findCurrentSemester, semesterSummary } from '@/services/expenses';
import { saveBudgetAction } from './actions';

export default async function BudgetPage() {
  await requirePageUser('admin:manage');
  const semester = await findCurrentSemester();

  if (!semester) {
    return (
      <>
        <PageHeader title="Budget" />
        <p className="text-sm text-muted-foreground">No semester exists yet.</p>
      </>
    );
  }

  const s = await semesterSummary(semester.id);
  const allocated = s.byCategory.reduce((sum, c) => sum + c.allocated, 0);

  return (
    <>
      <PageHeader
        title="Budget"
        description={`${semester.label}. Expenses above the approval threshold wait for a CORE decision.`}
      />

      <Card className="max-w-2xl p-6">
        <form action={saveBudgetAction} className="space-y-6">
          <input type="hidden" name="semesterId" value={semester.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="total">Semester budget (₹)</Label>
              <Input id="total" name="total" type="number" min={0} required defaultValue={s.hasBudget ? s.total : ''} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="threshold">Approval threshold (₹)</Label>
              <Input id="threshold" name="threshold" type="number" min={0} required defaultValue={s.threshold} />
            </div>
          </div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">Allocation by category (₹)</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {EXPENSE_CATEGORIES.map((c) => (
                <div key={c} className="space-y-1.5">
                  <Label htmlFor={`alloc_${c}`} className="text-xs text-muted-foreground">
                    {EXPENSE_CATEGORY_LABEL[c]}
                  </Label>
                  <Input
                    id={`alloc_${c}`}
                    name={`alloc_${c}`}
                    type="number"
                    min={0}
                    defaultValue={s.byCategory.find((x) => x.category === c)?.allocated ?? 0}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Currently allocated: {inr(allocated)}
              {s.hasBudget && allocated !== s.total ? ` (budget is ${inr(s.total)})` : ''}
            </p>
          </fieldset>

          <Button type="submit">Save budget</Button>
        </form>
      </Card>
    </>
  );
}
