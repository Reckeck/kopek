import type { DetailPanelFrom } from './detail-panel.types'

/**
 * Beside the reading column (owner, 27.11; Q32): the panel sticks where it starts — 8 px under the top bar, the
 * scroller's top padding, which a sticky box keeps clear of — so scrolling moves it by nothing. It is as tall as the
 * page's scroller (`--page-view-height`, set by the shell) less that 8 px and the page's 24 px bottom padding, and
 * never scrolls as a whole (owner, 26.12: only `DetailPanelScroll` parts do), so it never slides away with the list. Below its breakpoint it is a plain card in the flow.
 * One width for every page (Q85; boards 850008/06: 400 wide): 20rem from md, 25rem from lg, never the content's —
 * callers do not override it, long content wraps or scrolls inside. Full class strings, as Tailwind reads them from source.
 * A panel docked from `lg` keeps 20rem between md and lg too: beside the column it took its content's width there and
 * squeezed the list to «За…» (owner, 29.11, a zoomed window).
 */
export const DETAIL_PANEL_DOCK_CLASS: Record<DetailPanelFrom, string> = {
  md: 'md:sticky md:top-0 md:h-[calc(var(--page-view-height,100dvh)-2rem)] md:w-80 md:shrink-0 lg:w-100',
  lg: 'md:w-80 md:shrink-0 lg:sticky lg:top-0 lg:h-[calc(var(--page-view-height,100dvh)-2rem)] lg:w-100 lg:shrink-0',
}
