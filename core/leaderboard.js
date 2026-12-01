// Zero-dependency Supabase PostgREST Leaderboard Client for K-Tap (table: public.ktap_scores).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';
import { getBestScore } from './scores.js';

const TABLE = 'ktap_scores';
const NAME_KEY = 'ktap_player_name_v1';
const CACHE_MS = 15_000;
const cache = new Map();

function resolveCreds() {
  const url = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (SUPABASE_ANON_KEY || '').trim();
  return { url, key, ok: Boolean(url && key) };
}

function makeHeaders(key, extra = {}) {
  const h = { apikey: key, ...extra };
  // Include Bearer token for legacy JWT anon keys; publishable `sb_publishable_...` keys authenticate cleanly via `apikey`
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

export function isLeaderboardConfigured() {
  return resolveCreds().ok;
}

export function getPlayerName() {
  try { return (localStorage.getItem(NAME_KEY) || '').trim().slice(0, 16); } catch { return ''; }
}

export function setPlayerName(name) {
  const clean = String(name || '').replace(/[^\p{L}\p{N}_.\- ]/gu, '').trim().slice(0, 16);
  try {
    if (clean) localStorage.setItem(NAME_KEY, clean);
    else localStorage.removeItem(NAME_KEY);
  } catch {}
  return clean;
}

export async function fetchLeaderboard(stationId, diffKey, { limit = 15, force = false } = {}) {
  const { url, key, ok } = resolveCreds();
  const isAllStations = !stationId || stationId === 'all';
  const isAllDiffs = !diffKey || diffKey === 'all';
  const localBest = !isAllStations && !isAllDiffs ? getBestScore(stationId, diffKey) : null;
  if (!ok) {
    return { configured: false, tableMissing: false, rows: [], localBest, error: null };
  }

  const ck = `${stationId || 'all'}:${diffKey || 'all'}:${limit}`;
  const hit = cache.get(ck);
  if (!force && hit && Date.now() - hit.at < CACHE_MS) {
    return { configured: true, tableMissing: false, rows: hit.rows, localBest, error: null };
  }

  try {
    const qs = new URLSearchParams({
      select: 'id,player_name,station_id,difficulty,score,acc,grade,max_combo,full_combo,created_at',
      order: 'score.desc,acc.desc,created_at.asc',
      limit: String(limit),
    });
    if (!isAllStations) qs.set('station_id', `eq.${stationId}`);
    if (!isAllDiffs) qs.set('difficulty', `eq.${diffKey}`);

    const res = await fetch(`${url}/rest/v1/${TABLE}?${qs.toString()}`, {
      headers: makeHeaders(key, { Accept: 'application/json' }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      if (res.status === 404 || txt.includes('PGRST205') || txt.includes('does not exist')) {
        return { configured: true, tableMissing: true, rows: [], localBest, error: null };
      }
      throw new Error(txt || `HTTP ${res.status}`);
    }
    const rows = await res.json();
    cache.set(ck, { at: Date.now(), rows });
    return { configured: true, tableMissing: false, rows: Array.isArray(rows) ? rows : [], localBest, error: null };
  } catch (err) {
    return { configured: true, tableMissing: false, rows: hit?.rows || [], localBest, error: err?.message || 'Network error' };
  }
}

export function fetchGlobalTop(limit = 3, force = false) {
  return fetchLeaderboard('all', 'all', { limit, force });
}

export async function submitLeaderboardScore({ stationId, diffKey, playerName, score, acc, grade, maxCombo, fullCombo }) {
  const cleanName = setPlayerName(playerName);
  if (!cleanName) return { ok: false, error: 'Enter a stage name first' };

  const { url, key, ok } = resolveCreds();
  if (!ok) return { ok: false, configured: false, error: 'Supabase not configured' };

  try {
    const res = await fetch(`${url}/rest/v1/${TABLE}`, {
      method: 'POST',
      headers: makeHeaders(key, {
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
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
      if (res.status === 404 || txt.includes('PGRST205')) {
        return { ok: false, configured: true, tableMissing: true, error: 'Run supabase_schema.sql in Supabase first' };
      }
      throw new Error(txt || `HTTP ${res.status}`);
    }
    cache.clear();
    return { ok: true, configured: true, playerName: cleanName };
  } catch (err) {
    return { ok: false, configured: true, error: err?.message || 'Upload failed' };
  }
}
