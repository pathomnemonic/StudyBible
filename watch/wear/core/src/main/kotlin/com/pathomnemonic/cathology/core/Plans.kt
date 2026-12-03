package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable

/** Where the person is in a reading plan, kept as a start date and the days ticked off. */
@Serializable
data class PlanProgress(var biayStart: String? = null, var biayDone: Set<Int> = emptySet(), var adventDone: Set<Int> = emptySet(), var updatedAt: Long = 0) {
    /** Today's day in Bible in a Year, 1 to 365, counted in calendar days from the start. */
    fun biayDay(on: String): Int? {
        val s = biayStart ?: return null
        val n = DateKey.daysBetween(s, on) ?: return null
        return if (n >= 0) minOf(365, n + 1) else null
    }

    /** The first day not yet ticked off, up to today (the one to catch up on), else today. */
    fun nextBiayDay(on: String): Int? {
        val today = biayDay(on) ?: return null
        return (1..today).firstOrNull { it !in biayDone } ?: today
    }

    fun startBiay(on: String, now: Long) { biayStart = on; biayDone = emptySet(); updatedAt = now }
    fun toggleBiay(day: Int, now: Long) { biayDone = if (day in biayDone) biayDone - day else biayDone + day; updatedAt = now }

    companion object {
        /** Advent plan day for a date, 1 to the plan length, from the first Sunday of Advent. */
        fun adventDay(on: String, adventStart: String, length: Int): Int? {
            val n = DateKey.daysBetween(adventStart, on) ?: return null
            return if (n in 0 until length) n + 1 else null
        }
    }
}

/** The day of a novena the person is on, from the date it was begun. */
@Serializable
data class NovenaProgress(val started: MutableMap<String, String> = mutableMapOf(), val done: MutableMap<String, Set<Int>> = mutableMapOf()) {
    fun day(id: String, on: String, length: Int): Int? {
        val s = started[id] ?: return null
        val n = DateKey.daysBetween(s, on) ?: return null
        return if (n in 0 until length) n + 1 else null
    }
    fun start(id: String, on: String) { started[id] = on; done[id] = emptySet() }
    fun tick(id: String, day: Int) { done[id] = (done[id] ?: emptySet()) + day }
    fun stop(id: String) { started.remove(id); done.remove(id) }
}
