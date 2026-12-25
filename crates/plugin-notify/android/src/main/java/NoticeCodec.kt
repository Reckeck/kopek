package io.kopek.notify

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

/** A notice Android showed, waiting for the app to take it into the vault's log. */
data class Shown(
  val key: String,
  val category: String,
  val title: String,
  val body: String,
  val link: String?,
  val at: String,
  /** RFC3339, when it was shown. */
  val deliveredAt: String,
)

/** The keys fired for the plan of `vaultId`. */
data class FiredState(val vaultId: String, val shownKeys: Set<String>)

/**
 * JSON of the three kept files and of what crosses to Rust. Field names are
 * the plugin's wire names (camelCase, `crates/plugin-notify/src/lib.rs`).
 * Anything unreadable or of another version reads as `null` / empty: the
 * next plan from the app replaces it.
 */
object NoticeCodec {
  fun planFromJson(json: String): Plan? =
    try {
      val root = JSONObject(json)
      val channel = root.getJSONObject("channel")
      val notices = root.getJSONArray("notices")
      Plan(
        version = root.getInt("version"),
        vaultId = root.getString("vaultId"),
        writtenAtMs = root.getLong("writtenAtMs"),
        channelId = channel.getString("id"),
        channelName = channel.getString("name"),
        channelDescription = channel.optString("description", ""),
        summaryTitle = root.getString("summaryTitle"),
        summaryBody = root.getString("summaryBody"),
        hiddenBody = root.optString("hiddenBody", ""),
        notices = (0 until notices.length()).map { index ->
          val notice = notices.getJSONObject(index)
          Notice(
            key = notice.getString("key"),
            category = notice.getString("category"),
            title = notice.getString("title"),
            body = notice.getString("body"),
            link = text(notice, "link"),
            at = notice.getString("at"),
            atMs = notice.getLong("atMs"),
          )
        },
      ).takeIf { NoticePlan.usable(it) }
    } catch (ex: Exception) {
      null
    }

  fun planToJson(plan: Plan): String =
    JSONObject()
      .put("version", plan.version)
      .put("vaultId", plan.vaultId)
      .put("writtenAtMs", plan.writtenAtMs)
      .put(
        "channel",
        JSONObject()
          .put("id", plan.channelId)
          .put("name", plan.channelName)
          .put("description", plan.channelDescription),
      )
      .put("summaryTitle", plan.summaryTitle)
      .put("summaryBody", plan.summaryBody)
      .put("hiddenBody", plan.hiddenBody)
      .put(
        "notices",
        JSONArray(
          plan.notices.map { notice ->
            JSONObject()
              .put("key", notice.key)
              .put("category", notice.category)
              .put("title", notice.title)
              .put("body", notice.body)
              .put("link", notice.link ?: JSONObject.NULL)
              .put("at", notice.at)
              .put("atMs", notice.atMs)
          },
        ),
      )
      .toString()

  fun stateFromJson(json: String): FiredState? =
    try {
      val root = JSONObject(json)
      if (root.getInt("version") != NoticePlan.VERSION) {
        null
      } else {
        val keys = root.getJSONArray("shownKeys")
        FiredState(root.getString("vaultId"), (0 until keys.length()).mapTo(HashSet()) { keys.getString(it) })
      }
    } catch (ex: Exception) {
      null
    }

  fun stateToJson(state: FiredState): String =
    JSONObject()
      .put("version", NoticePlan.VERSION)
      .put("vaultId", state.vaultId)
      .put("shownKeys", JSONArray(state.shownKeys.sorted()))
      .toString()

  /** The journal, oldest first; empty when unreadable. */
  fun journalFromJson(json: String): List<Shown> =
    try {
      val root = JSONObject(json)
      if (root.getInt("version") != NoticePlan.VERSION) {
        emptyList()
      } else {
        val shown = root.getJSONArray("shown")
        (0 until shown.length()).map { index ->
          val entry = shown.getJSONObject(index)
          Shown(
            key = entry.getString("key"),
            category = entry.getString("category"),
            title = entry.getString("title"),
            body = entry.getString("body"),
            link = text(entry, "link"),
            at = entry.getString("at"),
            deliveredAt = entry.getString("deliveredAt"),
          )
        }
      }
    } catch (ex: Exception) {
      emptyList()
    }

  /** Also the answer of `takeShown`: `{ "version", "shown": [...] }`. */
  fun journalToJson(journal: List<Shown>): String =
    JSONObject()
      .put("version", NoticePlan.VERSION)
      .put(
        "shown",
        JSONArray(
          journal.map { entry ->
            JSONObject()
              .put("key", entry.key)
              .put("category", entry.category)
              .put("title", entry.title)
              .put("body", entry.body)
              .put("link", entry.link ?: JSONObject.NULL)
              .put("at", entry.at)
              .put("deliveredAt", entry.deliveredAt)
          },
        ),
      )
      .toString()

  /** RFC3339 in UTC to the second, as the app writes its moments. */
  fun isoUtc(epochMs: Long): String =
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
      .apply { timeZone = TimeZone.getTimeZone("UTC") }
      .format(Date(epochMs))

  private fun text(json: JSONObject, name: String): String? = if (json.isNull(name)) null else json.getString(name)
}
