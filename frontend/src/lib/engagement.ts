export interface RedemptionCue {
  userId: number;
  code: string;
  pointsAdded: number;
  rewardGranted?: boolean;
  createdAt: number;
}

export interface SummarySnapshot {
  points: number;
  freeCoffees: number;
}

const redemptionCueKey = "cantina-redemption-cue";

function summarySnapshotKey(userId: number) {
  return `cantina-summary-snapshot-${userId}`;
}

export function saveRedemptionCue(cue: RedemptionCue) {
  window.sessionStorage.setItem(redemptionCueKey, JSON.stringify(cue));
}

export function readRedemptionCue(userId: number, maxAgeMs = 1000 * 60 * 5) {
  const raw = window.sessionStorage.getItem(redemptionCueKey);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as RedemptionCue;
    const isFresh = Date.now() - parsed.createdAt <= maxAgeMs;
    if (!isFresh || parsed.userId !== userId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearRedemptionCue() {
  window.sessionStorage.removeItem(redemptionCueKey);
}

export function readSummarySnapshot(userId: number) {
  const raw = window.sessionStorage.getItem(summarySnapshotKey(userId));
  if (!raw) return null;

  try {
    return JSON.parse(raw) as SummarySnapshot;
  } catch {
    return null;
  }
}

export function saveSummarySnapshot(userId: number, snapshot: SummarySnapshot) {
  window.sessionStorage.setItem(summarySnapshotKey(userId), JSON.stringify(snapshot));
}
