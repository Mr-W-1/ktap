// Zero-dependency Supabase PostgREST Leaderboard Client for K-Tap (per song + difficulty).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';
import { getBestScore } from './scores.js';

const NAME_KEY = 'ktap_player_name_v1';
const CACHE_MS = 15_000;
const cache = new Map();

function resolveCreds() {
  const url = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (SUPABASE_ANON_KEY || '').trim();
  return { url, key, ok: Boolean(url && key) };
}

export function isLeaderboardConfigured() {
  return resolveCreds().ok;
}

export function getPlayerName() {
  try { return (localStorage.getItem(NAME_KEY) || '').trim().slice(0, 16); } catch { return ''; }
}

export function setPlayerName(name) {
  const clean = String(name || '').replace(/[^\p{L}\p{N}_.\- ]/gu, '').trim().slice(0, 16);
  try { localStorage.setItem(NAME_KEY, clean); } catch {}
  return clean;
}

export async function fetchLeaderboard(stationId, diffKey, { limit = 15, force = false } = {}) {
  const { url, key, ok } = resolveCreds();
  const localBest = getBestScore(stationId, diffKey);
  if (!ok) {
    return { configured: false, rows: [], localBest, error: null };
  }

  const ck = `${stationId}:${diffKey}`;
  const hit = cache.get(ck);
  if (!force && hit && Date.now() - hit.at < CACHE_MS) {
    return { configured: true, rows: hit.rows, localBest, error: null };
  }

  try {
    const qs = new URLSearchParams({
      select: 'id,player_name,score,acc,grade,max_combo,full_combo,created_at',
      station_id: `eq.${stationId}`,
      difficulty: `eq.${diffKey}`,
      order: 'score.desc,acc.desc,created_at.asc',
      limit: String(limit),
    });
    const res = await fetch(`${url}/rest/v1/scores?${qs.toString()}`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const rows = await res.json();
    cache.set(ck, { at: Date.now(), rows });
    return { configured: true, rows: Array.isArray(rows) ? rows : [], localBest, error: null };
  } catch (err) {
    return { configured: true, rows: hit?.rows || [], localBest, error: err?.message || 'Network error' };
  }
}

export async function submitLeaderboardScore({ stationId, diffKey, playerName, score, acc, grade, maxCombo, fullCombo }) {
  const cleanName = setPlayerName(playerName);
  if (!cleanName) return { ok: false, error: 'Enter a stage name first' };

  const { url, key, ok } = resolveCreds();
  if (!ok) return { ok: false, configured: false, error: 'Add Supabase URL & anon key in core/supabase-config.js' };

  try {
    const res = await fetch(`${url}/rest/v1/scores`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        station_id: stationId,
        difficulty: diffKey,
        player_name: cleanName,
        score: Math.max(0, Math.round(score)),
        acc: Math.max(0, Math.min(100, +Number(acc).toFixed(1))),
        grade,
        max_combo: Math.max(0, Math.round(maxCombo)),
        full_combo: Boolean(fullCombo),
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(txt || `HTTP ${res.status}`);
    }
    cache.delete(`${stationId}:${diffKey}`);
    return { ok: true, configured: true, playerName: cleanName };
  } catch (err) {
    return { ok: false, configured: true, error: err?.message || 'Upload failed' };
  }
}
