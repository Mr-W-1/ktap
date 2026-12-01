// K-Tap song + station catalogue. Paths resolve cleanly relative to ./data/songs.js at repo root.
const u = (p) => new URL(p, import.meta.url).href;

export const LANE_COLORS = ['#ff4fd8', '#a65bff', '#4f7dff', '#38e6ff'];

export const STATIONS = [
  {
    id: 'straykids',
    artist: 'STRAY KIDS',
    city: 'SYDNEY',
    cityLocal: '시드니',
    title: 'THIS & THAT',
    scene: 'sydney',
    accent: '#ff3355',
    accent2: '#38b6ff',
    song: {
      audio: u('../assets/sound/straykids_this_and_that.mp3'),
      chart: u('../assets/sound/straykids_this_and_that_chart.json'),
      end: 190.5,
      quickEnd: 24.0,
      bgImage: u('../assets/scenes/straykids_sydney_real.jpg'),
      bgVideo: [],
      bgVideoCandidates: [u('../assets/video/straykids_concert_1080p.mp4')],
      focusX: 0.5,
      focusY: 0.44,
    },
  },
  {
    id: 'lisa',
    artist: 'LISA',
    city: 'BANGKOK',
    cityLocal: 'กรุงเทพฯ',
    title: 'DIVA',
    scene: 'bangkok',
    accent: '#ffb547',
    accent2: '#ff4fd8',
    song: {
      audio: u('../assets/sound/diva.mp3'),
      chart: u('../assets/sound/diva_chart.json'),
      end: 184.5,
      quickEnd: 21.16,
      bgImage: u('../assets/scenes/lisa_bangkok_real.jpg'),
      bgVideo: [],
      bgVideoCandidates: [u('../assets/video/lisa_concert_1080p.mp4')],
      focusX: 0.5,
      focusY: 0.44,
    },
  },
  {
    id: 'jennie',
    artist: 'JENNIE',
    city: 'GANGNAM',
    cityLocal: '강남',
    title: 'like JENNIE',
    scene: 'gangnam',
    accent: '#ff4fd8',
    accent2: '#38e6ff',
    song: {
      audio: u('../assets/sound/like_jennie.mp3'),
      chart: u('../assets/sound/like_jennie_chart.json'),
      end: 180.5,
      quickEnd: 24.0,
      bgImage: u('../assets/proto/jennie_portrait_v10.jpg'),
      bgVideo: [
        u('../assets/video/jennie_concert_1080p.mp4'),
        u('../assets/video/jennie_concert_web.mp4'),
      ],
      bgVideoCandidates: [
        u('../assets/video/jennie_mobile_1080x2340_60fps_ios_hevc.mp4'),
        u('../assets/video/jennie_concert_1080p.mp4'),
        u('../assets/video/jennie_concert_web.mp4'),
      ],
      focusX: 0.5,
      focusY: 0.48,
    },
  },
];

export const DIFFICULTY = {
  easy:   { label: 'EASY',   good: 0.20,  perfect: 0.10,  lead: 2.05 },
  normal: { label: 'NORMAL', good: 0.16,  perfect: 0.075, lead: 1.65 },
  hard:   { label: 'HARD',   good: 0.12,  perfect: 0.055, lead: 1.30 },
  insane: { label: 'INSANE', good: 0.095, perfect: 0.044, lead: 1.05 },
};
