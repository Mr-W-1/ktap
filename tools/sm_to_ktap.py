#!/usr/bin/env python3
"""
ArrowVortex (.sm / .ssc) -> K-Tap Chart JSON Converter + Two-Thumb Ergonomics Linter.

Usage:
  python3 tools/sm_to_ktap.py path/to/song.sm assets/sound/straykids_this_and_that_chart.json

Features:
  - Parses #OFFSET, #BPMS (including mid-song BPM changes), #STOPS, and all 4-lane dance-single #NOTES blocks
  - Maps StepMania difficulties -> K-Tap ('easy', 'normal', 'hard', 'insane')
  - Converts StepMania holds ('2' head -> '3' tail) to exact `dur` seconds
  - Automatically runs a Two-Thumb Ergonomics Check (flags any same-hand hold+tap conflict or <150ms release gap)
"""
import json, math, re, sys
from pathlib import Path

DIFF_MAP = {
    'beginner': 'easy',
    'easy': 'easy',
    'medium': 'normal',
    'hard': 'hard',
    'challenge': 'insane',
    'edit': 'insane',
}

def parse_kv_pairs(raw):
    pairs = []
    for item in raw.split(','):
        item = item.strip()
        if '=' not in item:
            continue
        k, v = item.split('=', 1)
        pairs.append((float(k.strip()), float(v.strip())))
    pairs.sort(key=lambda x: x[0])
    return pairs

def beat_to_time(beat, offset, bpms, stops):
    # StepMania convention: time at beat 0 = -offset
    t = -offset
    cur_b = 0.0
    cur_bpm = bpms[0][1] if bpms else 120.0
    for b_chg, next_bpm in bpms[1:]:
        if beat <= b_chg:
            break
        t += (b_chg - cur_b) * (60.0 / cur_bpm)
        cur_b = b_chg
        cur_bpm = next_bpm
    t += (beat - cur_b) * (60.0 / cur_bpm)
    for sb, sdur in stops:
        if sb < beat - 1e-6:
            t += sdur
    return round(t, 4)

def parse_sm(text):
    # Strip // comments
    text = re.sub(r'//.*', '', text)
    def tag(name, default=''):
        m = re.search(rf'#{name}:([^;]*);', text, re.IGNORECASE | re.DOTALL)
        return m.group(1).strip() if m else default

    offset = float(tag('OFFSET', '0') or '0')
    bpms = parse_kv_pairs(tag('BPMS', '0.000=120.000'))
    stops = parse_kv_pairs(tag('STOPS', ''))
    primary_bpm = round(bpms[0][1], 2) if bpms else 120.0

    difficulties = {}
    for m in re.finditer(r'#NOTES:(.*?);', text, re.IGNORECASE | re.DOTALL):
        parts = [p.strip() for p in m.group(1).split(':')]
        if len(parts) < 6:
            continue
        chart_type, _desc, diff_name, _meter, _radar, note_data = parts[:6]
        if chart_type.lower() != 'dance-single':
            continue
        ktap_diff = DIFF_MAP.get(diff_name.lower(), 'normal')
        measures = [blk.strip() for blk in note_data.split(',')]

        cues = []
        open_holds = {}  # lane -> cue dict
        max_beat = 0.0

        for m_idx, blk in enumerate(measures):
            rows = [ln.strip() for ln in blk.splitlines() if ln.strip()]
            if not rows:
                continue
            n_rows = len(rows)
            for r_idx, row in enumerate(rows):
                if len(row) < 4:
                    continue
                beat = m_idx * 4.0 + (r_idx / n_rows) * 4.0
                max_beat = max(max_beat, beat)
                t = beat_to_time(beat, offset, bpms, stops)
                for lane in range(4):
                    ch = row[lane]
                    if ch == '1':
                        cues.append({'lane': lane, 'time': t})
                    elif ch in ('2', '4'):  # Hold or Roll start
                        cue = {'lane': lane, 'time': t, 'dur': 0.0}
                        cues.append(cue)
                        open_holds[lane] = cue
                    elif ch == '3' and lane in open_holds:
                        h = open_holds.pop(lane)
                        h['dur'] = round(max(0.0, t - h['time']), 4)

        # Clean up any zero-dur holds
        for c in cues:
            if 'dur' in c and c['dur'] <= 0.05:
                del c['dur']
        cues.sort(key=lambda c: (c['time'], c['lane']))
        difficulties[ktap_diff] = {'cues': cues, 'max_beat': max_beat}

    # Build steady beat pulse grid for visuals
    total_beats = int(math.ceil(max((d['max_beat'] for d in difficulties.values()), default=320))) + 4
    beats = []
    for b in range(total_beats):
        bt = beat_to_time(float(b), offset, bpms, stops)
        if bt >= 0.0:
            beats.append(bt)

    return primary_bpm, beats, difficulties

def lint_two_thumbs(diff_name, cues):
    warnings = []
    holds = [c for c in cues if c.get('dur', 0) > 0]
    for h in holds:
        h_hand = 'L' if h['lane'] < 2 else 'R'
        h_end = h['time'] + h['dur']
        for c in cues:
            if c is h:
                continue
            c_hand = 'L' if c['lane'] < 2 else 'R'
            if c_hand != h_hand:
                continue
            if h['time'] - 0.01 <= c['time'] <= h_end + 0.14:
                kind = 'SIMULTANEOUS SAME-HAND HOLD+TAP' if c['time'] <= h_end else 'TIGHT RELEASE GAP (<140ms)'
                warnings.append(f"  [{diff_name}] {kind} at {c['time']:.2f}s (hold {h_hand} lane {h['lane']} {h['time']:.2f}s..{h_end:.2f}s vs lane {c['lane']})")
    return warnings

def main():
    if len(sys.argv) < 3:
        print("Usage: python3 tools/sm_to_ktap.py <input.sm> <output_chart.json>")
        sys.exit(1)
    src = Path(sys.argv[1])
    dst = Path(sys.argv[2])
    bpm, beats, diffs = parse_sm(src.read_text(encoding='utf-8', errors='replace'))
    if not diffs:
        print("Error: No dance-single #NOTES found in", src)
        sys.exit(1)

    default_diff = 'normal' if 'normal' in diffs else next(iter(diffs))
    out = {
        'bpm': bpm,
        'first_beat': beats[0] if beats else 0.0,
        'beats': beats,
        'cues': diffs[default_diff]['cues'],
        'difficulties': {k: {'cues': v['cues']} for k, v in diffs.items()},
    }
    dst.write_text(json.dumps(out), encoding='utf-8')
    print(f"Converted {src.name} -> {dst} (BPM {bpm}, {len(beats)} beats)")
    for k, v in diffs.items():
        h_cnt = sum(1 for c in v['cues'] if c.get('dur', 0) > 0)
        print(f"  {k:6s}: {len(v['cues']):4d} notes ({h_cnt} holds)")
        warns = lint_two_thumbs(k, v['cues'])
        for w in warns[:8]:
            print(w)
        if len(warns) > 8:
            print(f"  ... and {len(warns) - 8} more ergonomics warnings on {k}")

if __name__ == '__main__':
    main()
