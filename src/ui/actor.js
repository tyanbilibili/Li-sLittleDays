// 小栗动作：位置 × 姿态 × 事件
// 表现层状态机：IDLE/WALK/ACT/REACT，不进 store
import { $ } from '../core/util.js';

const POSES = {
  idle: 'art/character/kuri-idle.png',
  happy: 'art/character/kuri-happy.png',
  walk: 'art/character/kuri-walk.png',
  sit: 'art/character/kuri-sit.png',
  sleepy: 'art/character/kuri-sleepy.png',
  paint: 'art/character/kuri-paint.png',
  read: 'art/character/kuri-read.png',
  peek: 'art/character/kuri-peek.png'
};

const WALK_MS = 1150; // 与 CSS transition 时长一致

let cur = { x: 0, y: 0, pose: 'idle', facing: 'right' };
let walkTimer = null;
let reactTimer = null;

function sprite() { return $('#kuriSprite'); }
function root() { return $('#kuri'); }

function applyPose(pose) {
  const img = sprite();
  const want = POSES[pose] || POSES.idle;
  if (!img || img.getAttribute('src') === want) return;
  img.classList.add('is-swap');
  clearTimeout(img._swapT);
  img._swapT = setTimeout(() => {
    img.src = want;
    img.classList.remove('is-swap');
  }, 160);
}

function applyPlace(x, y, h, facing) {
  const k = root();
  if (!k) return;
  k.style.setProperty('--actor-x', `${x}%`);
  k.style.bottom = y + '%';
  if (h) {
    k.style.height = `${h}%`;
    // 侧躺是最宽的姿态；给换姿态与呼吸动画留出空间。
    k.style.setProperty('--actor-width-factor', String(h * 0.0113));
  }
  k.dataset.face = facing || cur.facing;
}

/** 立即落位（场景切换/初次渲染） */
export function placeAt(anchor, pose = 'idle') {
  clearTimeout(walkTimer);
  const k = root();
  if (!k) return;
  k.classList.remove('is-walking');
  cur = {
    x: anchor.x, y: anchor.y,
    pose: pose || 'idle',
    facing: anchor.facing || (anchor.x >= cur.x ? 'right' : 'left')
  };
  applyPlace(anchor.x, anchor.y, anchor.h, cur.facing);
  applyPose(cur.pose);
}

/** 走到锚点（beat 轮换/家具互动） */
export function moveTo(anchor, pose = 'idle') {
  const k = root();
  if (!k) return;
  const targetX = anchor.x;
  const facing = anchor.facing || (targetX >= cur.x ? 'right' : 'left');

  // 目标几乎相同 → 原地换姿态
  if (Math.abs(targetX - cur.x) < 1.5 && Math.abs(anchor.y - cur.y) < 1.5) {
    cur.pose = pose;
    cur.facing = facing;
    applyPlace(anchor.x, anchor.y, anchor.h, facing);
    applyPose(pose);
    return;
  }

  clearTimeout(walkTimer);
  cur.x = targetX;
  cur.y = anchor.y;
  cur.facing = facing;

  k.dataset.face = facing;
  k.classList.add('is-walking');
  applyPose('walk');
  applyPlace(anchor.x, anchor.y, anchor.h, facing);

  walkTimer = setTimeout(() => {
    k.classList.remove('is-walking');
    cur.pose = pose;
    applyPose(pose);
  }, WALK_MS + 30);
}

/** 瞬时换姿态（不移动） */
export function setPose(pose) {
  cur.pose = pose;
  applyPose(pose);
}

/** 玩家逗弄：happy 一下再回到原姿态 */
export function react() {
  const img = sprite();
  if (!img) return;
  clearTimeout(reactTimer);
  applyPose('happy');
  reactTimer = setTimeout(() => applyPose(cur.pose), 2600);
}

export function currentPose() { return cur.pose; }
export function isWalking() { return !!(root() && root().classList.contains('is-walking')); }
