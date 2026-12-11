// 院子：榛果收获（对齐旅行青蛙的三叶草收割）
import { $, toast } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';
import { renderPurse, setMood } from './stage.js';

let content = null;
let renderedLucky = new Map();

export function initYard(c) {
  content = c;
  document.addEventListener('app:render-nuts', renderNuts);
  document.addEventListener('app:harvest-all', harvestAll);
}

function isGrown() {
  const y = getState().yard;
  return Date.now() - y.grownAt >= content.yard.growMs;
}

function renderNuts() {
  const host = $('#nuts');
  if (!host || host.hidden) return;
  const s = getState();

  // 周期到了 → 重新生长
  if (s.yard.harvested.length >= content.yard.spots.length && isGrown()) {
    dispatch({ type: 'RESET_YARD', now: Date.now() });
    toast('院子里的榛果又熟了。');
  }

  const cur = getState();
  host.innerHTML = '';

  renderedLucky = new Map();
  content.yard.spots.forEach(([x, y], i) => {
    if (cur.yard.harvested.includes(i)) return;
    const lucky = Math.random() < 0.01;
    renderedLucky.set(i, lucky);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'nut' + (lucky ? ' is-lucky' : '');
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.animationDelay = (i * 0.035) + 's';
    el.innerHTML = '<div class="nut-dot"></div>';
    el.addEventListener('click', () => harvest(i, el, lucky));
    host.append(el);
  });
}

function harvest(spotId, el, lucky) {
  const amount = rand(content.yard.yieldMin, content.yard.yieldMax) + (lucky ? 3 : 0);
  dispatch({ type: 'HARVEST', spotId, amount });
  renderPurse();

  // 飞出的数字
  const gain = document.createElement('span');
  gain.className = 'nut-gain';
  gain.textContent = `+${amount}` + (lucky ? ' ✦' : '');
  el.append(gain);
  el.classList.add('is-gone');

  if (lucky) toast('捡到一颗四叶榛果。运气不错。');
  setTimeout(() => el.remove(), 340);
}

function harvestAll() {
  const s = getState();
  const left = content.yard.spots
    .map((_, i) => i)
    .filter(i => !s.yard.harvested.includes(i));

  if (!left.length) {
    if (isGrown()) {
      dispatch({ type: 'RESET_YARD', now: Date.now() });
      renderNuts();
      toast('新的榛果长出来了。');
    } else {
      toast('还没有新的榛果。要等一会儿。');
    }
    return;
  }

  // 逐个补收（保留飞出动画）
  let total = 0;
  left.forEach((i, n) => {
    setTimeout(() => {
      const el = $(`#nuts .nut:nth-child(${i + 1})`);
      const lucky = renderedLucky.get(i) || false;
      const amount = rand(content.yard.yieldMin, content.yard.yieldMax) + (lucky ? 3 : 0);
      total += amount;
      dispatch({ type: 'HARVEST', spotId: i, amount });
      renderPurse();
      if (el) {
        const gain = document.createElement('span');
        gain.className = 'nut-gain';
        gain.textContent = `+${amount}`;
        el.append(gain);
        el.classList.add('is-gone');
        setTimeout(() => el.remove(), 340);
      }
      if (n === left.length - 1) {
        toast(`收好了。一共 ${total} 颗榛果。`);
        setMood('happy');
      }
    }, n * 55);
  });
}

function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
