import { CONTROL_HEIGHT } from '@/shared/ui/control-size'

/** One pill look for `Tabs` and `RouteTabs`: a muted pill track, the open tab a raised pill. */
export const TAB_LIST_CLASS =
  'scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-muted p-[3px]'

export const TAB_CLASS = [
  'flex h-[1.875rem] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-sm font-medium',
  'text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  'data-[state=active]:bg-background data-[state=active]:text-foreground',
].join(' ')

/**
 * The segmented look (Operations «Список | Календарь», boards 438602, 375046): a muted track, equal segments, the open
 * one a bordered card. The track is a control of the scale (`default`, 40 px); a segment fills it, as in `ToggleGroup`.
 */
export const SEGMENT_LIST_CLASS = [
  `scrollbar-none grid ${CONTROL_HEIGHT.default} min-w-0 max-w-full auto-cols-[minmax(max-content,1fr)] grid-flow-col items-stretch gap-1`,
  'overflow-x-auto rounded-xl bg-muted p-1',
].join(' ')

export const SEGMENT_CLASS = [
  // A segment fills the track on touch as well: `touch-hit` is its 40 px target, so the global 40 px of a tab is off.
  'touch-hit flex min-h-0! shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-transparent px-3 text-sm sm:px-4 font-medium',
  'text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  'data-[state=active]:border-border data-[state=active]:bg-card data-[state=active]:text-foreground',
].join(' ')
