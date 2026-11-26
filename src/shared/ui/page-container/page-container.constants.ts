import type { PageInset } from './page-container.types'

/** The outer box: the sides, with the safe area of a landscape cutout added. */
export const PAGE_INSET_CLASS: Record<PageInset, string> = {
  page: 'pl-[calc(var(--page-gutter-start)+var(--safe-left))] pr-[calc(var(--page-gutter)+var(--safe-right))]',
  none: '',
}

/** The inner box: the page's maximum width, centred. */
export const PAGE_BODY_CLASS: Record<PageInset, string> = {
  page: 'mx-auto w-full max-w-(--container-page)',
  none: 'h-full w-full',
}
