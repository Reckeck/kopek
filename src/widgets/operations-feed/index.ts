/**
 * The operations feed (budget rework, W1): the one embedded list of operations — scope locked by the host page,
 * the user's own filters, grows in place, a row opens its card in the page's detail panel.
 */
export { default as OperationsFeed } from './OperationsFeed.vue'
export type { OperationsFeedProps } from './operations-feed.types'
export { FEED_SCROLL_FROM } from './operations-feed.constants'
export type { FeedFilterKind, FeedScope } from './lib/feed-filter'
