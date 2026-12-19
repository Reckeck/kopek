import type { RouteLocationRaw } from 'vue-router'

import { todoRoute } from './todo'

export interface NextPayment {
  title: string
  date: string
  amount: number | null
  currency: string | null
  overdue: boolean
  item: UpcomingItem | null
  to: RouteLocationRaw | null
}

export function agendaPayment(item: UpcomingItem): NextPayment {
  return {
    title: item.title,
    date: item.date,
    amount: item.amount === null ? null : Math.abs(Number(item.amount)),
    currency: item.asset?.symbol ?? null,
    overdue: false,
    item,
    to: null,
  }
}

export function overdueBill(
  todo: TodayTodo,
  currency: string | null,
  t: (key: string, values: Record<string, unknown>) => string,
): NextPayment {
  return {
    title: t('home.tasks.todo.utility_overdue', { name: todo.title }),
    date: todo.date ?? '',
    amount: todo.amount === null ? null : Math.abs(Number(todo.amount)),
    currency,
    overdue: true,
    item: null,
    to: todoRoute(todo),
  }
}
