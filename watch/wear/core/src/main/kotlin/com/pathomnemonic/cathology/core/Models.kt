package com.pathomnemonic.cathology.core

import kotlinx.serialization.Serializable

// The data packs written by scripts/watch/build.ts. Field names match the JSON exactly.

@Serializable data class Verse(val label: String, val pages: List<String>)
@Serializable data class Saint(val who: String, val pages: List<String>)
@Serializable data class Readings(val first: String? = null, val psalm: String? = null, val second: String? = null, val gospel: String? = null)
@Serializable data class Duty(val kind: String, val title: String)
@Serializable data class SaintOfDay(val name: String, val blurb: String)

/** One liturgical day, as the Today screen carries it. */
@Serializable data class Day(
    val name: String,
    val season: String,
    val color: String,
    val rank: String,
    val verse: Verse? = null,
    val saint: Saint? = null,
    val question: String? = null,
    val readings: Readings? = null,
    val duties: List<Duty> = emptyList(),
    val saintOfDay: SaintOfDay? = null,
) {
    val liturgicalColor: LitColor get() = LitColor.of(color)
    val isSolemnityOrFeast: Boolean get() = rank in setOf("solemnity", "feast", "triduum")
    val isFastDay: Boolean get() = duties.any { it.kind == "fast" || it.kind == "abstain" }
    val hasObligationMass: Boolean get() = duties.any { it.kind == "mass" }
}

@Serializable data class Prayer(val id: String, val title: String, val tags: List<String> = emptyList(), val pages: List<String>)

@Serializable data class Mystery(val title: String, val refs: String = "", val fruit: String = "")
@Serializable data class MysterySet(val id: String, val name: String, val days: List<Int>, val mysteries: List<Mystery>)

@Serializable data class DevotionStep(
    val title: String,
    val pages: List<String> = emptyList(),
    val refs: String? = null,
    val count: Int? = null,
    val seconds: Int? = null,
    val note: String? = null,
)
@Serializable data class Devotion(val id: String, val name: String, val blurb: String = "", val steps: List<DevotionStep>)
@Serializable data class DevotionsPack(val mysteries: List<MysterySet> = emptyList(), val devotions: List<Devotion> = emptyList())

@Serializable data class NovenaDay(val title: String, val refs: String? = null, val prayer: List<String> = emptyList())
@Serializable data class Novena(val id: String, val name: String, val blurb: String = "", val opening: List<String> = emptyList(), val days: List<NovenaDay>)

@Serializable data class ExamSection(val id: String, val title: String, val qs: List<String>)
@Serializable data class ExamLens(val id: String, val title: String, val blurb: String = "", val sections: List<ExamSection>)

@Serializable data class TriviaQ(val id: String, val d: Int, val q: String, val o: List<String>, val a: Int, val why: String = "")
@Serializable data class SaidLine(val id: String, val text: String, val who: String)
@Serializable data class MemVerse(val id: String, val book: String, val label: String, val pages: List<String>)

@Serializable data class BiayDay(val day: Int, val title: String, val passages: List<String> = emptyList())
@Serializable data class AdventDay(val passages: List<String> = emptyList())
@Serializable data class AdventPlan(val name: String = "", val days: List<AdventDay> = emptyList())
@Serializable data class PlansPack(val biay: List<BiayDay> = emptyList(), val advent: AdventPlan = AdventPlan())

@Serializable data class Manifest(val version: Int, val from: String, val to: String, val days: Int)

/** Which podcast episode goes with which devotion. `feed` is the show's public RSS address; `match` is the episode title to look for in it (a lookup key, never shown). The pack holds no audio, no file address and no title. */
@Serializable data class AudioMatch(val devotion: String, val match: String)
@Serializable data class AudioPack(val feed: String = "", val episodes: List<AudioMatch> = emptyList())
