package com.pathomnemonic.cathology.wear

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.remember
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import androidx.wear.compose.material.CircularProgressIndicator
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.ToggleChip
import androidx.wear.compose.material.ToggleChipDefaults
import com.pathomnemonic.cathology.core.*

@Composable
fun HomeScreen(m: AppModel, c: NavController) {
    m.observe()
    val day = m.today(); val a = m.accent(day)
    ListScreen(day?.name ?: "Cathology", a) {
        nav("Today", "today", c)
        nav("Pray", "pray", c)
        nav("Time with God", "time", c)
        nav("Learn", "learn", c)
        nav("Plans and calendar", "plans", c)
        nav("Intentions and notes", "journal", c)
        nav("Settings", "settings", c)
    }
}

@Composable
fun TodayScreen(m: AppModel, c: NavController) {
    m.observe()
    val key = m.todayKey(); val day = m.data.day(key); val a = m.accent(day)
    ListScreen(day?.name ?: "Today", a) {
        if (day == null) { body("The calendar on this watch does not reach today. Update the app."); return@ListScreen }
        if (day.isFastDay) body(day.duties.filter { it.kind == "fast" || it.kind == "abstain" }.joinToString(" · ") { it.title }, a, 12)
        if (day.hasObligationMass) body("Holy day of obligation", a, 12)
        day.verse?.let { eyebrow(it.label, a); pages(it.pages) }
        day.saint?.let { eyebrow(it.who, a); pages(it.pages) }   // present only when the line is verified
        day.question?.let { eyebrow("To ponder", a); body(it) }
        day.readings?.let { r ->
            eyebrow("Mass readings", a)
            listOfNotNull(r.first?.let { "First: $it" }, r.psalm?.let { "Psalm: $it" }, r.second?.let { "Second: $it" }, r.gospel?.let { "Gospel: $it" }).forEach { body(it, size = 12) }
            body("Open the text in the app on your phone.", size = 10)
        }
        day.saintOfDay?.let { eyebrow("Saint of the day", a); body(it.name); body(it.blurb, size = 12) }
        nav("The week ahead", "week", c)
    }
}

@Composable
fun WeekScreen(m: AppModel) {
    val key = m.todayKey(); val a = m.accent()
    ListScreen("The week ahead", a) {
        CalendarGlance.week(key, m.data).forEach { u ->
            item {
                androidx.wear.compose.material.Chip(
                    onClick = {}, enabled = true,
                    label = { Text(u.day.name, maxLines = 2, fontSize = 12.sp) },
                    secondaryLabel = { Text(if (u.inDays == 0) "Today" else if (u.inDays == 1) "Tomorrow" else "In ${u.inDays} days" + if (u.day.isFastDay) " · fast" else "", fontSize = 10.sp) },
                    colors = androidx.wear.compose.material.ChipDefaults.chipColors(secondaryContentColor = androidx.compose.ui.graphics.Color(u.day.liturgicalColor.argb)),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        }
        CalendarGlance.nextFast(key, m.data)?.let { f -> body("Next fast: ${f.day.name} in ${f.inDays} days", size = 11) }
    }
}

@Composable
fun PrayScreen(m: AppModel, c: NavController) {
    m.observe()
    val wd = DateKey.weekday(m.todayKey()) ?: 0
    val rid = m.data.rosaryId(wd)
    val rosary = rid?.let { m.data.devotion(it) }
    ListScreen("Pray", m.accent()) {
        if (rosary != null) nav("Rosary", "bead/${rosary.id}", c, m.data.mysteries(wd)?.name + if (m.beads.resumable(rosary.id, m.now()) != null) " · resume" else "")
        // the show's recordings: only the Rosary sets and the Divine Mercy Chaplet, read from its public feed and downloaded on demand
        rid?.let { id -> if (m.data.audioMatch(id) != null) nav("Listen to the Rosary", "audio/$id", c, "download once") }
        if (m.data.audioMatch("divine-mercy") != null) nav("Listen to the Chaplet", "audio/divine-mercy", c, "download once")
        m.data.devotions.filter { !it.id.startsWith("rosary-") }.forEach { d ->
            nav(d.name, "bead/${d.id}", c, if (m.beads.resumable(d.id, m.now()) != null) "resume" else null)
        }
        nav("Prayers", "prayers", c)
        nav("Novenas", "novenas", c)
        nav("Examination of conscience", "exam", c)
    }
}

/** The bead counter: one tap a bead, a click each, a firmer one at the end of a decade, and the place is kept. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun BeadScreen(m: AppModel, id: String) {
    m.observe()
    val d = m.data.devotion(id)
    if (d == null) { ListScreen("Not found") { body("This devotion is not in the data on this watch.") }; return }
    val session = remember(id) { m.beads.resumable(id, m.now()) ?: BeadSession(id).also { m.beads.save(it) } }
    val step = session.step(d)
    val a = m.accent()
    val (done, total) = session.progress(d)
    Box(
        Modifier.fillMaxSize().combinedClickable(
            interactionSource = remember { MutableInteractionSource() }, indication = null,
            onLongClick = { session.back(d, m.now()); Haptics.tick(); m.beads.save(session); m.commit() },
            onClick = {
                if (session.isFinished(d)) { m.beads.clear(id); session.stepIndex = 0; session.tapsInStep = 0; Haptics.click(); m.commit() }
                else { Haptics.bead(session.tap(d, m.now())); m.beads.save(session); m.commit() }
            },
        ),
        contentAlignment = Alignment.Center,
    ) {
        CircularProgressIndicator(progress = if (total == 0) 0f else done.toFloat() / total, modifier = Modifier.fillMaxSize().padding(2.dp), indicatorColor = a)
        Column(Modifier.padding(horizontal = 26.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            if (step == null) {
                Text("Amen", color = a, fontSize = 20.sp); Text("Tap to begin again", fontSize = 11.sp, textAlign = TextAlign.Center)
            } else {
                Text(step.title, color = a, fontSize = 13.sp, textAlign = TextAlign.Center, maxLines = 3)
                step.refs?.let { Text(it, fontSize = 10.sp, textAlign = TextAlign.Center, maxLines = 1) }
                if ((step.count ?: 0) > 0) Text("${session.tapsInStep} / ${step.count}", fontSize = 22.sp)
                if (m.rosaryText || !id.startsWith("rosary-")) step.pages.firstOrNull()?.let { Text(it, fontSize = 11.sp, textAlign = TextAlign.Center, maxLines = 5) }
                if (session.tapsInStep > 0 || session.stepIndex > 0) Text("Hold for back", fontSize = 9.sp)
            }
        }
    }
}

@Composable
fun PrayerListScreen(m: AppModel, c: NavController) {
    ListScreen("Prayers", m.accent()) {
        m.data.prayers.forEach { p -> item { Row1(p.title) { c.navigate("prayer/${p.id}") } } }
    }
}

@Composable
fun PrayerScreen(m: AppModel, id: String) {
    val p = m.data.prayers.firstOrNull { it.id == id }
    ListScreen(p?.title ?: "Prayer", m.accent()) { p?.let { pages(it.pages) } }
}

@Composable
fun NovenaListScreen(m: AppModel, c: NavController) {
    m.observe()
    val key = m.todayKey()
    ListScreen("Novenas", m.accent()) {
        m.data.novenas.forEach { n ->
            val day = m.novena.day(n.id, key, n.days.size)
            nav(n.name, "novena/${n.id}", c, day?.let { "Day $it of ${n.days.size}" })
        }
    }
}

@Composable
fun NovenaScreen(m: AppModel, id: String) {
    m.observe()
    val n = m.data.novenas.firstOrNull { it.id == id } ?: return
    val key = m.todayKey(); val a = m.accent()
    val day = m.novena.day(id, key, n.days.size)
    ListScreen(n.name, a) {
        if (day == null) {
            body(n.blurb, size = 12)
            item { Row1("Begin today") { m.novena.start(id, key); m.commit() } }
        } else {
            val d = n.days[day - 1]
            eyebrow("Day $day of ${n.days.size}", a); body(d.title)
            d.refs?.let { body(it, size = 11) }
            if (day == 1) pages(n.opening)
            pages(d.prayer)
            val ticked = day in (m.novena.done[id] ?: emptySet())
            item {
                ToggleChip(checked = ticked, onCheckedChange = { m.novena.tick(id, day); m.commit() }, label = { Text("Prayed today") },
                    toggleControl = { androidx.wear.compose.material.Icon(ToggleChipDefaults.checkboxIcon(ticked), contentDescription = null) }, modifier = Modifier.padding(top = 6.dp))
            }
            item { Row1("Stop this novena") { m.novena.stop(id); m.commit() } }
        }
    }
}

@Composable
fun ExamListScreen(m: AppModel, c: NavController) {
    ListScreen("Examination", m.accent()) {
        body("Kept on this watch only. Nothing here is sent anywhere.", size = 11)
        m.data.examination.forEach { l -> item { Row1(l.title, l.blurb) { c.navigate("exam/${l.id}") } } }
    }
}

@Composable
fun ExamScreen(m: AppModel, id: String) {
    m.observe()
    val lens = m.data.examination.firstOrNull { it.id == id } ?: return
    ListScreen(lens.title, m.accent()) {
        lens.sections.forEach { s ->
            eyebrow(s.title, m.accent())
            s.qs.forEachIndexed { i, q ->
                val k = ExamState.key(lens.id, s.id, i); val on = k in m.exam.ticked
                item {
                    ToggleChip(checked = on, onCheckedChange = { m.exam.toggle(k); m.commit() }, label = { Text(q, maxLines = 6, fontSize = 12.sp) },
                        toggleControl = { androidx.wear.compose.material.Icon(ToggleChipDefaults.checkboxIcon(on), contentDescription = null) }, modifier = Modifier.padding(vertical = 2.dp))
                }
            }
        }
        item { Row1("Clear all") { m.exam.clear(); m.commit() } }
    }
}

/** Listen to the show's recording that goes with a devotion. The show's name and the episode's title are shown as the feed presents them; nothing is fetched until the person taps Download. */
@Composable
fun AudioScreen(m: AppModel, devotionId: String) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val match = m.data.audioMatch(devotionId)
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var feed by remember { mutableStateOf(AudioFiles.feed) }
    var feedFailed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var have by remember { mutableStateOf(AudioFiles.has(ctx, devotionId)) }
    var pos by remember { mutableStateOf(0) }
    androidx.compose.runtime.LaunchedEffect(Unit) {
        if (feed == null) { val ok = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { AudioFiles.loadFeed(m.data.audioPack.feed) }; feed = AudioFiles.feed; feedFailed = !ok }
    }
    androidx.compose.runtime.LaunchedEffect(AudioPlayer.isPlaying) { while (AudioPlayer.isPlaying) { pos = AudioPlayer.position; kotlinx.coroutines.delay(1000) } }
    val ep = match?.let { feed?.episode(it) }
    val meta = AudioFiles.meta(ctx, devotionId)
    val title = ep?.title ?: meta?.title ?: match ?: ""
    val seconds = ep?.seconds ?: meta?.seconds
    ListScreen("Listen", m.accent()) {
        if (match == null) { body("There is no recording for this."); return@ListScreen }
        body(title, size = 15)
        seconds?.let { body(PrayerTimer.clock(it), size = 11) }
        if (busy) body("Downloading…")
        else if (!have) {
            if (ep != null) {
                val mb = ep.bytes?.let { "${(it + 524_288) / 1_048_576} MB" } ?: "A large file"
                body("$mb from the publisher, over Wi-Fi or your phone. It stays on this watch until you delete it, and is not shared or backed up.", size = 10)
                item { Row1("Download") {
                    busy = true; error = null
                    scope.launch(kotlinx.coroutines.Dispatchers.IO) { val r = AudioFiles.download(ctx, devotionId, ep); busy = false; error = r; have = r == null }
                } }
            } else if (feedFailed) {
                body("Could not reach the show's feed. Check the connection.", size = 11)
                item { Row1("Try again") { feedFailed = false; scope.launch(kotlinx.coroutines.Dispatchers.IO) { val ok = AudioFiles.loadFeed(m.data.audioPack.feed); feed = AudioFiles.feed; feedFailed = !ok } } }
            } else if (feed != null) body("This episode is not in the show's feed right now.", size = 11)
            else body("Reading the feed…", size = 11)
        } else {
            val mine = AudioPlayer.playingId == devotionId
            if (mine) body("${PrayerTimer.clock(pos)} of ${PrayerTimer.clock(seconds ?: 0)}", size = 12)
            item { Pair2(if (mine && AudioPlayer.isPlaying) "Pause" else "Play", { if (mine && AudioPlayer.isPlaying) AudioPlayer.pause() else AudioPlayer.play(ctx, devotionId, title) }, "Stop", { AudioPlayer.stop(ctx) }) }
            if (mine) item { Pair2("−15 s", { AudioPlayer.skip(-15); pos = AudioPlayer.position }, "+15 s", { AudioPlayer.skip(15); pos = AudioPlayer.position }) }
            item { Row1("Delete download${AudioFiles.sizeMb(ctx, devotionId)?.let { " ($it)" } ?: ""}") { AudioFiles.delete(ctx, devotionId); have = false } }
        }
        error?.let { body(it, size = 10) }
        val show = feed?.show ?: meta?.show.orEmpty(); val author = feed?.author ?: meta?.author.orEmpty()
        if (show.isNotEmpty()) body(listOf(show, author).filter { it.isNotEmpty() }.joinToString(" · "), size = 9)
    }
}
