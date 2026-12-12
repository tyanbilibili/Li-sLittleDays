// 生活剧本：分时段抽 beat，近期不重复，家具解锁新 beat
import { getState } from '../core/store.js';
import { seasonOf } from './season.js';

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

export function beatPose(beat) {
  return beat.motion || BEAT_POSE[beat.id] || { pose: 'idle', at: 'home:door', scene: 'home' };
}

function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0) / 2 ** 32;
}

// 同一时段切页或刷新不改写小栗正在做什么；换时段、换季或布置家具时才重新取样。
export function pickBeat(content, scene, date = new Date()) {
  const slot = currentSlot(date);
  const season = seasonOf(date).key;
  const { decor, traces } = getState();
  // 一篇读完后，在家中留一小段尾声；出门仍按出行状态展示。
  if (scene === 'home') {
    const latest = traces.find(t => t.type === 'story');
    if (latest?.readAt && new Date(latest.readAt).toDateString() === date.toDateString()
        && currentSlot(new Date(latest.readAt)) === slot) {
      const arc = content.storyArcs.find(a => a.id === latest.arcId);
      if (arc?.afterword && latest.chapter === arc.chapters.length) {
        return { id: `after-${arc.id}`, glimpse: arc.afterword, mood: 'idle', motion: arc.afterMotion };
      }
    }
  }
  const placed = new Set([...decor.home, ...decor.yard]);
  const pool = content.beats.filter(beat => {
    const need = beat.requiresFurniture || FURNITURE_BEATS[beat.id];
    return beatPose(beat).scene === scene && (!need || placed.has(need))
      && (!beat.slots || beat.slots.includes(slot)) && (!beat.seasons || beat.seasons.includes(season));
  });
  const weights = pool.map(beat => SLOT_BIAS[slot]?.[beat.id] ?? (beat.seasons ? 3 : beat.slots ? 2.5 : 1.5));
  const nightDate = new Date(date);
  if (date.getHours() < 6) nightDate.setDate(nightDate.getDate() - 1);
  const dateKey = `${nightDate.getFullYear()}-${nightDate.getMonth()}-${nightDate.getDate()}`;
  let r = hash(`${dateKey}:${slot}:${scene}`) * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool.at(-1);
}

export function awayLine() {
  return '小栗不在家。门口少了一双小脚印，桌上也少了一份便当。';
}
