import WidgetKit
import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

/// The shade the season is drawn in. The widget compiles only WatchCore and this file, so it carries its own copy of the app's mapping (Theme.swift).
extension LiturgicalColor {
    var color: Color { Color(red: Double(rgb.r) / 255, green: Double(rgb.g) / 255, blue: Double(rgb.b) / 255) }
}

/// What a complication knows: the day, read from the data that ships inside the watch app. No network and no shared storage.
struct DayEntry: TimelineEntry {
    let date: Date
    let model: ComplicationModel
}

enum WidgetData {
    static var store: WatchData {
        WatchData(directory: Bundle.main.url(forResource: "data", withExtension: nil) ?? Bundle.main.bundleURL)
    }
}

struct DayProvider: TimelineProvider {
    func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date(), model: ComplicationModel(dayName: "Advent", short: "Advent", color: .violet, nextFeastName: nil, nextFeastInDays: nil, saintName: nil)) }

    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) { completion(entry(for: Date())) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        // one entry now and one at each of the next three midnights, so the day name changes on time
        var entries = [entry(for: Date())]
        var cal = Calendar.current
        cal.timeZone = TimeZone.current
        let startOfToday = cal.startOfDay(for: Date())
        for i in 1...3 {
            if let d = cal.date(byAdding: .day, value: i, to: startOfToday) { entries.append(entry(for: d)) }
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private func entry(for date: Date) -> DayEntry {
        DayEntry(date: date, model: ComplicationModel.make(on: DateKey.string(date), data: WidgetData.store))
    }
}

struct LiturgicalDayView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry

    var body: some View {
        let c = entry.model.color.color
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Circle().stroke(c, lineWidth: 4)
                Text(String(entry.model.short.prefix(3))).font(.system(size: 13, weight: .semibold))
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text(entry.model.dayName).font(.headline).foregroundStyle(c).lineLimit(2).minimumScaleFactor(0.8)
                if let f = entry.model.nextFeastName, let n = entry.model.nextFeastInDays {
                    Text("\(f) in \(n)d").font(.caption2).lineLimit(1)
                }
            }
        case .accessoryInline:
            Text(entry.model.short)
        case .accessoryCorner:
            Text(String(entry.model.short.prefix(10))).widgetLabel { Text(entry.model.dayName) }.foregroundStyle(c)
        default:
            Text(entry.model.short)
        }
    }
}

struct LiturgicalDayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "org.cathology.app.watch.day", provider: DayProvider()) { entry in
            LiturgicalDayView(entry: entry).containerBackground(.black, for: .widget)
        }
        .configurationDisplayName("Liturgical day")
        .description("The day's name, in the colour of the season, with the next feast.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}

struct SaintView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry
    var body: some View {
        switch family {
        case .accessoryInline: Text(entry.model.saintName ?? entry.model.short)
        default:
            VStack(alignment: .leading) {
                Text("Saint of the day").font(.caption2).foregroundStyle(.secondary)
                Text(entry.model.saintName ?? "Cathology").font(.headline).lineLimit(3).minimumScaleFactor(0.8)
            }
        }
    }
}

struct SaintWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "org.cathology.app.watch.saint", provider: DayProvider()) { entry in
            SaintView(entry: entry).containerBackground(.black, for: .widget)
        }
        .configurationDisplayName("Saint of the day")
        .description("The saint's name for today.")
        .supportedFamilies([.accessoryRectangular, .accessoryInline])
    }
}

@main
struct CathologyWidgets: WidgetBundle {
    var body: some Widget {
        LiturgicalDayWidget()
        SaintWidget()
    }
}
