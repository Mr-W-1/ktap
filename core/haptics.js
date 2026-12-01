// K-Tap Tactile Haptics Engine (iOS Safari Taptic Engine + Android Web Vibration API):
// On iOS Safari 17.4+ / 18+ / 26+, WebKit triggers genuine physical Apple Taptic Engine feedback when
// toggling an ON-SCREEN rendered `<input type="checkbox" switch>` via its `<label>.click()` synchronously
// inside a trusted user gesture (`pointerdown` / `touchstart` / `click`).
// Crucial WebKit rules honored here:
//   1) The switch MUST be inside the visible viewport (`bottom:0; left:0; opacity:0.004`, NOT off-screen or opacity:0).
//   2) Clicking the label stops propagation so it never re-enters game pointer listeners.
//   3) On Android/Chrome, uses crisp multi-pulse `navigator.vibrate(...)` patterns.

const HAS_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const IS_IOS = typeof navigator !== 'undefined' && (
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.userAgent))
);

let iosHost = null;
let iosLabel = null;
let lastPulse = 0;

function ensureIosSwitch() {
  if (iosLabel || typeof document === 'undefined' || !document.body) return iosLabel;
  try {
    const id = 'ktap-taptic-sw';
    const wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    // Keep inside visible viewport without `contain: strict` or `pointer-events: none` on the control itself
    // so iOS Safari 18+ WebKit includes the native switch in its Taptic paint tree.
    wrap.style.cssText =
      'position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;' +
      'opacity:0.01;z-index:0;';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('switch', '');
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.style.cssText = 'margin:0;';

    const label = document.createElement('label');
    label.htmlFor = id;
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'display:block;width:1px;height:1px;';

    // Ensure synthetic label.click() never bubbles to window listeners or shifts focus
    const stop = (e) => e.stopPropagation();
    label.addEventListener('click', stop);
    input.addEventListener('click', stop);
    input.addEventListener('change', stop);

    wrap.appendChild(input);
    wrap.appendChild(label);
    document.body.appendChild(wrap);
    iosHost = wrap;
    iosLabel = label;
  } catch {}
  return iosLabel;
}

// Pre-warm the DOM node as soon as body is ready so the very first tap fires synchronously!
if (typeof document !== 'undefined') {
  if (document.body) ensureIosSwitch();
  else document.addEventListener('DOMContentLoaded', ensureIosSwitch, { once: true });
}

function iosTap(minGapMs = 18) {
  const now = performance.now();
  if (now - lastPulse < minGapMs) return;
  lastPulse = now;
  const lbl = ensureIosSwitch();
  if (lbl) {
    try { lbl.click(); } catch {}
  }
}

function fire(vibratePattern, iosGapMs = 18) {
  if (HAS_VIBRATE) {
    try { navigator.vibrate(vibratePattern); } catch {}
    return;
  }
  if (IS_IOS) iosTap(iosGapMs);
}

export const haptics = {
  prime() {
    ensureIosSwitch();
  },
  ui() {
    fire(7, 30);
  },
  great() {
    fire(10, 18);
  },
  perfect() {
    fire(14, 18);
  },
  holdStart() {
    fire(16, 18);
  },
  holdTick() {
    // Rhythmic tactile hum tick while finger sustains a hold beam
    fire(6, 55);
  },
  holdClear() {
    fire([16, 22, 24], 18);
  },
  combo() {
    fire([12, 24, 18], 18);
  },
  milestone() {
    fire([18, 26, 22, 26, 34], 18);
  },
  fever() {
    fire([16, 22, 20, 22, 36], 18);
  },
  miss() {
    if (HAS_VIBRATE) {
      try { navigator.vibrate(24); } catch {}
    }
  },
};
