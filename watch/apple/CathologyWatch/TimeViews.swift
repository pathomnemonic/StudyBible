import SwiftUI
import Combine
import WatchKit
import UserNotifications
#if canImport(WatchCore)
import WatchCore
#endif

struct TimeHome: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            ForEach(Array(PrayerTimer.presets.enumerated()), id: \.offset) { _, t in
                NavigationLink { TimerRun(timer: t) } label: { Text("\(t.title) \(t.minutes) min") }
            }
            NavigationLink { LectioView() } label: { Text("Lectio: the day's verse") }
            NavigationLink { Text("Open Now Playing to control what plays on your iPhone: Bible in a Year, podcasts, chant.").font(.footnote) } label: { Text("Audio on iPhone") }
        }
        .navigationTitle("Time with God")
    }
}

/// A silence or Holy Hour timer. It runs in an extended runtime session so it keeps going with the wrist down, chimes at its intervals and sounds at the end.
struct TimerRun: View {
    let timer: PrayerTimer
    @State private var started = Date()
    @State private var elapsed = 0
    @State private var running = true
    @State private var session: WKExtendedRuntimeSession?
    private let tick = Foundation.Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(spacing: 6) {
            Text(timer.title).font(.footnote).foregroundStyle(.secondary)
            Text(PrayerTimer.clock(timer.remaining(elapsed: elapsed))).font(.system(size: 40, weight: .semibold, design: .rounded)).monospacedDigit()
            if timer.remaining(elapsed: elapsed) == 0 { Text("Amen").font(.headline) }
            else { Button(running ? "Pause" : "Continue") { running.toggle(); if running { started = Date().addingTimeInterval(-Double(elapsed)) } } }
        }
        .onAppear { begin() }
        .onDisappear { session?.invalidate(); UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["cathology.timer"]) }
        .onReceive(tick) { _ in
            guard running, timer.remaining(elapsed: elapsed) > 0 else { return }
            elapsed = Int(Date().timeIntervalSince(started))
            if timer.chimeMoments.contains(elapsed) { Haptics.play(.notification) }
            if timer.remaining(elapsed: elapsed) == 0 { Haptics.play(.success); running = false }
        }
    }

    private func begin() {
        started = Date(); elapsed = 0; running = true
        let s = WKExtendedRuntimeSession()
        s.start()
        session = s
        // a notification at the end in case the watch is asleep
        let c = UNMutableNotificationContent(); c.title = timer.title; c.body = "Time is up"; c.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "cathology.timer", content: c, trigger: UNTimeIntervalNotificationTrigger(timeInterval: Double(timer.totalSeconds), repeats: false)))
    }
}

/// Lectio on the wrist: the day's verse, then a timed silence, then the question.
struct LectioView: View {
    @EnvironmentObject var model: AppModel
    @State private var stage = LectioStage.verse

    var body: some View {
        Group {
            switch stage {
            case .verse:
                if let v = model.today?.verse {
                    VStack(spacing: 6) {
                        ScrollView { VStack(alignment: .leading) { Eyebrow(text: v.label); Text(v.pages.joined(separator: " ")).font(.body) } }
                        Button("Begin silence") { stage = .silence }
                    }
                } else { Text("No verse for today.").font(.footnote) }
            case .silence:
                TimerRun(timer: PrayerTimer(title: "Silence", minutes: 3, chimeEveryMinutes: nil))
                    .overlay(alignment: .bottom) { Button("Question") { stage = .question }.font(.footnote) }
            case .question:
                ReadingPage { Text(model.today?.question ?? "").font(.body); Button("Done") { stage = .verse } }
            }
        }
        .navigationTitle("Lectio")
        .navigationBarTitleDisplayMode(.inline)
    }
}
