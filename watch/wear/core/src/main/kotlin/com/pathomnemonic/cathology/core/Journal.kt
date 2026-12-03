package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable
import java.util.UUID

@Serializable data class Intention(val id: String = UUID.randomUUID().toString(), val text: String, var done: Boolean = false, val createdAt: Long, var updatedAt: Long, var deleted: Boolean = false)
@Serializable data class Note(val id: String = UUID.randomUUID().toString(), val text: String, val createdAt: Long, var updatedAt: Long, var deleted: Boolean = false)

/** Short things the person says or types on the watch: intentions to tick off and quick notes. Capped, like the dictation they come from. */
@Serializable
data class Journal(val intentions: MutableList<Intention> = mutableListOf(), val notes: MutableList<Note> = mutableListOf()) {
    val openIntentions get() = intentions.filter { !it.deleted && !it.done }.sortedByDescending { it.createdAt }
    val doneIntentions get() = intentions.filter { !it.deleted && it.done }.sortedByDescending { it.updatedAt }
    val liveNotes get() = notes.filter { !it.deleted }.sortedByDescending { it.createdAt }

    fun addIntention(text: String, now: Long): Intention? {
        val t = clean(text, INTENTION_LIMIT); if (t.isEmpty()) return null
        return Intention(text = t, createdAt = now, updatedAt = now).also { intentions.add(it) }
    }
    fun toggleIntention(id: String, now: Long) { intentions.firstOrNull { it.id == id }?.let { it.done = !it.done; it.updatedAt = now } }
    fun deleteIntention(id: String, now: Long) { intentions.firstOrNull { it.id == id }?.let { it.deleted = true; it.updatedAt = now } }
    fun addNote(text: String, now: Long): Note? {
        val t = clean(text, NOTE_LIMIT); if (t.isEmpty()) return null
        return Note(text = t, createdAt = now, updatedAt = now).also { notes.add(it) }
    }
    fun deleteNote(id: String, now: Long) { notes.firstOrNull { it.id == id }?.let { it.deleted = true; it.updatedAt = now } }

    companion object {
        const val NOTE_LIMIT = 400
        const val INTENTION_LIMIT = 140

        /** Text trimmed, whitespace collapsed, and cut to the limit at a word. */
        fun clean(text: String, limit: Int): String {
            val t = text.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
            if (t.length <= limit) return t
            val cut = t.take(limit)
            val sp = cut.lastIndexOf(' ')
            return if (sp >= 0) cut.substring(0, sp) else cut
        }
    }
}

/** The examination of conscience: which questions are ticked. It lives on the watch only and is never sent anywhere. */
@Serializable
data class ExamState(var ticked: Set<String> = emptySet()) {
    fun toggle(key: String) { ticked = if (key in ticked) ticked - key else ticked + key }
    fun clear() { ticked = emptySet() }
    companion object { fun key(lens: String, section: String, index: Int) = "$lens/$section/$index" }
}
