import Foundation

/// What a tap did, so the app can choose a haptic: a small click per bead, a firmer one at the end of a decade, a success at the very end.
public enum BeadEvent: Equatable { case bead, stepDone, decadeDone, finished }

/// Walks a devotion (the rosary, a chaplet, the Stations, a Holy Hour ...) one tap at a time. A step with a count asks for that many taps; any other step is one tap.
public struct BeadSession: Codable, Equatable {
    public var devotionId: String
    public var stepIndex: Int
    public var tapsInStep: Int
    public var updatedAt: Date

    public init(devotionId: String, stepIndex: Int = 0, tapsInStep: Int = 0, updatedAt: Date = Date()) {
        self.devotionId = devotionId; self.stepIndex = stepIndex; self.tapsInStep = tapsInStep; self.updatedAt = updatedAt
    }

    public func isFinished(_ d: Devotion) -> Bool { stepIndex >= d.steps.count }
    public func step(_ d: Devotion) -> DevotionStep? { stepIndex < d.steps.count ? d.steps[stepIndex] : nil }
    public func needed(_ d: Devotion) -> Int { max(1, step(d)?.count ?? 1) }

    /// Beads said so far across the whole devotion, and the total, for a progress ring.
    public func progress(_ d: Devotion) -> (done: Int, total: Int) {
        var done = 0, total = 0
        for (i, s) in d.steps.enumerated() {
            let n = max(1, s.count ?? 1)
            total += n
            if i < stepIndex { done += n } else if i == stepIndex { done += min(tapsInStep, n) }
        }
        return (done, total)
    }

    /// One tap forward.
    @discardableResult
    public mutating func tap(_ d: Devotion, now: Date = Date()) -> BeadEvent {
        guard let s = step(d) else { return .finished }
        updatedAt = now
        tapsInStep += 1
        if tapsInStep < max(1, s.count ?? 1) { return .bead }
        // the step is complete
        let wasDecade = (s.count ?? 0) >= 10
        stepIndex += 1
        tapsInStep = 0
        if isFinished(d) { return .finished }
        return wasDecade ? .decadeDone : .stepDone
    }

    /// One tap back (a mis-tap). Goes to the previous bead, or the end of the previous step.
    public mutating func back(_ d: Devotion, now: Date = Date()) {
        updatedAt = now
        if tapsInStep > 0 { tapsInStep -= 1; return }
        guard stepIndex > 0 else { return }
        stepIndex -= 1
        let n = max(1, d.steps[stepIndex].count ?? 1)
        tapsInStep = n - 1
    }

    /// A session left untouched for this long starts afresh instead of offering to resume.
    public func isStale(now: Date = Date(), after hours: Double = 6) -> Bool { now.timeIntervalSince(updatedAt) > hours * 3600 }
}

/// The saved place in each devotion, so a dropped wrist or a closed app resumes where it left off.
public struct BeadMemory: Codable, Equatable {
    public var sessions: [String: BeadSession] = [:]
    public init() {}
    public mutating func save(_ s: BeadSession) { sessions[s.devotionId] = s }
    public mutating func clear(_ id: String) { sessions[id] = nil }
    public func resumable(_ id: String, now: Date = Date()) -> BeadSession? {
        guard let s = sessions[id], !s.isStale(now: now), s.stepIndex > 0 || s.tapsInStep > 0 else { return nil }
        return s
    }
}

/// Which devotion is today's rosary.
public enum RosaryDay {
    public static func devotionId(forWeekday weekday: Int, data: WatchData) -> String? {
        data.mysteries(forWeekday: weekday).map { "rosary-\($0.id)" }
    }
}
