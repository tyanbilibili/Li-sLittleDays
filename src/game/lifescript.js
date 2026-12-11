// 生活剧本：分时段抽 beat，近期不重复，家具解锁新 beat
import { getState } from '../core/store.js';

// 时段 → 允许的 beat 关键字（用 id 前缀/情绪做粗筛）
const SLOTS = [
  { key: 'morning',   hours: [6, 11] },
  { key: 'afternoon', hours: [11, 17] },
  { key: 'evening',   hours: [17, 22] },
  { key: 'night',     hours: [22, 6] }
];

export function currentSlot(d = new Date()) {
  const h = d.getHours();
  for (const s of SLOTS) {
    const [a, b] = s.hours;
    if (a < b ? (h >= a && h < b) : (h >= a || h < b)) return s.key;
  }
  return 'afternoon';
}

// 时段偏好：夜里更可能写信/打盹，白天更可能做饭/整理
const SLOT_BIAS = {
  morning:   { cook_soup: 3, read_book: 2, nap: 1, stare_window: 2, sort_stones: 1, write_letter: 1 },
  afternoon: { cook_soup: 2, read_book: 2, nap: 2, stare_window: 2, sort_stones: 3, write_letter: 1 },
  evening:   { cook_soup: 3, read_book: 2, nap: 1, stare_window: 2, sort_stones: 1, write_letter: 2 },
  night:     { cook_soup: 1, read_book: 2, nap: 3, stare_window: 2, sort_stones: 1, write_letter: 3 }
};

// 家具解锁的 beat（不在基线里，只有摆了才有）
const FURNITURE_BEATS = {
  paint: 'furn.easel',
  lamp_read: 'furn.stone_lamp',
  roll: 'furn.rug',
  bird: 'furn.birdhouse',
  moon: 'furn.moon_mirror',
  aurora: 'furn.aurora_lamp',
  star: 'furn.star_stone'
};

// beat → 小栗姿态 + 默认站位 + 所属场景
// at: furn.* 表示家具互动位，scene:anchor 表示场景锚点
const BEAT_POSE = {
  cook_soup:    { pose: 'idle',   at: 'home:door', scene: 'home' },
  read_book:    { pose: 'read',   at: 'home:step', scene: 'home' },
  write_letter: { pose: 'read',   at: 'home:door', scene: 'home' },
  sort_stones:  { pose: 'sit',    at: 'home:wall', scene: 'home' },
  nap:          { pose: 'sleepy', at: 'home:door', scene: 'home' },
  stare_window: { pose: 'idle',   at: 'home:mail', scene: 'home' },
  paint:        { pose: 'paint',  at: 'furn.easel', scene: 'yard' },
  lamp_read:    { pose: 'read',   at: 'furn.stone_lamp', scene: 'yard' },
  roll:         { pose: 'sleepy', at: 'furn.rug', scene: 'home' },
  bird:         { pose: 'peek',   at: 'furn.birdhouse', scene: 'yard' },
  moon:         { pose: 'sit',    at: 'furn.moon_mirror', scene: 'home' },
  aurora:       { pose: 'sit',    at: 'furn.aurora_lamp', scene: 'home' },
  star:         { pose: 'sit',    at: 'furn.star_stone', scene: 'yard' }
};

export function beatPose(beatId) {
  return BEAT_POSE[beatId] || { pose: 'idle', at: 'home:door', scene: 'home' };
}

export function furnitureBeatOf(beatId) {
  return FURNITURE_BEATS[beatId] || null;
}

function placedFurniture() {
  const s = getState();
  return [...(s.decor.home || []), ...(s.decor.yard || [])];
}

export function availableBeats(content, sceneKey) {
  const placed = placedFurniture();
  return content.beats.filter(b => {
    const need = FURNITURE_BEATS[b.id];
    if (need && !placed.includes(need)) return false;
    if (sceneKey && beatPose(b.id).scene !== sceneKey) return false;
    return true;
  });
}

// 抽一个 beat：分时段加权 + 避开最近 3 个 + 只取当前场景的
export function pickBeat(content, prevId, sceneKey) {
  const slot = currentSlot();
  const bias = SLOT_BIAS[slot] || {};
  const recent = (getState().life.recent || []).slice(0, 3);
  const pool = availableBeats(content, sceneKey).filter(b => b.id !== prevId);

  if (!pool.length) return content.beats.find(b => beatPose(b.id).scene === (sceneKey || 'home')) || content.beats[0];

  const weights = pool.map(b => {
    let w = bias[b.id] ?? 1.5;
    if (recent.includes(b.id)) w *= 0.15;      // 近期出现过 → 大幅降权
    return Math.max(w, 0.05);
  });

  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

// 出行时的一瞥文案
export function awayLine(j) {
  const name = j?.destinationName || '远方';
  const lines = [
    `它去${name}了。也不知道走到哪儿了。`,
    `它不在家。行李是它自己收拾的。`,
    `屋里空着。信箱里也许会有它寄来的东西。`,
    `它去${name}了。……路上小心。`
  ];
  return lines[Math.floor(Math.random() * lines.length)];
}
