package com.pathomnemonic.cathology.wear

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavController
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.Vignette
import androidx.wear.compose.material.VignettePosition
import com.pathomnemonic.cathology.core.Day

val Gold = Color(0xFFE7C97A)

/** The colour of the day, or gold when the person turned the season colour off. */
fun AppModel.accent(day: Day? = today()): Color = if (seasonColor && day != null) Color(day.liturgicalColor.argb) else Gold

/** A scrolling list with the usual chrome: time, a position bar and the title. */
@Composable
fun ListScreen(title: String, accent: Color = Gold, content: ScalingLazyListScope.() -> Unit) {
    val state = rememberScalingLazyListState()
    Scaffold(
        timeText = { TimeText() },
        vignette = { Vignette(vignettePosition = VignettePosition.TopAndBottom) },
        positionIndicator = { PositionIndicator(scalingLazyListState = state) },
    ) {
        ScalingLazyColumn(state = state, modifier = Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
            item { Text(title, color = accent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.padding(bottom = 4.dp)) }
            content()
        }
    }
}

fun ScalingLazyListScope.eyebrow(text: String, accent: Color) = item {
    Text(text.uppercase(), color = accent, fontSize = 10.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 6.dp))
}

fun ScalingLazyListScope.body(text: String, color: Color = Color.Unspecified, size: Int = 14) = item {
    Text(text, color = color, fontSize = size.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 2.dp))
}

fun ScalingLazyListScope.pages(pages: List<String>) { pages.forEach { body(it) } }

@Composable
fun Row1(label: String, secondary: String? = null, onClick: () -> Unit) {
    Chip(
        onClick = onClick,
        label = { Text(label, maxLines = 2) },
        secondaryLabel = secondary?.let { { Text(it, maxLines = 1) } },
        colors = ChipDefaults.secondaryChipColors(),
        modifier = Modifier.fillMaxWidth(),
    )
}

fun ScalingLazyListScope.nav(label: String, to: String, c: NavController, secondary: String? = null) = item { Row1(label, secondary) { c.navigate(to) } }

@Composable
fun Pair2(left: String, onLeft: () -> Unit, right: String, onRight: () -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        androidx.wear.compose.material.CompactChip(onClick = onLeft, label = { Text(left) }, colors = ChipDefaults.secondaryChipColors(), modifier = Modifier.weight(1f))
        androidx.wear.compose.material.CompactChip(onClick = onRight, label = { Text(right) }, colors = ChipDefaults.primaryChipColors(), modifier = Modifier.weight(1f))
    }
}

@Composable
fun Muted(): Color = MaterialTheme.colors.onSurfaceVariant
