package com.pathomnemonic.cathology.wear

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import androidx.wear.compose.material.*
import com.pathomnemonic.cathology.core.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

// ---- time with God ----

@Composable
fun TimeScreen(m: AppModel, c: NavController) {
    ListScreen("Time with God", m.accent()) {
        PrayerTimer.presets.forEachIndexed { i, t -> nav("${t.title}, ${t.minutes} min", "timer/$i", c, if (t.chimeEveryMinutes != null) "a chime every ${t.chimeEveryMinutes} min" else null) }
        nav("Lectio", "lectio", c, "the verse, silence, the question")
    }
}

/** Keeps the screen on while a prayer timer or a lectio runs. */
@Composable
private fun KeepAwake() {
    val view = LocalView.current
    DisposableEffect(Unit) { view.keepScreenOn = true; onDispose { view.keepScreenOn = false } }
}

@Composable
private fun Countdown(m: AppModel, t: PrayerTimer, onDone: () -> Unit) {
    KeepAwake()
    var elapsed by remember { mutableIntStateOf(0) }
    var finished by remember { mutableStateOf(false) }
    LaunchedEffect(t) {
        Haptics.click()
        while (elapsed < t.totalSeconds) {
            delay(1000); elapsed++
            if (elapsed in t.chimeMoments) Haptics.bell()
        }
        Haptics.heavy(); finished = true; onDone()
    }
    val a = m.accent()
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(progress = elapsed.toFloat() / t.totalSeconds, modifier = Modifier.fillMaxSize().padding(2.dp), indicatorColor = a)
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(t.title, color = a, fontSize = 13.sp)
            Text(if (finished) "Done" else PrayerTimer.clock(t.remaining(elapsed)), fontSize = 28.sp)
        }
    }
}

@Composable
fun TimerScreen(m: AppModel, id: Int) {
    val t = PrayerTimer.presets.getOrNull(id) ?: return
    Countdown(m, t) {}
}

@Composable
fun LectioScreen(m: AppModel) {
    val day = m.today(); val a = m.accent(day)
    var stage by remember { mutableStateOf(LectioStage.VERSE) }
    when (stage) {
        LectioStage.VERSE -> ListScreen("Lectio", a) {
            day?.verse?.let { eyebrow(it.label, a); pages(it.pages) } ?: body("There is no verse for today.")
            item { Row1("Rest in silence") { stage = LectioStage.SILENCE } }
        }
        LectioStage.SILENCE -> Countdown(m, PrayerTimer("Silence", 5)) { stage = LectioStage.QUESTION }
        LectioStage.QUESTION -> ListScreen("Lectio", a) {
            body(day?.question ?: "What is God asking of you today?")
        }
    }
}

// ---- learn ----

@Composable
fun LearnScreen(m: AppModel, c: NavController) {
    m.observe()
    val due = m.deck.due(m.now()).size
    ListScreen("Learn", m.accent()) {
        nav("Verse review", "review", c, if (due > 0) "$due due" else "none due")
        nav("Daily trivia", "quiz/trivia", c, "3 questions")
        nav("Who said it?", "quiz/said", c)
        nav("Which book?", "quiz/book", c)
        nav("Catechism by number", "catechism", c)
    }
}

@Composable
fun ReviewScreen(m: AppModel) {
    m.observe()
    val a = m.accent()
    // verses join the deck the first time the person opens the review
    LaunchedEffect(Unit) { if (m.deck.cards.isEmpty()) { m.data.memorize.take(5).forEach { m.deck.add(it.id, m.now()) }; m.commit() } }
    val due = m.deck.due(m.now(), 1).firstOrNull()
    val verse = due?.let { d -> m.data.memorize.firstOrNull { it.id == d.id } }
    var shown by remember(due?.id) { mutableStateOf(false) }
    ListScreen("Verse review", a) {
        if (due == null || verse == null) {
            body("Nothing due. Come back later.")
            item { Row1("Add five more verses") {
                val have = m.deck.cards.keys
                m.data.memorize.filter { it.id !in have }.take(5).forEach { m.deck.add(it.id, m.now()) }; m.commit()
            } }
        } else {
            eyebrow(verse.label, a)
            if (!shown) item { Row1("Show the verse") { shown = true } }
            else {
                pages(verse.pages)
                item { Pair2("Again", { m.deck.grade(due.id, ReviewGrade.AGAIN, m.now()); Haptics.tick(); m.commit() }, "Good", { m.deck.grade(due.id, ReviewGrade.GOOD, m.now()); Haptics.click(); m.commit() }) }
            }
        }
    }
}

@Composable
fun QuizScreen(m: AppModel, kind: String) {
    val key = m.todayKey()
    val run = remember(kind) {
        QuizRun(when (kind) {
            "said" -> Quiz.whoSaid(key + m.now() / 60000, m.data)
            "book" -> Quiz.whichBook(key + m.now() / 60000, m.data)
            else -> Quiz.dailyTrivia(key, m.data)
        })
    }
    var tick by remember { mutableIntStateOf(0) }
    var last by remember { mutableStateOf<Pair<Boolean, QuizQuestion>?>(null) }
    val a = m.accent()
    tick.let {}
    ListScreen(when (kind) { "said" -> "Who said it?"; "book" -> "Which book?"; else -> "Daily trivia" }, a) {
        val q = run.current
        val l = last
        if (l != null) {
            body(if (l.first) "Right" else "Not quite", a)
            body("Answer: ${l.second.options[l.second.answerIndex]}", size = 12)
            if (l.second.why?.isNotBlank() == true && kind == "trivia") body(l.second.why!!, size = 11)
            item { Row1(if (run.isOver) "See score" else "Next") { last = null; tick++ } }
        } else if (q != null) {
            eyebrow("Question ${run.index + 1} of ${run.questions.size}", a)
            body(q.prompt, size = 13)
            q.options.forEachIndexed { i, o -> item { Row1(o) { val right = run.answer(i); if (right) Haptics.click() else Haptics.tick(); last = right to q; tick++ } } }
        } else {
            body("${run.correct} of ${run.questions.size}", a, 22)
        }
    }
}

@Composable
fun CatechismScreen(m: AppModel) {
    var n by remember { mutableIntStateOf(1) }
    var text by remember { mutableStateOf<String?>(null) }
    var state by remember { mutableStateOf("") }
    LaunchedEffect(n) {
        state = "Loading…"; text = null
        delay(350)   // wait for the person to stop changing the number
        val p = withContext(Dispatchers.IO) { m.catechism(n) }
        if (p == null) state = "Needs a connection the first time." else { text = Catechism.opening(p.t).first; state = "" }
    }
    val a = m.accent()
    ListScreen("Catechism", a) {
        eyebrow("Paragraph $n", a)
        item { Pair2("−", { n = Catechism.clamp(n - 1) }, "+", { n = Catechism.clamp(n + 1) }) }
        item { Pair2("−10", { n = Catechism.clamp(n - 10) }, "+10", { n = Catechism.clamp(n + 10) }) }
        item { Pair2("−100", { n = Catechism.clamp(n - 100) }, "+100", { n = Catechism.clamp(n + 100) }) }
        text?.let { body(it, size = 12); body("The rest is in the app on your phone.", size = 10) } ?: body(state, size = 12)
    }
}

// ---- plans and calendar ----

@Composable
fun PlansScreen(m: AppModel, c: NavController) {
    ListScreen("Plans and calendar", m.accent()) {
        nav("Bible in a Year", "biay", c)
        nav("Advent walk", "advent", c)
        nav("The week ahead", "week", c)
    }
}

@Composable
fun BiayScreen(m: AppModel) {
    m.observe()
    val key = m.todayKey(); val a = m.accent()
    ListScreen("Bible in a Year", a) {
        val day = m.plan.nextBiayDay(key)
        if (day == null) {
            body("Start today as day 1. Your place is counted in calendar days.", size = 12)
            item { Row1("Start today") { m.plan.startBiay(key, m.now()); m.commit() } }
        } else {
            val p = m.data.plans.biay.firstOrNull { it.day == day }
            eyebrow("Day $day", a)
            p?.let { body(it.title); it.passages.forEach { x -> body(x, size = 12) } }
            val done = day in m.plan.biayDone
            item { ToggleChip(checked = done, onCheckedChange = { m.plan.toggleBiay(day, m.now()); m.commit() }, label = { Text("Done") }, toggleControl = { Icon(ToggleChipDefaults.checkboxIcon(done), contentDescription = null) }) }
            body("${m.plan.biayDone.size} days done", size = 11)
            item { Row1("Start again") { m.plan.startBiay(key, m.now()); m.commit() } }
        }
    }
}

@Composable
fun AdventScreen(m: AppModel) {
    val a = m.accent(); val plan = m.data.plans.advent
    ListScreen("Advent", a) {
        val start = m.adventStart()
        val day = start?.let { PlanProgress.adventDay(m.todayKey(), it, plan.days.size) }
        if (day == null) body("The Advent walk runs from the First Sunday of Advent to December 22.", size = 12)
        else { eyebrow("Day $day of ${plan.days.size}", a); plan.days[day - 1].passages.forEach { body(it) } }
    }
}

// ---- intentions and notes ----

@Composable
fun JournalScreen(m: AppModel, c: NavController) {
    m.observe()
    ListScreen("Intentions and notes", m.accent()) {
        nav("Intentions", "intentions", c, "${m.journal.openIntentions.size} open")
        nav("Notes", "notes", c, "${m.journal.liveNotes.size}")
        body("Kept on this watch.", size = 10)
    }
}

/** Speech to text through the system recogniser. The result comes back as a string; typing is never needed. */
@Composable
private fun rememberDictation(onText: (String) -> Unit): () -> Unit {
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let(onText)
    }
    return {
        try { launcher.launch(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)) }
        catch (_: ActivityNotFoundException) { }
    }
}

@Composable
fun IntentionsScreen(m: AppModel) {
    m.observe()
    val speak = rememberDictation { m.journal.addIntention(it, m.now()); m.commit() }
    ListScreen("Intentions", m.accent()) {
        item { Row1("Add by voice") { speak() } }
        (m.journal.openIntentions + m.journal.doneIntentions).forEach { i ->
            item {
                ToggleChip(checked = i.done, onCheckedChange = { m.journal.toggleIntention(i.id, m.now()); m.commit() }, label = { Text(i.text, maxLines = 4, fontSize = 12.sp) },
                    toggleControl = { Icon(ToggleChipDefaults.checkboxIcon(i.done), contentDescription = null) })
            }
        }
        if (m.journal.doneIntentions.isNotEmpty()) item { Row1("Remove the answered ones") { m.journal.doneIntentions.forEach { m.journal.deleteIntention(it.id, m.now()) }; m.commit() } }
    }
}

@Composable
fun NotesScreen(m: AppModel) {
    m.observe()
    val speak = rememberDictation { m.journal.addNote(it, m.now()); m.commit() }
    ListScreen("Notes", m.accent()) {
        item { Row1("Add by voice") { speak() } }
        m.journal.liveNotes.forEach { n -> item { Chip(onClick = { m.journal.deleteNote(n.id, m.now()); m.commit() }, label = { Text(n.text, maxLines = 6, fontSize = 12.sp) }, secondaryLabel = { Text("Tap to delete", fontSize = 9.sp) }, colors = ChipDefaults.secondaryChipColors(), modifier = Modifier.fillMaxWidth()) } }
    }
}

// ---- settings ----

@Composable
fun SettingsScreen(m: AppModel, c: NavController) {
    m.observe()
    val perm = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    ListScreen("Settings", m.accent()) {
        eyebrow("Reminders", m.accent())
        m.reminders.forEach { r ->
            val label = when (r.kind) { ReminderKind.angelusMorning -> "Angelus (morning)"; ReminderKind.angelusNoon -> "Angelus (noon)"; ReminderKind.angelusEvening -> "Angelus (evening)"; else -> r.title }
            item { Row1(label, if (r.enabled) "%d:%02d".format(r.hour, r.minute) else "Off") { c.navigate("reminder/${r.kind.name}") } }
        }
        item { Row1("Allow notifications") { perm.launch(android.Manifest.permission.POST_NOTIFICATIONS) } }
        eyebrow("Feel and look", m.accent())
        item { SwitchRow("Haptics", m.haptics) { m.updateHaptics(it) } }
        item { SwitchRow("Season colour", m.seasonColor) { m.updateSeasonColor(it) } }
        item { SwitchRow("Rosary prayer text", m.rosaryText) { m.updateRosaryText(it) } }
        body("Cathology is free and not for profit. Nothing here leaves your watch, except the Catechism paragraphs fetched from the app's site and any Rosary recording you choose to download, which this watch fetches from the show's own feed as a podcast app does and keeps on the watch. Scripture is the Douay-Rheims; Mass readings are citations only.", size = 10)
    }
}

@Composable
private fun SwitchRow(label: String, on: Boolean, set: (Boolean) -> Unit) {
    ToggleChip(checked = on, onCheckedChange = set, label = { Text(label) }, toggleControl = { Switch(checked = on) }, modifier = Modifier.fillMaxWidth())
}

@Composable
fun ReminderScreen(m: AppModel, id: String, c: NavController) {
    m.observe()
    val r = m.reminders.firstOrNull { it.kind.name == id } ?: return
    ListScreen(r.title, m.accent()) {
        item { SwitchRow("On", r.enabled) { m.setReminder(r.copy(enabled = it)) } }
        eyebrow("Time", m.accent())
        body("%d:%02d".format(r.hour, r.minute), size = 22)
        item { Pair2("− hour", { m.setReminder(r.copy(hour = (r.hour + 23) % 24)) }, "+ hour", { m.setReminder(r.copy(hour = (r.hour + 1) % 24)) }) }
        item { Pair2("− 5 min", { m.setReminder(r.copy(minute = (r.minute + 55) % 60)) }, "+ 5 min", { m.setReminder(r.copy(minute = (r.minute + 5) % 60)) }) }
    }
}
