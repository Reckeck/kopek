import { cn } from '@/shared/lib/utils'
import { interactiveVariants } from '@/shared/ui/interactive'

export type Variant = 'field' | 'plate' | 'inline' | 'chip' | 'row'

/** One trigger for every look, so the field is never swapped for another control (rule 17). */
export const TRIGGER_VARIANT = { field: 'field', plate: 'bare', inline: 'ghost', chip: 'bare', row: 'ghost' } as const
export const TRIGGER_CLASS: Record<Variant, string> = {
  field: '',
  // The quick-add account plate is content, not a field: two lines (name + balance) on a 52 px card, off the control scale.
  plate: cn(
    interactiveVariants({ kind: 'card' }),
    'h-13 w-full justify-start gap-3 rounded-xl bg-muted px-3.5 text-left font-normal',
  ),
  inline: 'h-auto min-w-0 justify-start gap-3 px-1 py-1 text-left font-normal',
  chip: cn(
    interactiveVariants({ kind: 'card' }),
    'min-w-0 gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium text-foreground',
  ),
  row: '',
}
export const INVALID_CLASS = {
  field: 'border-destructive',
  plate: 'ring-1 ring-destructive',
  inline: 'text-destructive',
  chip: 'border-destructive',
  row: 'text-destructive',
}
