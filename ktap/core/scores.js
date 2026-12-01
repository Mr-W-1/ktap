// K-Tap Score Persistence (localStorage) — saves best score, grade, accuracy & full-combo per song + difficulty.
const STORAGE_KEY = 'ktap_scores_v1';

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

function makeKey(stationId, diffKey) {
  return `${stationId}:${diffKey}`;
}

export function getBestScore(stationId, diffKey) {
  if (!stationId || !diffKey) return null;
  const all = readAll();
  return all[makeKey(stationId, diffKey)] || null;
}

export function getAllScores() {
  return readAll();
}

export function recordScore(stationId, diffKey, run) {
  if (!stationId || !diffKey || !run) return { isNewBest: false, best: null };
  const all = readAll();
  const key = makeKey(stationId, diffKey);
  const prev = all[key] || null;
  const isNewBest = !prev || run.score > prev.score;
  const best = isNewBest
    ? {
        score: run.score,
        acc: +run.acc.toFixed(1),
        grade: run.grade,
        maxCombo: run.maxCombo,
        fullCombo: run.miss === 0,
        updatedAt: Date.now(),
      }
    : {
        ...prev,
        // Even if score wasn't higher, preserve Full Combo badge if achieved
        fullCombo: Boolean(prev.fullCombo || run.miss === 0),
      };
  all[key] = best;
  writeAll(all);
  return { isNewBest, best };
}
