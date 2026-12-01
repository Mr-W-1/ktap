// K-Tap Tactile Haptics Engine:
// - Android / Chrome: tuned Web Vibration API patterns for Perfect, Great, Combos, Milestones, Fever & UI snaps.
// - iOS Safari 17.4+ / 18+ / 26: genuine Apple Taptic Engine light impact pulses via a hidden native
//   `<input type="checkbox" switch>` label toggle triggered cleanly inside gesture/hit callbacks!
// Safely rate-limited and zero-throw across all browsers.

const HAS_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const IS_IOS = typeof navigator !== 'undefined' && (
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.userAgent))
);

let iosLabel = null;
let lastPulse = 0;

function ensureIosSwitch() {
  if (iosLabel || typeof document === 'undefined' || !document.body) return iosLabel;
  try {
    const id = 'ktap-haptic-sw';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.setAttribute('switch', '');
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';

    const label = document.createElement('label');
    label.htmlFor = id;
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';

    document.body.appendChild(input);
    document.body.appendChild(label);
    iosLabel = label;
  } catch {}
  return iosLabel;
}

function iosTap() {
  const now = performance.now();
  if (now - lastPulse < 24) return;
  lastPulse = now;
  const lbl = ensureIosSwitch();
  if (lbl) {
    try { lbl.click(); } catch {}
  }
}

function pulse(pattern, iosPulses = 1) {
  if (HAS_VIBRATE) {
    try { navigator.vibrate(pattern); } catch {}
    return;
  }
  if (!IS_IOS) return;
  iosTap();
  for (let i = 1; i < iosPulses; i++) {
    setTimeout(iosTap, i * 62);
  }
}

export const haptics = {
  // Subtle tick when swiping to a new city stage or tapping UI controls
  ui() {
    pulse(7, 1);
  },
  // Crisp light pop on GREAT hit
  great() {
    pulse(9, 1);
  },
  // Snappy bright tap on PERFECT hit
  perfect() {
    pulse(13, 1);
  },
  // Double-tap celebration on every 10-combo streak (10, 20, 30...)
  combo() {
    pulse([12, 26, 18], 2);
  },
  // Big triple-pulse euphoria on 50-combo milestones & FEVER x2 ignition!
  milestone() {
    pulse([18, 28, 22, 28, 34], 3);
  },
  fever() {
    pulse([16, 22, 20, 22, 36], 3);
  },
  // Short dull bump on combo-breaking miss
  miss() {
    if (HAS_VIBRATE) {
      try { navigator.vibrate(24); } catch {}
    }
  },
};
