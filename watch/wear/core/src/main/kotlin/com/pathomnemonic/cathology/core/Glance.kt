package com.pathomnemonic.cathology.core

/** The colour of the day, as the app names it, with the shade it is drawn in on the watch (sRGB, chosen to read on black). */
enum class LitColor(val r: Int, val g: Int, val b: Int) {
    GREEN(72, 160, 96), VIOLET(150, 110, 210), WHITE(240, 232, 214), RED(214, 70, 70), ROSE(232, 140, 170);

    /** 0xAARRGGBB */
    val argb: Long get() = 0xFF000000L or (r.toLong() shl 16) or (g.toLong() shl 8) or b.toLong()

    companion object {
        fun of(name: String): LitColor = entries.firstOrNull { it.name.equals(name, ignoreCase = true) } ?: GREEN
    }
}

data class UpcomingDay(val key: String, val inDays: Int, val day: Day)

object CalendarGlance {
    /** The next `count` days starting at `from`, for the week view. */
    fun week(from: String, data: WatchData, count: Int = 7): List<UpcomingDay> =
        (0 until count).mapNotNull { i ->
            val k = DateKey.adding(i, from) ?: return@mapNotNull null
            data.day(k)?.let { UpcomingDay(k, i, it) }
        }

    fun nextFeast(after: String, data: WatchData, horizon: Int = 370): UpcomingDay? = next(after, data, horizon) { it.isSolemnityOrFeast }
    fun nextFast(after: String, data: WatchData, horizon: Int = 370): UpcomingDay? = next(after, data, horizon) { it.isFastDay }

    private fun next(after: String, data: WatchData, horizon: Int, match: (Day) -> Boolean): UpcomingDay? {
        val start = DateKey.dayNumber(after) ?: return null
        for (i in 1..horizon) {
            val k = DateKey.keyFromDayNumber(start + i)
            val d = data.day(k)
            if (d != null && match(d)) return UpcomingDay(k, i, d)
        }
        return null
    }
}

/** What a complication shows for a moment in time. */
data class ComplicationModel(
    val dayName: String,
    val short: String,
    val color: LitColor,
    val nextFeastName: String?,
    val nextFeastInDays: Int?,
    val saintName: String?,
) {
    companion object {
        fun make(on: String, data: WatchData): ComplicationModel {
            val day = data.day(on)
            val feast = CalendarGlance.nextFeast(on, data)
            return ComplicationModel(
                dayName = day?.name ?: "Cathology",
                short = shortName(day?.name ?: "Cathology"),
                color = day?.liturgicalColor ?: LitColor.GREEN,
                nextFeastName = feast?.day?.name,
                nextFeastInDays = feast?.inDays,
                saintName = day?.saintOfDay?.name,
            )
        }

        /** A name that fits a small slot: "Tuesday of the First week of Advent" becomes "Tue, First week of Advent" where it can, else the first words. */
        fun shortName(name: String): String {
            if (name.length <= 18) return name
            val i = name.indexOf(" of the ")
            if (i >= 0) {
                val abbrev = mapOf("Monday" to "Mon", "Tuesday" to "Tue", "Wednesday" to "Wed", "Thursday" to "Thu", "Friday" to "Fri", "Saturday" to "Sat", "Sunday" to "Sun")
                abbrev[name.substring(0, i)]?.let { return "$it, ${name.substring(i + 8)}" }
            }
            return name.take(18).trim() + "…"
        }
    }
}
