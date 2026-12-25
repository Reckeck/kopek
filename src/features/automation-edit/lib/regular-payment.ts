import { dateInputToIso, isoToDateInput } from '@/shared/lib/planning'

import type { RegularPreset } from '@/shared/lib/regular-preset'
import { type TemplateDraft, templateDraftOf } from './template-input'

/**
 * «Регулярный платёж» (boards 482064, 1029000): one repeated operation as the board edits it — the sum, «Что»,
 * «Со счёта», «Когда», «За какой период» (an income), «Если выходной», how it is booked and whether the sum differs.
 */
export type RegularMode = 'self' | 'asks' | 'remind'

export interface RegularFields {
  draft: TemplateDraft
  storeId: string
  /** `m<day>` (monthly), `q<month>-<day>` (quarterly), `w<weekday>` (weekly) or `n<days>` (every N days): one picker. */
  when: string
  /** An income only: `0` this month, `-1` the month before, `''` not set. */
  period: '' | '0' | '-1'
  workdayShift: WorkdayShift
  mode: RegularMode
  varies: boolean
  /** «Обязательный платёж» (budget rework D4): counts as mandatory in the month's flow; read only where it applies. */
  mandatory: boolean
  /** `YYYY-MM-DD` of the first planned date. */
  startsAt: string
}

export const MONTH_DAYS = Array.from({ length: 28 }, (_, index) => index + 1)
export const WEEKDAY_NUMBERS = [0, 1, 2, 3, 4, 5, 6]

export function whenOf(schedule: Schedule): string {
  if ('monthly' in schedule) return `m${schedule.monthly.day}`
  if ('quarterly' in schedule) return `q${schedule.quarterly.month}-${schedule.quarterly.day}`
  if ('weekly' in schedule) return `w${schedule.weekly.weekday}`
  return `n${schedule.every_n_days.days}`
}

export function scheduleOfWhen(when: string): Schedule | null {
  const quarter = /^q([1-3])-(\d+)$/.exec(when)
  if (quarter) {
    const day = Number(quarter[2])
    return day >= 1 && day <= 31 ? { quarterly: { day, month: Number(quarter[1]) } } : null
  }
  const value = Number(when.slice(1))
  if (!Number.isInteger(value)) return null
  if (when.startsWith('m') && value >= 1 && value <= 31) return { monthly: { day: value } }
  if (when.startsWith('w') && value >= 0 && value <= 6) return { weekly: { weekday: value } }
  if (when.startsWith('n') && value >= 1) return { every_n_days: { days: value } }
  return null
}

/** The fields of a stored repeat, or of a new expense booked from `storeId` on today's day of the month. */
export function regularFieldsOf(
  automation: Automation | null,
  storeId: string,
  today: string,
  preset: RegularPreset | null = null,
): RegularFields {
  if (!automation) {
    const day = preset?.day ?? Number(today.slice(8, 10))
    return {
      draft: {
        ...templateDraftOf(null),
        ...(preset?.amount ? { amount: preset.amount } : {}),
        ...(preset?.category ? { category: preset.category } : {}),
        ...(preset?.payee ? { comment: preset.payee } : {}),
      },
      storeId,
      when: `m${Math.min(28, Math.max(1, day || 1))}`,
      period: '',
      workdayShift: 'none',
      mode: 'asks',
      varies: false,
      mandatory: true,
      startsAt: today,
    }
  }
  const template = automation.template as unknown as Transaction
  const offset = automation.for_month_offset
  return {
    draft: templateDraftOf(template),
    storeId,
    when: whenOf(automation.schedule),
    period: offset === 0 ? '0' : offset === -1 ? '-1' : '',
    workdayShift: automation.workday_shift,
    mode: automation.asks ? 'asks' : 'self',
    varies: automation.amount_mode === 'varies',
    mandatory: automation.mandatory ?? true,
    startsAt: isoToDateInput(automation.starts_at) || today,
  }
}

/**
 * Whether «Обязательный платёж» means anything for the draft: an expense, or a transfer to a person. An income and
 * a move between own accounts are never mandatory spending, whatever the switch says (core `scheduled_class`).
 */
export function mandatoryApplies(draft: Pick<TemplateDraft, 'kind' | 'to' | 'toContactId'>): boolean {
  return draft.kind === 'payment' || (draft.kind === 'transfer' && !draft.to && Boolean(draft.toContactId))
}

/** What the save sends for a repeat; `template` is the operation the draft makes. */
export function regularInputOf(
  fields: RegularFields,
  schedule: Schedule,
  template: TransactionInput,
  kept: {
    name: string
    active: boolean
    preset: AutomationPreset | null
    time: string | null
    optional?: boolean
    operationTemplateId?: string
  },
): AutomationInput {
  const input: AutomationInput = {
    name: kept.name.trim(),
    active: kept.active,
    preset: kept.preset,
    schedule,
    starts_at: dateInputToIso(fields.startsAt),
    template,
    amount_mode: fields.varies ? 'varies' : 'fixed',
    workday_shift: fields.workdayShift,
    time: kept.time,
    asks: fields.mode === 'asks',
    optional: kept.optional ?? false,
  }
  if (fields.draft.kind === 'topup' && fields.period !== '') input.for_month_offset = Number(fields.period)
  // Always sent where it applies: an edit without it would reset the switch to the default (W3a).
  if (mandatoryApplies(fields.draft)) input.mandatory = fields.mandatory
  if (kept.operationTemplateId) input.operation_template_id = kept.operationTemplateId
  return input
}

/** «Только напомнить»: the same date and repeat as a reminder whose «Оплатить» fills the payment. */
export function reminderInputOf(fields: RegularFields, schedule: Schedule, text: string, dueAt: string): ReminderInput {
  const repeat: ReminderRepeat =
    'monthly' in schedule
      ? { every: 1, unit: 'month' }
      : 'quarterly' in schedule
        ? { every: 3, unit: 'month' }
        : 'weekly' in schedule
          ? { every: 1, unit: 'week' }
          : { every: schedule.every_n_days.days, unit: 'day' }
  return {
    text: text.trim(),
    due_at: dueAt,
    repeat,
    pay: { store_id: fields.storeId || null, category: fields.draft.category || null },
  }
}
