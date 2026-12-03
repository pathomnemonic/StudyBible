package com.pathomnemonic.cathology.core

import java.time.Instant
import java.time.ZoneId

/** Dates as the app keeps them: "YYYY-MM-DD" in the reader's own calendar, and a day number that is immune to daylight saving. */
object DateKey {
    /** The reader's calendar day for an instant, as "YYYY-MM-DD". */
    fun of(epochMillis: Long, zone: ZoneId = ZoneId.systemDefault()): String {
        val d = Instant.ofEpochMilli(epochMillis).atZone(zone).toLocalDate()
        return "%04d-%02d-%02d".format(d.year, d.monthValue, d.dayOfMonth)
    }

    /** Days since 1970-01-01 for a key (calendar arithmetic, so two keys always differ by whole days). */
    fun dayNumber(key: String): Int? {
        val p = key.split("-").mapNotNull { it.toIntOrNull() }
        if (p.size != 3 || p[1] !in 1..12 || p[2] !in 1..31) return null
        val y = if (p[1] <= 2) p[0] - 1 else p[0]
        val era = (if (y >= 0) y else y - 399) / 400
        val yoe = y - era * 400
        val mp = (p[1] + 9) % 12
        val doy = (153 * mp + 2) / 5 + p[2] - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    fun keyFromDayNumber(n: Int): String {
        val z = n + 719468
        val era = (if (z >= 0) z else z - 146096) / 146097
        val doe = z - era * 146097
        val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        val y = yoe + era * 400
        val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        val mp = (5 * doy + 2) / 153
        val d = doy - (153 * mp + 2) / 5 + 1
        val m = if (mp < 10) mp + 3 else mp - 9
        return "%04d-%02d-%02d".format(if (m <= 2) y + 1 else y, m, d)
    }

    fun adding(days: Int, key: String): String? = dayNumber(key)?.let { keyFromDayNumber(it + days) }

    /** 0 = Sunday ... 6 = Saturday. */
    fun weekday(key: String): Int? = dayNumber(key)?.let { ((it % 7) + 7 + 4) % 7 }

    /** Whole days from `from` to `to` (negative if `to` is earlier). */
    fun daysBetween(from: String, to: String): Int? {
        val a = dayNumber(from) ?: return null
        val b = dayNumber(to) ?: return null
        return b - a
    }
}
