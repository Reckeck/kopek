package io.kopek.notify

/** Files that are sealed at rest; [NoticeVault] on a phone, memory in tests. */
interface SealedFiles {
  fun read(name: String): ByteArray?

  fun write(name: String, plain: ByteArray)

  fun delete(name: String)
}

/**
 * The plan, the keys fired for it and the journal of what was shown, each in
 * its sealed file. One owner per piece: the app replaces the plan, a firing
 * adds to the fired keys and to the journal, the app's ack cuts the journal's
 * head. An ack therefore never makes a notice fire again: the fired keys are
 * kept apart from the journal.
 *
 * Every call is a whole read-change-write under one lock of the process (the
 * plugin, a receiver and the worker may come at once).
 */
class NoticeStore(private val files: SealedFiles) {
  /**
   * Run `block` as one step against the store: nobody else reads or writes it
   * meanwhile. The store's own calls may be made inside (the lock re-enters).
   */
  fun <T> locked(block: () -> T): T = synchronized(LOCK, block)

  fun plan(): Plan? = synchronized(LOCK) { readPlan() }

  /** Keep `plan`; the fired keys it still holds stay fired, the others are dropped. */
  fun arm(plan: Plan) =
    synchronized(LOCK) {
      val previous = readState()
      val kept = NoticePlan.carryOver(previous?.shownKeys ?: emptySet(), previous?.vaultId, plan)
      files.write(STATE, NoticeCodec.stateToJson(FiredState(plan.vaultId, kept)).toByteArray())
      files.write(PLAN, NoticeCodec.planToJson(plan).toByteArray())
    }

  /** Forget the plan and its fired keys. The journal stays: the app has not taken it yet. */
  fun disarm() =
    synchronized(LOCK) {
      files.delete(PLAN)
      files.delete(STATE)
    }

  fun shownKeys(): Set<String> = synchronized(LOCK) { readState()?.shownKeys ?: emptySet() }

  /** `notices` of `plan` were shown at `deliveredAt`: they fire no more and wait in the journal. */
  fun markShown(plan: Plan, notices: List<Notice>, deliveredAt: String) {
    if (notices.isEmpty()) return
    synchronized(LOCK) {
      val state = readState()?.takeIf { it.vaultId == plan.vaultId } ?: FiredState(plan.vaultId, emptySet())
      val fresh = notices.filter { it.key !in state.shownKeys }
      val journal = readJournal() + fresh.map {
        Shown(it.key, it.category, it.title, it.body, it.link, it.at, deliveredAt)
      }
      // The journal first: a notice written there and fired again after a crash is
      // dropped by the app's dedup by key; one fired and missing from the journal is lost.
      files.write(JOURNAL, NoticeCodec.journalToJson(journal).toByteArray())
      files.write(
        STATE,
        NoticeCodec.stateToJson(state.copy(shownKeys = state.shownKeys + notices.map { it.key })).toByteArray(),
      )
    }
  }

  /** What was shown and not acked yet, oldest first. */
  fun journal(): List<Shown> = synchronized(LOCK) { readJournal() }

  /** Drop the first `count` journal entries: the app keeps them now. */
  fun ack(count: Int) {
    if (count <= 0) return
    synchronized(LOCK) {
      val rest = readJournal().drop(count)
      if (rest.isEmpty()) {
        files.delete(JOURNAL)
      } else {
        files.write(JOURNAL, NoticeCodec.journalToJson(rest).toByteArray())
      }
    }
  }

  private fun readPlan(): Plan? = files.read(PLAN)?.let { NoticeCodec.planFromJson(String(it)) }

  private fun readState(): FiredState? = files.read(STATE)?.let { NoticeCodec.stateFromJson(String(it)) }

  private fun readJournal(): List<Shown> =
    files.read(JOURNAL)?.let { NoticeCodec.journalFromJson(String(it)) } ?: emptyList()

  companion object {
    const val PLAN = "plan.bin"
    const val STATE = "state.bin"
    const val JOURNAL = "journal.bin"
    private val LOCK = Any()
  }
}

/** What a firing left to do: when the next alarm goes off, if any. */
data class Fired(val delivery: Delivery, val nextAtMs: Long?)

/** One firing of the plan: by an alarm, the catch-up work or after a reboot. */
object NoticeFiring {
  /**
   * Shows what is due and says when to wake next.
   *
   * - `open`: the vault is open, the app tells the notices itself — nothing is
   *   shown or marked, only the next alarm is named.
   * - `canPost`: the system would drop the notices (permission, the app's
   *   switch) — nothing is marked, so the app still tells them at unlock.
   */
  fun fire(
    store: NoticeStore,
    nowMs: Long,
    open: Boolean,
    canPost: Boolean,
    post: (Plan, Delivery) -> Unit,
  ): Fired {
    val none = Delivery(emptyList(), emptyList())
    // Reading, deciding and marking are one step: an alarm and the catch-up work
    // coming at once must not both find the same notice due.
    val decided = store.locked {
      val plan = store.plan() ?: return@locked null
      val shown = store.shownKeys()
      val next = NoticePlan.next(plan, shown, nowMs)
      if (open || !canPost) return@locked Triple(plan, none, next)
      val delivery = NoticePlan.split(NoticePlan.due(plan, shown, nowMs))
      // Marked before it is shown: a notice that then fails to show is still in
      // the journal and reaches the app's bell; shown twice it would ring twice.
      store.markShown(plan, delivery.all, NoticeCodec.isoUtc(nowMs))
      Triple(plan, delivery, next)
    } ?: return Fired(none, null)
    val (plan, delivery, next) = decided
    if (delivery.all.isNotEmpty()) post(plan, delivery)
    return Fired(delivery, next)
  }
}
