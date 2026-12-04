import SwiftUI
#if canImport(WatchCore)
import WatchCore
#endif

extension LiturgicalColor {
    var color: Color { Color(red: Double(rgb.r) / 255, green: Double(rgb.g) / 255, blue: Double(rgb.b) / 255) }
}

/// A line of text that is the section's small heading.
struct Eyebrow: View {
    let text: String
    var color: Color = .secondary
    var body: some View { Text(text.uppercased()).font(.system(size: 11, weight: .semibold)).tracking(1).foregroundStyle(color) }
}

/// A screen of reading: the text scrolls if it is taller than the display.
struct ReadingPage<Content: View>: View {
    @ViewBuilder var content: () -> Content
    var body: some View { ScrollView { VStack(alignment: .leading, spacing: 6) { content() }.frame(maxWidth: .infinity, alignment: .leading) } }
}

/// Pages of text, one per screen, swiped vertically; a small counter says where you are.
struct PagedText: View {
    let pages: [String]
    var caption: String? = nil
    var body: some View {
        TabView {
            ForEach(Array(pages.enumerated()), id: \.offset) { i, p in
                ReadingPage {
                    Text(p).font(.body)
                    if let c = caption, i == pages.count - 1 { Text(c).font(.footnote).foregroundStyle(.secondary) }
                    if pages.count > 1 { Text("\(i + 1) of \(pages.count)").font(.caption2).foregroundStyle(.secondary) }
                }
            }
        }
        .tabViewStyle(.verticalPage)
    }
}

extension View {
    /// Offers this address to the paired iPhone through Handoff: the Handoff icon appears on the phone, and opening it shows the same place in the app or the browser.
    func handoff(_ url: URL) -> some View {
        userActivity(NSUserActivityTypeBrowsingWeb) { activity in
            activity.webpageURL = url
            activity.isEligibleForHandoff = true
        }
    }
}

/// A short line that says the rest is on the phone.
struct OnPhoneNote: View {
    var body: some View { Text("The rest is on your iPhone: open the Handoff icon.").font(.caption2).foregroundStyle(.secondary) }
}

/// A list row label with a short value on the right. `.badge` does not exist on watchOS, so this stands in for it.
struct BadgeRow: View {
    let title: String
    let icon: String
    var value: String? = nil
    var body: some View {
        HStack {
            Label(title, systemImage: icon)
            if let value, !value.isEmpty {
                Spacer(minLength: 4)
                Text(value).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            }
        }
    }
}
