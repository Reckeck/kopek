import type { ListEntry } from '@/entities/transaction'

/**
 * A row of the feed: an operation of the journal, or a card purchase the core placed among them (card-fx D20,
 * purchases-journal J1). The feed asks the core for both under one filter; a host that gives its own rows merges its
 * own purchases with `mergeEntries`.
 */
export type FeedEntry = ListEntry
