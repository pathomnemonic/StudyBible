import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

struct SettingsView: View {
    @EnvironmentObject var model: AppModel
    var body: some View {
        List {
            Section("Reminders") {
                ForEach(model.reminders) { r in
                    NavigationLink { ReminderEditor(reminder: r) } label: {
                        HStack { Text(label(r)).font(.footnote); Spacer(); Text(r.enabled ? String(format: "%d:%02d", r.hour, r.minute) : "Off").font(.caption2).foregroundStyle(.secondary) }
                    }
                }
                Button("Allow notifications") { model.requestReminderPermission() }
            }
            Section("Feel and look") {
                Toggle("Haptics", isOn: Binding(get: { model.settings.haptics }, set: { var s = model.settings; s.haptics = $0; model.settings = s }))
                Toggle("Season colour", isOn: Binding(get: { model.settings.seasonColor }, set: { var s = model.settings; s.seasonColor = $0; model.settings = s }))
                Toggle("Rosary prayer text", isOn: Binding(get: { model.settings.rosaryText }, set: { var s = model.settings; s.rosaryText = $0; model.settings = s }))
            }
            Section("About") {
                Text("Cathology is free and not for profit. Nothing here is sent anywhere except to your own iPhone. If you choose to download a Rosary recording, this watch fetches it from the show's own feed, as a podcast app does; it stays on this watch. Scripture is the Douay-Rheims; Mass readings are citations only.").font(.caption2)
            }
        }
        .navigationTitle("Settings")
    }

    private func label(_ r: Reminder) -> String {
        switch r.kind {
        case .angelusMorning: return "Angelus (morning)"
        case .angelusNoon: return "Angelus (noon)"
        case .angelusEvening: return "Angelus (evening)"
        default: return r.title
        }
    }
}

struct ReminderEditor: View {
    @EnvironmentObject var model: AppModel
    @State var reminder: Reminder

    var body: some View {
        List {
            Toggle("On", isOn: $reminder.enabled)
            Picker("Hour", selection: $reminder.hour) { ForEach(0..<24, id: \.self) { Text("\($0)").tag($0) } }
            Picker("Minute", selection: $reminder.minute) { ForEach([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], id: \.self) { Text(String(format: "%02d", $0)).tag($0) } }
        }
        .navigationTitle(reminder.title)
        .onDisappear { model.setReminder(reminder) }
    }
}
