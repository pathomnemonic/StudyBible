import Foundation
import SwiftUI
import WatchKit
import UserNotifications
#if canImport(WatchCore)
import WatchCore
#endif

struct WatchSettings: Codable, Equatable {
    var haptics = true
    var seasonColor = true
    var rosaryText = true
}

/// Everything the watch app holds, saved as small JSON files in its own documents folder. Nothing is sent anywhere except to the paired iPhone (and the Catechism fetch from the app's own site).
@MainActor
final class AppModel: ObservableObject {
    let data: WatchData
    private let dir: URL
    private let wireStore: JSONFileStore<WireState>
    private let beadStore: JSONFileStore<BeadMemory>
    private let examStore: JSONFileStore<ExamState>
    private let novenaStore: JSONFileStore<NovenaProgress>
    private let settingsStore: JSONFileStore<WatchSettings>
    private let link = PhoneLink()

    @Published var wire: WireState { didSet { wireStore.save(wire); link.send(wire) } }
    @Published var beads: BeadMemory { didSet { beadStore.save(beads) } }
    @Published var exam: ExamState { didSet { examStore.save(exam) } }
    @Published var novena: NovenaProgress { didSet { novenaStore.save(novena) } }
    /// What is playing on the paired phone, for the audio remote.
    @Published var nowPlaying: NowPlaying?
    @Published var remoteFailed = false
    @Published var settings: WatchSettings { didSet { settingsStore.save(settings); Haptics.enabled = settings.haptics } }
    @Published var now = Date()

    init() {
        let folder = Bundle.main.url(forResource: "data", withExtension: nil) ?? Bundle.main.bundleURL
        data = WatchData(directory: folder)
        dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        wireStore = JSONFileStore(directory: dir, name: "wire.json")
        beadStore = JSONFileStore(directory: dir, name: "beads.json")
        examStore = JSONFileStore(directory: dir, name: "exam.json")
        novenaStore = JSONFileStore(directory: dir, name: "novena.json")
        settingsStore = JSONFileStore(directory: dir, name: "settings.json")
        wire = wireStore.load(default: WireState())
        beads = beadStore.load(default: BeadMemory())
        exam = examStore.load(default: ExamState())
        novena = novenaStore.load(default: NovenaProgress())
        settings = settingsStore.load(default: WatchSettings())
        Haptics.enabled = settings.haptics
    }

    func start() async {
        link.onReceive = { [weak self] remote in
            Task { @MainActor in
                guard let self else { return }
                var merged = self.wire
                merged.merge(remote)
                if merged != self.wire { self.wire = merged }
                self.rescheduleReminders()
            }
        }
        link.onNowPlaying = { [weak self] np in Task { @MainActor in self?.nowPlaying = np } }
        link.activate()
        await requestNotificationsIfNeeded()
        rescheduleReminders()
        // keep "now" current for the day shown
        while !Task.isCancelled {
            try? await Task.sleep(nanoseconds: 60 * 1_000_000_000)
            now = Date()
        }
    }

    // MARK: day
    var todayKey: String { DateKey.string(now) }
    var today: Day? { data.day(todayKey) }
    func day(_ key: String) -> Day? { data.day(key) }
    var weekday: Int { DateKey.weekday(todayKey) ?? 0 }

    // MARK: reminders
    var reminders: [Reminder] { wire.reminders }

    func setReminder(_ r: Reminder) {
        var rs = wire.reminders
        if let i = rs.firstIndex(where: { $0.kind == r.kind }) { var x = r; x.updatedAt = Date(); rs[i] = x }
        wire.reminders = rs
        rescheduleReminders()
    }

    private func requestNotificationsIfNeeded() async {
        let c = UNUserNotificationCenter.current()
        let s = await c.notificationSettings()
        if s.authorizationStatus == .notDetermined { _ = try? await c.requestAuthorization(options: [.alert, .sound]) }
    }

    func requestReminderPermission() { Task { await requestNotificationsIfNeeded(); rescheduleReminders() } }

    /// Repeating daily notifications for the reminders that are on; the Angelus ones carry the bell pattern when the app is open.
    func remote(_ command: RemoteCommand) {
        remoteFailed = false
        link.send(command) { [weak self] in Task { @MainActor in self?.remoteFailed = true } }
    }

    func rescheduleReminders() {
        let c = UNUserNotificationCenter.current()
        c.removeAllPendingNotificationRequests()
        for r in wire.reminders where r.enabled && Reminders.valid(r) {
            let content = UNMutableNotificationContent()
            content.title = r.title
            content.body = r.kind == .reading ? (today?.readings?.gospel.map { "Gospel: \($0)" } ?? "Time for today's reading") : "Cathology"
            content.sound = .default
            var comps = DateComponents(); comps.hour = r.hour; comps.minute = r.minute
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: true)
            c.add(UNNotificationRequest(identifier: "cathology.\(r.kind.rawValue)", content: content, trigger: trigger))
        }
    }

    // MARK: prayer
    var todaysRosary: Devotion? { RosaryDay.devotionId(forWeekday: weekday, data: data).flatMap { data.devotion($0) } }

    func saveBeads(_ s: BeadSession) { beads.save(s) }
    func clearBeads(_ id: String) { beads.clear(id) }

    // MARK: learning
    func addToDeck(_ id: String) { var w = wire; w.deck.add(id, now: Date()); wire = w }
    func grade(_ id: String, _ g: ReviewGrade) { var w = wire; w.deck.grade(id, g, now: Date()); wire = w }
    var dueCards: [ReviewCard] { wire.deck.due(now: now) }

    // MARK: plans
    func startBiay() { var w = wire; w.plan.startBiay(on: todayKey); wire = w }
    func toggleBiay(_ d: Int) { var w = wire; w.plan.toggleBiay(d); wire = w }

    // MARK: journal
    func addIntention(_ t: String) { var w = wire; w.journal.addIntention(t); wire = w }
    func toggleIntention(_ id: String) { var w = wire; w.journal.toggleIntention(id); wire = w }
    func deleteIntention(_ id: String) { var w = wire; w.journal.deleteIntention(id); wire = w }
    func addNote(_ t: String) { var w = wire; w.journal.addNote(t); wire = w }
    func deleteNote(_ id: String) { var w = wire; w.journal.deleteNote(id); wire = w }

    // MARK: catechism (fetched from the app's own site, kept on the watch)
    func catechism(_ n: Int) async -> CatechismLookup.Paragraph? {
        let n = CatechismLookup.clamp(n)
        let file = dir.appendingPathComponent("ccc-\(CatechismLookup.fileName(for: n))")
        if let d = try? Data(contentsOf: file), let p = CatechismLookup.find(n, in: d) { return p }
        guard let (d, resp) = try? await URLSession.shared.data(from: CatechismLookup.remoteURL(for: n)),
              (resp as? HTTPURLResponse)?.statusCode == 200, let p = CatechismLookup.find(n, in: d) else { return nil }
        try? d.write(to: file, options: .atomic)
        return p
    }
}
