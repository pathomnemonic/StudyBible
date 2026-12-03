import Foundation

/// The colour of the day, as the app names it, with the shade it is drawn in on the watch.
public enum LiturgicalColor: String, Equatable {
    case green, violet, white, red, rose

    public init(name: String) { self = LiturgicalColor(rawValue: name.lowercased()) ?? .green }

    /// sRGB, 0...255. Chosen to read on the black of a watch face.
    public var rgb: (r: Int, g: Int, b: Int) {
        switch self {
        case .green: return (72, 160, 96)
        case .violet: return (150, 110, 210)
        case .white: return (240, 232, 214)
        case .red: return (214, 70, 70)
        case .rose: return (232, 140, 170)
        }
    }
    public var hex: String { String(format: "#%02X%02X%02X", rgb.r, rgb.g, rgb.b) }
}

public extension Day {
    var liturgicalColor: LiturgicalColor { LiturgicalColor(name: color) }
    /// A solemnity, feast or Sunday.
    var isFeastOrSunday: Bool { ["solemnity", "feast", "sunday", "triduum"].contains(rank) }
    var isSolemnityOrFeast: Bool { ["solemnity", "feast", "triduum"].contains(rank) }
    /// A day of fasting or abstinence.
    var isFastDay: Bool { duties.contains { $0.kind == "fast" || $0.kind == "abstain" } }
    var hasObligationMass: Bool { duties.contains { $0.kind == "mass" } }
}
