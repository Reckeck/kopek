package io.kopek.notify

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NoticePlanTest {
  private val minute = 60_000L
  private val day = 24 * 60 * minute
  private val now = 1_800_000_000_000L

  private fun notice(id: String, atMs: Long) =
    Notice(
      key = "reminder:$id:$atMs",
      category = "reminder",
      title = "Reminder",
      body = "Pay $id",
      link = null,
      at = "at-$atMs",
      atMs = atMs,
    )

  private fun plan(vararg notices: Notice, vaultId: String = "vault", version: Int = NoticePlan.VERSION) =
    Plan(
      version = version,
      vaultId = vaultId,
      writtenAtMs = now,
      channelId = "kopek-notices",
      channelName = "Notices",
      channelDescription = "Reminders and payments",
      summaryTitle = "Kopek",
      summaryBody = "{count} more while the app was closed",
      hiddenBody = "Details after unlocking",
      notices = notices.toList(),
    )

  private fun keys(notices: List<Notice>) = notices.map { it.key }

  @Test
  fun dueTakesWhatCameAndNotWhatIsAhead() {
    val past = notice("past", now - minute)
    val exact = notice("exact", now)
    val ahead = notice("ahead", now + minute)
    assertEquals(keys(listOf(past, exact)), keys(NoticePlan.due(plan(ahead, exact, past), emptySet(), now)))
  }

  @Test
  fun dueSkipsWhatWasShown() {
    val shown = notice("shown", now - minute)
    val fresh = notice("fresh", now - 2 * minute)
    assertEquals(listOf(fresh.key), keys(NoticePlan.due(plan(shown, fresh), setOf(shown.key), now)))
  }

  @Test
  fun dueCutsWhatIsOlderThanSevenDays() {
    val stale = notice("stale", now - NoticePlan.STALE_MS - 1)
    val edge = notice("edge", now - NoticePlan.STALE_MS)
    assertEquals(listOf(edge.key), keys(NoticePlan.due(plan(stale, edge), emptySet(), now)))
  }

  @Test
  fun dueTellsOneKeyOnce() {
    val one = notice("one", now - minute)
    assertEquals(1, NoticePlan.due(plan(one, one.copy()), emptySet(), now).size)
  }

  @Test
  fun nextIsTheEarliestUnshownAhead() {
    val soon = notice("soon", now + minute)
    val later = notice("later", now + day)
    val past = notice("past", now - minute)
    val all = plan(later, soon, past)
    assertEquals(soon.atMs, NoticePlan.next(all, emptySet(), now))
    assertEquals(later.atMs, NoticePlan.next(all, setOf(soon.key), now))
    assertNull(NoticePlan.next(all, setOf(soon.key, later.key), now))
    assertNull(NoticePlan.next(plan(), emptySet(), now))
  }

  @Test
  fun aFewDueNoticesAreAllSingles() {
    val due = (1..5).map { notice("n$it", now - it * minute) }.sortedBy { it.atMs }
    val delivery = NoticePlan.split(due)
    assertEquals(due, delivery.singles)
    assertTrue(delivery.summarized.isEmpty())
  }

  @Test
  fun afterALongGapTheNewestFiveAreSinglesAndTheRestASummary() {
    val all = plan(*(1..8).map { notice("n$it", now - it * day / 2) }.toTypedArray())
    val due = NoticePlan.due(all, emptySet(), now)
    val delivery = NoticePlan.split(due)
    assertEquals(5, delivery.singles.size)
    assertEquals(3, delivery.summarized.size)
    assertTrue(delivery.summarized.maxOf { it.atMs } < delivery.singles.minOf { it.atMs })
    assertEquals(keys(due), keys(delivery.all))
    assertEquals("3 more while the app was closed", NoticePlan.summaryBody(all, delivery.summarized.size))
  }

  @Test
  fun shownKeysCarryOverOnlyWhileTheNewPlanHoldsThem() {
    val kept = notice("kept", now - minute)
    val gone = notice("gone", now - 2 * minute)
    val next = plan(kept, notice("new", now + minute))
    assertEquals(setOf(kept.key), NoticePlan.carryOver(setOf(kept.key, gone.key), "vault", next))
  }

  @Test
  fun aPlanOfAnotherVaultStartsClean() {
    val kept = notice("kept", now - minute)
    assertTrue(NoticePlan.carryOver(setOf(kept.key), "other", plan(kept)).isEmpty())
    assertTrue(NoticePlan.carryOver(setOf(kept.key), null, plan(kept)).isEmpty())
  }

  @Test
  fun anUnknownVersionIsNotFired() {
    assertTrue(NoticePlan.usable(plan()))
    assertFalse(NoticePlan.usable(plan(version = 2)))
  }
}
