package com.pathomnemonic.cathology.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.navigation.NavType
import androidx.navigation.navArgument
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController

class MainActivity : ComponentActivity() {
    private lateinit var model: AppModel

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Haptics.init(this)
        model = AppModel(applicationContext)
        ReminderScheduler.schedule(this, model.reminders)
        setContent { MaterialTheme { Routes(model) } }
    }
}

@androidx.compose.runtime.Composable
private fun Routes(m: AppModel) {
    val nav = rememberSwipeDismissableNavController()
    val str = listOf(navArgument("id") { type = NavType.StringType })
    val int = listOf(navArgument("id") { type = NavType.IntType })
    SwipeDismissableNavHost(navController = nav, startDestination = "home", modifier = Modifier.fillMaxSize()) {
        composable("home") { HomeScreen(m, nav) }
        composable("today") { TodayScreen(m, nav) }
        composable("week") { WeekScreen(m) }
        composable("pray") { PrayScreen(m, nav) }
        composable("bead/{id}", str) { BeadScreen(m, it.arguments?.getString("id") ?: "") }
        composable("audio/{id}", str) { AudioScreen(m, it.arguments?.getString("id") ?: "") }
        composable("prayers") { PrayerListScreen(m, nav) }
        composable("prayer/{id}", str) { PrayerScreen(m, it.arguments?.getString("id") ?: "") }
        composable("novenas") { NovenaListScreen(m, nav) }
        composable("novena/{id}", str) { NovenaScreen(m, it.arguments?.getString("id") ?: "") }
        composable("exam") { ExamListScreen(m, nav) }
        composable("exam/{id}", str) { ExamScreen(m, it.arguments?.getString("id") ?: "") }
        composable("time") { TimeScreen(m, nav) }
        composable("timer/{id}", int) { TimerScreen(m, it.arguments?.getInt("id") ?: 0) }
        composable("lectio") { LectioScreen(m) }
        composable("learn") { LearnScreen(m, nav) }
        composable("review") { ReviewScreen(m) }
        composable("quiz/{id}", str) { QuizScreen(m, it.arguments?.getString("id") ?: "") }
        composable("catechism") { CatechismScreen(m) }
        composable("plans") { PlansScreen(m, nav) }
        composable("biay") { BiayScreen(m) }
        composable("advent") { AdventScreen(m) }
        composable("journal") { JournalScreen(m, nav) }
        composable("intentions") { IntentionsScreen(m) }
        composable("notes") { NotesScreen(m) }
        composable("settings") { SettingsScreen(m, nav) }
        composable("reminder/{id}", str) { ReminderScreen(m, it.arguments?.getString("id") ?: "", nav) }
    }
}
