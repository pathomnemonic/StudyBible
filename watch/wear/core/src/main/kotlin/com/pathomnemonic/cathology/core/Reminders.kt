package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.ZoneId

enum class ReminderKind { morning, angelusMorning, angelusNoon, angelusEvening, mercyHour, evening, reading }

@Serializable
data class Reminder(val kind: ReminderKind, val title: String, val hour: Int, val minute: Int, val enabled: Boolean, val updatedAt: Long = 0) {
    val id: String get() = kind.name
    /** An Angelus reminder uses the bell pattern. */
    val bell: Boolean get() = kind == ReminderKind.angelusMorning || kind == ReminderKind.angelusNoon || kind == ReminderKind.angelusEvening
}

object Reminders {
    /** The reminders offered, all off until the person turns them on. */
    fun defaults() = listOf(
        Reminder(ReminderKind.morning, "Morning prayer", 7, 0, false),
        Reminder(ReminderKind.angelusMorning, "Angelus", 6, 0, false),
        Reminder(ReminderKind.angelusNoon, "Angelus", 12, 0, false),
        Reminder(ReminderKind.angelusEvening, "Angelus", 18, 0, false),
        Reminder(ReminderKind.mercyHour, "The Three O'Clock Hour", 15, 0, false),
        Reminder(ReminderKind.evening, "Evening prayer", 21, 0, false),
        Reminder(ReminderKind.reading, "Today's reading", 8, 0, false),
    )

    fun valid(r: Reminder) = r.hour in 0..23 && r.minute in 0..59

    /** The next time this reminder fires after `after`, in epoch millis. */
    fun nextFire(r: Reminder, after: Long, zone: ZoneId = ZoneId.systemDefault()): Long? {
        if (!r.enabled || !valid(r)) return null
        var t = Instant.ofEpochMilli(after).atZone(zone).toLocalDate().atTime(r.hour, r.minute).atZone(zone)
        if (t.toInstant().toEpochMilli() <= after) t = t.plusDays(1)
        return t.toInstant().toEpochMilli()
    }

    /** The soonest of the enabled reminders, for a complication. */
    fun next(rs: List<Reminder>, after: Long, zone: ZoneId = ZoneId.systemDefault()): Pair<Reminder, Long>? =
        rs.mapNotNull { r -> nextFire(r, after, zone)?.let { r to it } }.minByOrNull { it.second }

    fun merge(a: List<Reminder>, b: List<Reminder>): List<Reminder> {
        val out = HashMap<ReminderKind, Reminder>()
        for (r in a + b) { val old = out[r.kind]; if (old != null && old.updatedAt >= r.updatedAt) continue; out[r.kind] = r }
        return ReminderKind.entries.mapNotNull { out[it] }
    }
}
