package io.kopek.notify

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MemoryFiles : SealedFiles {
  val files = HashMap<String, ByteArray>()

  override fun read(name: String): ByteArray? = files[name]

  override fun write(name: String, plain: ByteArray) {
    files[name] = plain
  }

  override fun delete(name: String) {
    files.remove(name)
  }
}

class NoticeStoreTest {
  private val minute = 60_000L
  private val now = 1_798_192_800_000L // 2026-12-25T10:00:00Z

  private fun notice(id: String, atMs: Long, link: String? = null) =
    Notice("reminder:$id:$atMs", "reminder", "Reminder", "Pay \"$id\" — 5 ₽", link, NoticeCodec.isoUtc(atMs), atMs)

  private fun plan(vararg notices: Notice, vaultId: String = "vault") =
    Plan(1, vaultId, now, "kopek-notices", "Notices", "Reminders", "Kopek", "{count} more", "Details after unlocking", notices.toList())

  @Test
  fun aPlanSurvivesJson() {
    val original = plan(notice("one", now, link = "/bills"), notice("two", now + minute))
    assertEquals(original, NoticeCodec.planFromJson(NoticeCodec.planToJson(original)))
  }

  @Test
  fun aPlanFromRustIsRead() {
    val json =
      """{"version":1,"vaultId":"vault","writtenAtMs":1,"channel":{"id":"kopek-notices","name":"Notices",
        "description":"Reminders"},"summaryTitle":"Kopek","summaryBody":"{count} more","notices":[{"key":"k",
        "category":"loan","title":"Loan payment","body":"b","link":null,"at":"2026-12-25T10:00:00Z",
        "atMs":1798192800000}]}"""
    val read = NoticeCodec.planFromJson(json)
    assertNotNull(read)
    assertEquals("loan", read!!.notices[0].category)
    assertNull(read.notices[0].link)
    assertEquals(1_798_192_800_000L, read.notices[0].atMs)
  }

  @Test
  fun garbageAndAnotherVersionAreNoPlan() {
    assertNull(NoticeCodec.planFromJson("not json"))
    assertNull(NoticeCodec.planFromJson("{}"))
    assertNull(NoticeCodec.planFromJson(NoticeCodec.planToJson(plan().copy(version = 2))))
    assertNull(NoticeCodec.stateFromJson("""{"version":2,"vaultId":"v","shownKeys":[]}"""))
    assertTrue(NoticeCodec.journalFromJson("[]").isEmpty())
  }

  @Test
  fun aMomentIsWrittenAsTheAppWritesIt() {
    assertEquals("2026-12-25T10:00:00Z", NoticeCodec.isoUtc(now))
    assertEquals("1970-01-01T00:00:00Z", NoticeCodec.isoUtc(0))
  }

  @Test
  fun whatWasShownGoesToTheJournalAndFiresNoMore() {
    val store = NoticeStore(MemoryFiles())
    val one = notice("one", now - minute)
    val armed = plan(one, notice("two", now + minute))
    store.arm(armed)
    store.markShown(armed, listOf(one), "2026-12-25T10:00:00Z")
    store.markShown(armed, listOf(one), "2026-12-25T10:05:00Z")

    assertEquals(setOf(one.key), store.shownKeys())
    assertEquals(1, store.journal().size)
    assertEquals(one.key, store.journal()[0].key)
    assertEquals("2026-12-25T10:00:00Z", store.journal()[0].deliveredAt)
  }

  @Test
  fun anAckCutsTheJournalAndFiresNothingAgain() {
    val store = NoticeStore(MemoryFiles())
    val one = notice("one", now - 2 * minute)
    val two = notice("two", now - minute)
    val armed = plan(one, two)
    store.arm(armed)
    store.markShown(armed, listOf(one, two), "2026-12-25T10:00:00Z")

    store.ack(1)
    assertEquals(listOf(two.key), store.journal().map { it.key })
    store.ack(5)
    assertTrue(store.journal().isEmpty())
    assertEquals(setOf(one.key, two.key), store.shownKeys())
    assertTrue(NoticePlan.due(armed, store.shownKeys(), now).isEmpty())
  }

  @Test
  fun aNewPlanKeepsTheFiredKeysItStillHolds() {
    val store = NoticeStore(MemoryFiles())
    val kept = notice("kept", now - minute)
    val gone = notice("gone", now - 2 * minute)
    val first = plan(kept, gone)
    store.arm(first)
    store.markShown(first, listOf(kept, gone), "2026-12-25T10:00:00Z")

    store.arm(plan(kept, notice("new", now + minute)))
    assertEquals(setOf(kept.key), store.shownKeys())
    assertEquals(2, store.journal().size)

    store.arm(plan(kept, vaultId = "other"))
    assertTrue(store.shownKeys().isEmpty())
  }

  @Test
  fun disarmForgetsThePlanAndKeepsTheJournal() {
    val store = NoticeStore(MemoryFiles())
    val one = notice("one", now - minute)
    val armed = plan(one)
    store.arm(armed)
    store.markShown(armed, listOf(one), "2026-12-25T10:00:00Z")
    store.disarm()

    assertNull(store.plan())
    assertTrue(store.shownKeys().isEmpty())
    assertEquals(1, store.journal().size)
  }

  @Test
  fun aFiringShowsWhatIsDueOnceAndNamesTheNextAlarm() {
    val store = NoticeStore(MemoryFiles())
    val due = notice("due", now - minute)
    val ahead = notice("ahead", now + 5 * minute)
    store.arm(plan(due, ahead))
    val posted = ArrayList<Delivery>()

    val first = NoticeFiring.fire(store, now, open = false, canPost = true) { _, delivery -> posted.add(delivery) }
    assertEquals(listOf(due.key), first.delivery.singles.map { it.key })
    assertEquals(ahead.atMs, first.nextAtMs)

    val second = NoticeFiring.fire(store, now + minute, open = false, canPost = true) { _, delivery -> posted.add(delivery) }
    assertTrue(second.delivery.all.isEmpty())
    assertEquals(1, posted.size)
    assertEquals("2026-12-25T10:00:00Z", store.journal()[0].deliveredAt)
  }

  @Test
  fun anOpenVaultOrBlockedNoticesFireNothingAndMarkNothing() {
    val store = NoticeStore(MemoryFiles())
    val due = notice("due", now - minute)
    val ahead = notice("ahead", now + 5 * minute)
    store.arm(plan(due, ahead))
    var posted = 0

    val open = NoticeFiring.fire(store, now, open = true, canPost = true) { _, _ -> posted++ }
    val blocked = NoticeFiring.fire(store, now, open = false, canPost = false) { _, _ -> posted++ }

    assertEquals(0, posted)
    assertEquals(ahead.atMs, open.nextAtMs)
    assertEquals(ahead.atMs, blocked.nextAtMs)
    assertTrue(store.journal().isEmpty())
    assertTrue(store.shownKeys().isEmpty())
  }

  /** The notice is in the journal before the screen is asked: the poster already sees it marked. */
  @Test
  fun aNoticeIsMarkedBeforeItIsShown() {
    val store = NoticeStore(MemoryFiles())
    val due = notice("due", now - minute)
    store.arm(plan(due))
    var seenAtPost = emptySet<String>()

    NoticeFiring.fire(store, now, open = false, canPost = true) { _, _ -> seenAtPost = store.shownKeys() }

    assertTrue(seenAtPost.contains(due.key))
  }

  /** An alarm and the catch-up work at the same moment: one of them shows the notice, not both. */
  @Test
  fun twoFiringsAtOnceShowANoticeOnce() {
    val store = NoticeStore(MemoryFiles())
    store.arm(plan(*(1..5).map { notice("n$it", now - it * minute) }.toTypedArray()))
    val posted = java.util.concurrent.atomic.AtomicInteger()
    val start = java.util.concurrent.CountDownLatch(1)
    val threads = (1..8).map {
      Thread {
        start.await()
        NoticeFiring.fire(store, now, open = false, canPost = true) { _, delivery -> posted.addAndGet(delivery.all.size) }
      }.also { it.start() }
    }
    start.countDown()
    threads.forEach { it.join() }

    assertEquals(5, posted.get())
    assertEquals(5, store.journal().size)
  }

  @Test
  fun aPlanOfAnOlderBuildHasNoHiddenBody() {
    val json = NoticeCodec.planToJson(plan()).replace(""","hiddenBody":"Details after unlocking"""", "")
    assertEquals("", NoticeCodec.planFromJson(json)?.hiddenBody)
  }

  @Test
  fun withoutAPlanAFiringDoesNothing() {
    val fired = NoticeFiring.fire(NoticeStore(MemoryFiles()), now, open = false, canPost = true) { _, _ -> }
    assertTrue(fired.delivery.all.isEmpty())
    assertNull(fired.nextAtMs)
  }

  @Test
  fun afterALongGapOlderNoticesGoToTheSummaryAndAllToTheJournal() {
    val store = NoticeStore(MemoryFiles())
    val notices = (1..8).map { notice("n$it", now - it * minute) }
    store.arm(plan(*notices.toTypedArray()))
    val fired = NoticeFiring.fire(store, now, open = false, canPost = true) { _, _ -> }
    assertEquals(5, fired.delivery.singles.size)
    assertEquals(3, fired.delivery.summarized.size)
    assertEquals(8, store.journal().size)
  }
}
