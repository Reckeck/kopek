package io.kopek.notify

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * A notice has one notification id on both sides: Kotlin's `key.hashCode()`
 * here and `java_hash` in the app (`crates/app/src/notify_plan.rs`), whose
 * test pins the same values. A change here is a change there.
 */
class NoticeIdTest {
  @Test
  fun theIdIsTheKeysStringHash() {
    assertEquals(0, "".hashCode())
    assertEquals(96_354, "abc".hashCode())
    assertEquals(-45_715_385, "reminder:one:2026-12-25T10:00:00Z".hashCode())
    assertEquals(1_177_014_952, "Привет".hashCode())
  }
}
