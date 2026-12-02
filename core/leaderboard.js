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
  try {
    const ls = (localStorage.getItem(NAME_KEY) || '').trim();
    if (ls) return ls.slice(0, 16);
    const m = document.cookie.match(/(?:^|;\s*)ktap_name=([^;]+)/);
    if (m) {
      const ck = decodeURIComponent(m[1]).trim().slice(0, 16);
      if (ck) {
        try { localStorage.setItem(NAME_KEY, ck); } catch {}
        return ck;
      }
    }
  } catch {}
  return '';
}

export function setPlayerName(name) {
  const clean = String(name || '').replace(/[^\p{L}\p{N}_.\- ]/gu, '').trim().slice(0, 16);
  try {
    if (clean) {
      localStorage.setItem(NAME_KEY, clean);
      document.cookie = `ktap_name=${encodeURIComponent(clean)}; max-age=31536000; path=/; SameSite=Lax`;
    } else {
      localStorage.removeItem(NAME_KEY);
      document.cookie = 'ktap_name=; max-age=0; path=/; SameSite=Lax';
    }
  } catch {}
  return clean;
}

// Keep only each player's highest score per (player, song, difficulty) so repeat runs never crowd out friends!
function dedupeRows(rows, perBoardOnly = false) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const p = String(r.player_name || '').trim().toLowerCase();
    const k = perBoardOnly ? p : `${p}|${r.station_id || ''}|${r.difficulty || ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}

export async function fetchLeaderboard(stationId, diffKey, { limit = 25, force = false } = {}) {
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
    // Over-fetch slightly so deduplicating repeat runs by the same player still yields a full clean board
    const fetchLimit = Math.min(120, Math.max(limit * 3, 40));
    const qs = new URLSearchParams({
      select: 'id,player_name,station_id,difficulty,score,acc,grade,max_combo,full_combo,created_at',
      order: 'score.desc,acc.desc,created_at.asc',
      limit: String(fetchLimit),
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
    const rawRows = await res.json();
    const rows = dedupeRows(Array.isArray(rawRows) ? rawRows : [], !isAllStations && !isAllDiffs).slice(0, limit);
    cache.set(ck, { at: Date.now(), rows });
    return { configured: true, tableMissing: false, rows, localBest, error: null };
  } catch (err) {
    return { configured: true, tableMissing: false, rows: hit?.rows || [], localBest, error: err?.message || 'Network error' };
  }
}

export function fetchGlobalTop(limit = 25, force = false) {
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
