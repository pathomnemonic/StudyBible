package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable

/** What a tap did, so the app can choose a haptic: a small click per bead, a firmer one at the end of a decade, a success at the very end. */
enum class BeadEvent { BEAD, STEP_DONE, DECADE_DONE, FINISHED }

/** Walks a devotion (the rosary, a chaplet, the Stations, ...) one tap at a time. A step with a count asks for that many taps; any other step is one tap. */
@Serializable
data class BeadSession(val devotionId: String, var stepIndex: Int = 0, var tapsInStep: Int = 0, var updatedAt: Long = 0) {
    fun isFinished(d: Devotion) = stepIndex >= d.steps.size
    fun step(d: Devotion): DevotionStep? = d.steps.getOrNull(stepIndex)
    fun needed(d: Devotion) = maxOf(1, step(d)?.count ?: 1)

    /** Beads said so far across the whole devotion, and the total, for a progress ring. */
    fun progress(d: Devotion): Pair<Int, Int> {
        var done = 0; var total = 0
        d.steps.forEachIndexed { i, s ->
            val n = maxOf(1, s.count ?: 1)
            total += n
            if (i < stepIndex) done += n else if (i == stepIndex) done += minOf(tapsInStep, n)
        }
        return done to total
    }

    /** One tap forward. */
    fun tap(d: Devotion, now: Long): BeadEvent {
        val s = step(d) ?: return BeadEvent.FINISHED
        updatedAt = now
        tapsInStep += 1
        if (tapsInStep < maxOf(1, s.count ?: 1)) return BeadEvent.BEAD
        val wasDecade = (s.count ?: 0) >= 10
        stepIndex += 1
        tapsInStep = 0
        if (isFinished(d)) return BeadEvent.FINISHED
        return if (wasDecade) BeadEvent.DECADE_DONE else BeadEvent.STEP_DONE
    }

    /** One tap back (a mis-tap). Goes to the previous bead, or the end of the previous step. */
    fun back(d: Devotion, now: Long) {
        updatedAt = now
        if (tapsInStep > 0) { tapsInStep -= 1; return }
        if (stepIndex == 0) return
        stepIndex -= 1
        tapsInStep = maxOf(1, d.steps[stepIndex].count ?: 1) - 1
    }

    /** A session left untouched for this long starts afresh instead of offering to resume. */
    fun isStale(now: Long, hours: Double = 6.0) = (now - updatedAt) > hours * 3_600_000
}

/** The saved place in each devotion, so a dropped wrist or a closed app resumes where it left off. */
@Serializable
data class BeadMemory(val sessions: MutableMap<String, BeadSession> = mutableMapOf()) {
    fun save(s: BeadSession) { sessions[s.devotionId] = s }
    fun clear(id: String) { sessions.remove(id) }
    fun resumable(id: String, now: Long): BeadSession? =
        sessions[id]?.takeIf { !it.isStale(now) && (it.stepIndex > 0 || it.tapsInStep > 0) }
}

/** A timed time with God. Silence and Holy Hour timers run for a set length, with an optional chime at intervals. */
data class PrayerTimer(val title: String, val minutes: Int, val chimeEveryMinutes: Int? = null) {
    val totalSeconds get() = minutes * 60
    fun remaining(elapsed: Int) = maxOf(0, totalSeconds - maxOf(0, elapsed))

    /** Elapsed seconds at which a chime sounds, not counting the end. */
    val chimeMoments: List<Int>
        get() { val c = chimeEveryMinutes ?: return emptyList(); if (c <= 0) return emptyList(); return (c * 60 until totalSeconds step c * 60).toList() }

    companion object {
        val presets = listOf(PrayerTimer("Silence", 5), PrayerTimer("Silence", 10), PrayerTimer("Silence", 20), PrayerTimer("Holy Hour", 60, 15))
        fun clock(seconds: Int): String { val s = maxOf(0, seconds); return "%d:%02d".format(s / 60, s % 60) }
    }
}

enum class LectioStage { VERSE, SILENCE, QUESTION }
