// K-Tap Mobile App Entry Point:
// Wires our Three.js WebGL2 renderer (<canvas id="gl" data-glisse-backdrop>),
// genuine Glisse@1.0.1 React Liquid Glass UI (TabBar, SegmentedControl, Button, Glass),
// 3D Neon K-TAP Logo + Full-Realism 2.5D Living Stages, and Finger-Sized Glisse Song Mode!
import * as THREE from 'three';
import { createRenderer, QUALITY } from './core/renderer.js';
import { KAudio } from './core/audio.js';
import { LobbySoundscape } from './core/lobby-audio.js';
import { getBestScore } from './core/scores.js';
import {
  isLeaderboardConfigured, getPlayerName, setPlayerName,
  fetchLeaderboard, fetchGlobalTop, submitLeaderboardScore,
} from './core/leaderboard.js';
import { haptics } from './core/haptics.js';
import { STATIONS } from './data/songs.js';
import { KTapLobby } from './lobby/lobby.js';
import { SongMode } from './song/song.js';
import { mountKTapUI } from './ui/ktap-ui.bundle.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#gl');
const bootEl = $('#boot');
const bootFill = $('#boot-fill');
const bootMsg = $('#boot-msg');
const uiRoot = $('#ktap-ui-root');

const R = createRenderer(canvas);
const audio = new KAudio();
const lobbySound = new LobbySoundscape(audio);

const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;inset:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);pointer-events:none;visibility:hidden;';
document.body.appendChild(safeProbe);
const getSafe = () => {
  const cs = getComputedStyle(safeProbe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
};

let ui = null;
const songMode = new SongMode({
  renderer: R.renderer,
  audio,
  safe: getSafe,
  onUiPatch: (p) => ui?.patch(p),
});
const lobby = new KTapLobby({ R, audio });

let mode = 'lobby';
let difficulty = 'normal';
let starting = false;

const SHORT_MODE_KEY = 'ktap_short_mode_v1';
let shortMode = (() => {
  try { return localStorage.getItem(SHORT_MODE_KEY) === '1'; } catch { return false; }
})();

const AUDIO_OFFSET_KEY = 'ktap_audio_offset_ms_v1';
let audioOffsetMs = (() => {
  try { return audio.setUserOffsetMs(parseInt(localStorage.getItem(AUDIO_OFFSET_KEY) || '0', 10) || 0); } catch { return 0; }
})();

async function refreshHomeBoard(force = false) {
  const data = await fetchGlobalTop(25, force);
  ui?.patch({
    homeBoard: {
      loading: false,
      rows: data.rows || [],
    },
  });
}

let stageBoardReqSeq = 0;
async function refreshStageBoard(stationId, force = false) {
  if (!stationId) return;
  const seq = ++stageBoardReqSeq;
  const cur = ui?.get().stageBoard;
  if (!cur || cur.stationId !== stationId) {
    ui?.patch({ stageBoard: { stationId, loading: true, rows: [] } });
  }
  const data = await fetchLeaderboard(stationId, 'all', { force, limit: 15 });
  if (seq !== stageBoardReqSeq) return;
  ui?.patch({
    stageBoard: {
      stationId,
      loading: false,
      rows: data.rows || [],
    },
  });
}

async function refreshLeaderboard(stationId, diffKey, force = false) {
  const stId = stationId || 'all';
  const dk = diffKey || (stId === 'all' ? 'all' : difficulty);
  ui?.patch({
    leaderboard: {
      open: true,
      stationId: stId,
      diffKey: dk,
      loading: true,
      configured: isLeaderboardConfigured(),
      tableMissing: false,
      rows: ui?.get().leaderboard?.rows || [],
      localBest: stId !== 'all' && dk !== 'all' ? getBestScore(stId, dk) : null,
      error: null,
    },
  });
  const data = await fetchLeaderboard(stId, dk, { force });
  // Only apply if modal is still open on the same board
  const cur = ui?.get().leaderboard;
  if (cur?.open && cur.stationId === stId && cur.diffKey === dk) {
    ui?.patch({
      leaderboard: {
        open: true,
        stationId: stId,
        diffKey: dk,
        loading: false,
        configured: data.configured,
        tableMissing: Boolean(data.tableMissing),
        rows: data.rows,
        localBest: data.localBest,
        error: data.error,
      },
    });
  }
}

// First-load Add-to-Home-Screen (A2HS) detection (hidden when already installed as PWA or previously dismissed)
const A2HS_KEY = 'ktap_a2hs_dismissed_v1';
const isStandalone = () => Boolean(
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true,
);
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.userAgent));
let deferredInstallPrompt = null;

function shouldShowA2HS() {
  if (isStandalone()) return false;
  try { if (localStorage.getItem(A2HS_KEY) === '1') return false; } catch {}
  return true;
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (shouldShowA2HS() && mode === 'lobby') {
    ui?.patch({ a2hs: { open: true, ios: isIOS, canInstall: true } });
  }
});
window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  try { localStorage.setItem(A2HS_KEY, '1'); } catch {}
  ui?.patch({ a2hs: { open: false, ios: isIOS, canInstall: false } });
});

function syncLobbyUI() {
  const stop = lobby.currentStop;
  if (!stop) return;
  const st = stop.station || null;
  document.documentElement.style.setProperty('--accent', st ? st.accent : '#ff4fd8');
  document.documentElement.style.setProperty('--accent2', st ? st.accent2 : '#38e6ff');
  ui?.patch({
    mode,
    stopId: stop.id,
    stopIdx: lobby.targetIdx,
    stopCount: lobby.stops.length,
    station: st,
    difficulty,
    shortMode,
    bestScore: st && !st.comingSoon ? getBestScore(st.id, shortMode ? `${difficulty}_short` : difficulty) : null,
    lobbyMuted: lobbySound.muted,
  });
  if (st && !st.comingSoon) refreshStageBoard(st.id);
}

function wakeLobbyAudio() {
  audio.unlock();
  if (mode === 'lobby' && !starting) lobbySound.ensureStarted();
}

function goStop(idxOrId) {
  wakeLobbyAudio();
  const prevIdx = lobby.targetIdx;
  if (typeof idxOrId === 'string') lobby.goToId(idxOrId);
  else lobby.goTo(idxOrId);
  if (lobby.targetIdx !== prevIdx) haptics.ui();
  syncLobbyUI();
}

async function launchSong(station, { watch = false } = {}) {
  if (starting || !station || station.comingSoon || !station.song) return;
  starting = true;
  lobbySound.setActive(false);
  audio.unlock();
  songMode.primeVideo(station);
  audio.blip(watch ? 1040 : 1180, 0.08, 0.06);
  ui?.patch({ loading: true, loadingAction: watch ? 'watch' : 'play' });
  try {
    const quick = new URLSearchParams(location.search).has('quick');
    await songMode.prepare(station, { difficulty, quick, shortMode, watch });
    mode = 'song';
    lobbySound.setActive(false);
    await songMode.start();
  } catch (err) {
    console.error('[K-Tap] Failed to start song:', err);
    lobbySound.setActive(true);
  } finally {
    ui?.patch({ loading: false, loadingAction: null });
    starting = false;
  }
}

// First-load Stage Name + Add-to-Home-Screen sequencing (never overlap!)
const NAME_SKIP_KEY = 'ktap_name_prompt_seen_v1';
function shouldShowNamePrompt() {
  if (getPlayerName()) return false;
  try { if (sessionStorage.getItem(NAME_SKIP_KEY) === '1') return false; } catch {}
  return true;
}

function maybeShowA2HS(delayMs = 550) {
  if (!shouldShowA2HS()) return;
  setTimeout(() => {
    if (mode === 'lobby' && !ui?.get().namePromptOpen && shouldShowA2HS()) {
      ui?.patch({ a2hs: { open: true, ios: isIOS, canInstall: Boolean(deferredInstallPrompt) } });
    }
  }, delayMs);
}

async function autoSubmitResults(results) {
  const name = getPlayerName();
  if (!name || !results || results.shortMode || !isLeaderboardConfigured() || results.score <= 0) return;
  ui?.patch({ submitState: { status: 'submitting', error: null } });
  const out = await submitLeaderboardScore({
    stationId: results.stationId,
    diffKey: results.diffKey,
    playerName: name,
    score: results.score,
    acc: results.acc,
    grade: results.grade,
    maxCombo: results.maxCombo,
    fullCombo: results.fullCombo,
  });
  if (out.ok) {
    ui?.patch({ submitState: { status: 'submitted', error: null } });
    refreshHomeBoard(true);
    if (results.stationId) refreshStageBoard(results.stationId, true);
  } else {
    ui?.patch({ submitState: { status: 'error', error: out.error || null } });
  }
}

songMode.onScoreSaved = (_saved, results) => {
  syncLobbyUI();
  if (results) autoSubmitResults(results);
};
songMode.onExit = () => {
  mode = 'lobby';
  lobbySound.setActive(true);
  syncLobbyUI();
  refreshHomeBoard(true);
  const st = lobby.currentStop?.station;
  if (st && !st.comingSoon) refreshStageBoard(st.id, true);
};

// Mount Genuine Glisse@1.0.1 React UI directly over <canvas id="gl" data-glisse-backdrop>
ui = mountKTapUI(
  uiRoot,
  {
    mode: 'lobby',
    stopId: 'home',
    stopIdx: 2,
    stopCount: 13,
    station: null,
    difficulty: 'normal',
    shortMode,
    bestScore: null,
    lobbyMuted: false,
    a2hs: { open: false, ios: isIOS, canInstall: false },
    playerName: getPlayerName(),
    namePromptOpen: false,
    audioOffsetMs,
    sbConfigured: isLeaderboardConfigured(),
    submitState: { status: 'idle', error: null },
    homeBoard: { loading: true, rows: [] },
    stageBoard: { stationId: null, loading: false, rows: [] },
    leaderboard: { open: false, stationId: 'all', diffKey: 'all', loading: false, configured: isLeaderboardConfigured(), tableMissing: false, rows: [], localBest: null, error: null },
    loading: false,
    loadingAction: null,
    watchMode: false,
    watchDuration: 0,
    paused: false,
    finished: false,
    fever: false,
    hyper: false,
    songMeta: { title: '', artist: '' },
    results: null,
  },
  {
    selectStop(id) {
      audio.blip(940, 0.045, 0.04);
      goStop(id);
    },
    stepStop(delta) {
      audio.blip(delta > 0 ? 920 : 820, 0.04, 0.04);
      goStop(lobby.targetIdx + delta);
    },
    setDifficulty(d) {
      wakeLobbyAudio();
      haptics.ui();
      audio.blip(1080, 0.04, 0.04);
      difficulty = d;
      syncLobbyUI();
      const lb = ui.get().leaderboard;
      if (lb?.open && lb.stationId) refreshLeaderboard(lb.stationId, d);
    },
    toggleShortMode() {
      wakeLobbyAudio();
      haptics.ui();
      shortMode = !shortMode;
      audio.blip(shortMode ? 1160 : 880, 0.045, 0.04);
      try { localStorage.setItem(SHORT_MODE_KEY, shortMode ? '1' : '0'); } catch {}
      syncLobbyUI();
    },
    openLeaderboard(stationId, diffKey) {
      wakeLobbyAudio();
      haptics.ui();
      audio.blip(1040, 0.045, 0.04);
      const stId = stationId || lobby.currentStop?.station?.id || 'all';
      const dk = diffKey || (stId === 'all' ? 'all' : difficulty);
      refreshLeaderboard(stId, dk, true);
    },
    closeLeaderboard() {
      haptics.ui();
      ui.patch({ leaderboard: { ...ui.get().leaderboard, open: false } });
    },
    setLeaderboardStation(stId) {
      haptics.ui();
      const lb = ui.get().leaderboard;
      refreshLeaderboard(stId, lb?.diffKey || 'all');
    },
    setLeaderboardDiff(dk) {
      haptics.ui();
      const lb = ui.get().leaderboard;
      refreshLeaderboard(lb?.stationId || 'all', dk);
    },
    openNamePrompt() {
      wakeLobbyAudio();
      haptics.ui();
      ui.patch({ namePromptOpen: true, a2hs: { ...ui.get().a2hs, open: false } });
    },
    saveStageName(name) {
      wakeLobbyAudio();
      haptics.ui();
      const clean = setPlayerName(name);
      if (!clean) return;
      audio.blip(1260, 0.055, 0.045);
      ui.patch({ playerName: clean, namePromptOpen: false });
      maybeShowA2HS(450);
    },
    skipStageName() {
      haptics.ui();
      try { sessionStorage.setItem(NAME_SKIP_KEY, '1'); } catch {}
      ui.patch({ namePromptOpen: false });
      maybeShowA2HS(450);
    },
    setAudioOffset(ms) {
      audioOffsetMs = audio.setUserOffsetMs(ms);
      try { localStorage.setItem(AUDIO_OFFSET_KEY, String(audioOffsetMs)); } catch {}
      ui.patch({ audioOffsetMs });
    },
    setPlayerName(name) {
      const clean = setPlayerName(name);
      ui.patch({ playerName: clean });
    },
    async submitScore(nameInput) {
      haptics.ui();
      const res = ui.get().results;
      if (!res) return;
      const clean = setPlayerName(nameInput ?? ui.get().playerName);
      ui.patch({ playerName: clean, submitState: { status: 'submitting', error: null } });
      const out = await submitLeaderboardScore({
        stationId: res.stationId,
        diffKey: res.diffKey,
        playerName: clean,
        score: res.score,
        acc: res.acc,
        grade: res.grade,
        maxCombo: res.maxCombo,
        fullCombo: res.fullCombo,
      });
      if (out.ok) {
        audio.blip(1420, 0.06, 0.04);
        ui.patch({ submitState: { status: 'submitted', error: null } });
        refreshHomeBoard(true);
      } else {
        ui.patch({ submitState: { status: 'error', error: out.error || 'Failed to submit' } });
      }
    },
    dismissA2HS() {
      haptics.ui();
      try { localStorage.setItem(A2HS_KEY, '1'); } catch {}
      ui.patch({ a2hs: { open: false, ios: isIOS, canInstall: false } });
    },
    async installA2HS() {
      haptics.ui();
      if (deferredInstallPrompt) {
        try {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
        } catch {}
        deferredInstallPrompt = null;
      }
      try { localStorage.setItem(A2HS_KEY, '1'); } catch {}
      ui.patch({ a2hs: { open: false, ios: isIOS, canInstall: false } });
    },
    toggleLobbyMute() {
      audio.unlock();
      haptics.ui();
      if (!lobbySound.started) {
        lobbySound.ensureStarted();
        lobbySound.setMuted(false);
      } else {
        lobbySound.toggleMute();
      }
      audio.blip(lobbySound.muted ? 640 : 1040, 0.04, 0.035);
      ui.patch({ lobbyMuted: lobbySound.muted });
    },
    playSong() {
      ui.patch({ submitState: { status: 'idle', error: null } });
      launchSong(lobby.currentStop?.station, { watch: false });
    },
    watchSong() {
      ui.patch({ submitState: { status: 'idle', error: null } });
      launchSong(lobby.currentStop?.station, { watch: true });
    },
    switchToPlay() {
      const st = songMode.station || lobby.currentStop?.station;
      if (!st) return;
      audio.blip(1180, 0.05, 0.045);
      songMode.exit();
      ui.patch({ submitState: { status: 'idle', error: null } });
      launchSong(st, { watch: false });
    },
    toggleWatchPlay() {
      if (songMode.finished) {
        songMode.restart();
      } else if (songMode.paused) {
        songMode.resume();
      } else {
        songMode.pause();
      }
    },
    setScrubbing(v) {
      songMode.setScrubbing(v);
    },
    seekSong(sec) {
      songMode.seek(sec);
    },
    pauseSong() {
      audio.blip(1150, 0.04, 0.04);
      songMode.pause();
    },
    resumeSong() {
      audio.blip(1200, 0.04, 0.04);
      songMode.resume();
    },
    restartSong() {
      audio.blip(1200, 0.04, 0.04);
      ui.patch({ submitState: { status: 'idle', error: null } });
      songMode.restart();
    },
    exitSong() {
      audio.blip(900, 0.04, 0.04);
      songMode.exit();
    },
    registerHudRefs(refs) {
      songMode.setHudRefs(refs);
    },
  },
);

// ── Swipe Gesture Carousel (yields cleanly to Glisse TabBar & SegmentedControl drag lenses!)
let dragId = null;
let dragX0 = 0;
let dragT0 = 0;

addEventListener('pointerdown', (e) => {
  if (mode !== 'lobby') return;
  wakeLobbyAudio();
  if (e.target.closest('.home-lb-card, .lg-tab-bar, .lg-segmented, .lg-button, .lg-glass, button, input, form, [role="button"]')) return;
  dragId = e.pointerId;
  dragX0 = e.clientX;
  dragT0 = performance.now();
});

addEventListener('pointermove', (e) => {
  if (mode !== 'lobby') return;
  lobby.setTilt((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
  if (dragId === e.pointerId) {
    const dx = e.clientX - dragX0;
    lobby.setDrag(-dx / Math.max(180, innerWidth * 0.55));
  }
});

const endDrag = (e) => {
  if (dragId !== e.pointerId) return;
  const dx = e.clientX - dragX0;
  const dt = Math.max(1, performance.now() - dragT0);
  const vel = Math.abs(dx) / dt;
  dragId = null;
  lobby.setDrag(0);
  if (Math.abs(dx) > 46 || (Math.abs(dx) > 22 && vel > 0.35)) {
    goStop(lobby.targetIdx + (dx < 0 ? 1 : -1));
  }
};
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

addEventListener('keydown', (e) => {
  if (mode !== 'lobby') return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  wakeLobbyAudio();
  if (e.code === 'ArrowRight') goStop(lobby.targetIdx + 1);
  else if (e.code === 'ArrowLeft') goStop(lobby.targetIdx - 1);
  else if (e.code === 'Enter' || e.code === 'Space') {
    const st = lobby.currentStop?.station;
    if (st && !st.comingSoon) launchSong(st);
    else if (!st) goStop('lisa');
  }
});

// ── Boot & Main 60fps Loop
(async () => {
  try {
    await lobby.init((p, msg) => {
      bootFill.style.transform = `scaleX(${Math.max(0.08, p)})`;
      if (msg) bootMsg.textContent = msg;
    });
    syncLobbyUI();
    refreshHomeBoard();

    const qParams = new URLSearchParams(location.search);
    const playId = qParams.get('play');
    const watchId = qParams.get('watch');
    const autoId = playId || watchId;
    if (autoId) {
      const st = STATIONS.find((s) => s.id === autoId && !s.comingSoon);
      if (st) {
        const stopIdx = lobby.stops.findIndex((s) => s.id === st.id);
        if (stopIdx >= 0) lobby.snapTo(stopIdx);
        syncLobbyUI();
        await launchSong(st, { watch: Boolean(watchId && !playId) });
      }
    } else {
      // If browser permits autoplay, begin the ambient night-city soundscape immediately; otherwise starts on first touch!
      lobbySound.ensureStarted();
      // First-page onboarding: ask for Stage Name (saved to localStorage) first, then show Add-to-Home-Screen prompt!
      if (shouldShowNamePrompt() && !new URLSearchParams(location.search).has('stop')) {
        setTimeout(() => {
          if (mode === 'lobby' && shouldShowNamePrompt()) {
            ui?.patch({ namePromptOpen: true });
          }
        }, 420);
      } else {
        maybeShowA2HS(700);
      }
    }

    bootEl.classList.add('off');
    window.__ktap = { lobby, songMode, ui, goStop, launchSong, lobbySound };
    window.__ready = true;

    const clock = new THREE.Clock();
    let frames = 0, acc = 0, fps = 60;
    const tick = (now) => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (mode === 'song') {
        songMode.frame(dt, now);
      } else {
        lobby.frame(dt);
        lobbySound.setBoulevardX(lobby.curX);
      }
      frames++; acc += dt;
      if (acc >= 0.4) {
        fps = frames / acc;
        frames = 0; acc = 0;
        const i = R.renderer.info;
        window.__stats = {
          mode, stop: lobby.currentStop?.id, quality: QUALITY,
          calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, fps: +fps.toFixed(1),
        };
      }
    };
    R.renderer.setAnimationLoop(tick);
    // Thermal sleep: completely halt GPU rendering when tab/app is backgrounded or phone is locked!
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        R.renderer.setAnimationLoop(null);
      } else {
        clock.getDelta();
        R.renderer.setAnimationLoop(tick);
      }
    });
  } catch (e) {
    console.error('[K-Tap] Boot error:', e);
    bootMsg.textContent = 'BOOT ERROR: ' + (e?.message || e);
    window.__error = String(e?.stack || e);
  }
})();
