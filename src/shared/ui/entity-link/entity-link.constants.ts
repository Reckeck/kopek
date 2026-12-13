import type { Component } from 'vue'
import {
  ArrowLeftRight,
  Bell,
  Calculator,
  CalendarClock,
  Coins,
  FileText,
  Gauge,
  House,
  Layers,
  ShoppingBasket,
  Tag,
  Target,
  User,
  Wallet,
  Workflow,
  Zap,
} from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { interactiveVariants } from '@/shared/ui/interactive'

/** One icon per kind of entity, the same in links, cards and the palette. */
export const ENTITY_ICONS: Record<EntityKind, Component> = {
  store: Wallet,
  tx: ArrowLeftRight,
  category: Tag,
  contact: User,
  goal: Target,
  budget: Gauge,
  automation: Zap,
  workflow: Workflow,
  reminder: CalendarClock,
  alert: Bell,
  asset: Coins,
  scenario: Calculator,
  defi_position: Layers,
  document: FileText,
  utility_item: House,
  product: ShoppingBasket,
}

/** The link itself: inline, truncating, underlined on hover; the caller may add a colour. */
export const ENTITY_LINK_CLASS = cn(
  'inline-flex max-w-full min-w-0 items-center gap-1 align-bottom text-foreground',
  interactiveVariants({ kind: 'text', underline: true }),
)
