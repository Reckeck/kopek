package io.kopek.notify

/** One notice of a plan: everything in it may be shown on a locked phone. */
data class Notice(
  val key: String,
  val category: String,
  val title: String,
  val body: String,
  val link: String?,
  /** RFC3339, as the app keeps it; goes back to the app untouched. */
  val at: String,
  val atMs: Long,
)

/** What may be shown while the vault is locked, as the app sent it. */
data class Plan(
  val version: Int,
  val vaultId: String,
  val writtenAtMs: Long,
  val channelId: String,
  val channelName: String,
  val channelDescription: String,
  val summaryTitle: String,
  /** `{count}` stands for the number of notices the summary replaces. */
  val summaryBody: String,
  /** What a locked screen shows instead of a notice's body. */
  val hiddenBody: String,
  val notices: List<Notice>,
)

/**
 * What one firing does with the due notices: [singles] are shown one by one,
 * [summarized] together as one notice. All of them count as shown.
 */
data class Delivery(val singles: List<Notice>, val summarized: List<Notice>) {
  val all: List<Notice> get() = summarized + singles
}

/**
 * The rules of firing a plan. Plain Kotlin with no Android types: time
 * comparison and set membership only, tested on the JVM.
 */
object NoticePlan {
  const val VERSION = 1

  /** After a long gap: this many notices one by one, the older ones in a summary. */
  const val MAX_SINGLES = 5

  /** Nothing older is shown; the app's unlocked sweep has the same limit. */
  const val STALE_MS = 7L * 24 * 60 * 60 * 1000

  /** A plan this build can fire. */
  fun usable(plan: Plan): Boolean = plan.version == VERSION

  /** The notices whose time came, not shown yet and not stale, oldest first. */
  fun due(plan: Plan, shown: Set<String>, nowMs: Long, staleMs: Long = STALE_MS): List<Notice> =
    plan.notices
      .filter { it.atMs <= nowMs && nowMs - it.atMs <= staleMs && it.key !in shown }
      .distinctBy { it.key }
      .sortedBy { it.atMs }

  /** When the next alarm goes off: the earliest notice still ahead; `null` when none is left. */
  fun next(plan: Plan, shown: Set<String>, nowMs: Long): Long? =
    plan.notices
      .filter { it.atMs > nowMs && it.key !in shown }
      .minOfOrNull { it.atMs }

  /** The newest [maxSingles] of `due` (oldest first) one by one, the rest in a summary. */
  fun split(due: List<Notice>, maxSingles: Int = MAX_SINGLES): Delivery {
    val older = (due.size - maxSingles).coerceAtLeast(0)
    return Delivery(singles = due.drop(older), summarized = due.take(older))
  }

  /**
   * The shown keys kept when a new plan replaces the old one: those the new
   * plan still holds (they must not fire again), nothing else. A plan of
   * another vault starts clean.
   */
  fun carryOver(shown: Set<String>, previousVaultId: String?, plan: Plan): Set<String> {
    if (previousVaultId != plan.vaultId) return emptySet()
    val keys = plan.notices.mapTo(HashSet()) { it.key }
    return shown.filterTo(HashSet()) { it in keys }
  }

  /** The body of the summary notice for `count` notices. */
  fun summaryBody(plan: Plan, count: Int): String = plan.summaryBody.replace("{count}", count.toString())
}
