// 家具装潢：场景内物件渲染 + 布置面板
import { $, $$, el, toast, findItem } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

const VISITOR_ICONS = { bird: '🐦', squirrel: '🐿️', rabbit: '🐇' };

let content = null;
let area = 'yard';

const AREA_LABEL = { home: '家中', yard: '院子' };

export function initDecor(c) {
  content = c;

  setInterval(() => {
    const s = getState();
    const hasBirdhouse = (s.decor.yard || []).includes('furn.birdhouse');
    if (s.scene === 'yard' && hasBirdhouse && !s.visitor.active && Math.random() < .28) inviteVisitor();
  }, 12000);

  $('#decorTabs')?.addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (!b) return;
    $$('#decorTabs .tab').forEach(t => t.classList.toggle('is-on', t === b));
    area = b.dataset.area;
    renderList();
  });

  document.addEventListener('app:open-decor', e => {
    area = e.detail?.area || 'yard';
    $$('#decorTabs .tab').forEach(t => t.classList.toggle('is-on', t.dataset.area === area));
    renderList();
  });
}

export function furnitureOf(id) {
  return findItem(content, id);
}

/** 某场景已摆放的家具项 */
export function placedIn(sceneKey) {
  const placed = getState().decor[sceneKey] || [];
  return placed.map(id => findItem(content, id)).filter(Boolean);
}

/** 小栗互动锚点：家具的 interact 数据 */
export function interactAnchor(item) {
  if (!item || !item.interact) return null;
  return {
    x: item.interact.ax,
    y: item.interact.ay,
    h: item.interact.h,
    facing: item.interact.facing,
    pose: item.interact.pose
  };
}

// ── 场景内渲染 ──────────────────────────────
export function renderFurnitureSprites(sceneKey, opts = {}) {
  const back = $('#furnBack');
  const front = $('#furnFront');
  if (!back || !front) return;
  back.innerHTML = '';
  front.innerHTML = '';

  for (const item of placedIn(sceneKey)) {
    const f = item.frame;
    if (!f || !item.art) continue;
    const host = item.layer === 'front' ? front : back;
    const node = el('div', {
      class: 'furn-sprite' + (opts.placedId === item.id ? ' is-place' : ''),
      style: `left:${f.x}%; bottom:${f.y}%; width:${f.w}%`,
      title: item.name,
        onclick: () => {
        if (item.id === 'furn.birdhouse') {
          inviteVisitor();
          return;
        }
        toast(`「${item.name}」${item.desc}`);
      }
    }, el('img', { src: item.art, alt: item.name }));
    host.append(node);
  }
}

function inviteVisitor() {
  const s = getState();
  if (s.visitor.active) {
    toast('小客人还在等你。');
    return;
  }
  const visitors = content.visitors || [];
  if (!visitors.length) return;
  const visitor = visitors[Math.floor(Math.random() * visitors.length)];
  dispatch({ type: 'VISITOR_ARRIVE', visitor });
  renderVisitorInvite();
  toast(`${visitor.name}来鸟屋坐坐了。`);
}

export function renderVisitorInvite() {
  const invite = $('#visitorInvite');
  const visitor = getState().visitor?.active;
  if (!invite) return;
  invite.hidden = !visitor;
  if (!visitor) return;
  $('#visitorIcon').textContent = VISITOR_ICONS[visitor.icon] || '✦';
  $('#visitorTitle').textContent = `${visitor.name}来啦`;
  $('#visitorText').textContent = visitor.line;
}

export function openVisitorSheet() {
  if (!getState().visitor?.active) return;
  $('#scrim').hidden = false;
  $('#sheetVisitor').hidden = false;
  renderVisitorSheet();
}

function renderVisitorSheet() {
  const visitor = getState().visitor?.active;
  const host = $('#visitorFoodList');
  if (!visitor || !host) return;
  $('#visitorSheetTitle').textContent = `招待${visitor.name}`;
  $('#visitorSheetSub').textContent = visitor.preference || '从旅途中带回的东西里，挑一样送给它吧。';
  host.innerHTML = '';
  const souvenirs = getState().souvenirs || [];
  const unique = [...new Set(souvenirs)];
  if (!unique.length) {
    host.append(el('div', { class: 'item-empty' }, '手边没有旅途带回的东西。和它聊一会儿也很好。'));
    return;
  }
  unique.forEach(item => {
    host.append(el('button', {
      class: 'visitor-food', type: 'button', onclick: () => feedVisitor(item)
    },
      el('span', { class: 'visitor-food-mark' }, '✦'),
      el('span', {}, item),
      el('em', {}, `×${souvenirs.filter(s => s === item).length}`)
    ));
  });
}

function feedVisitor(item) {
  const visitor = getState().visitor.active;
  const liked = (visitor.likes || []).includes(item);
  dispatch({ type: 'FEED_VISITOR', item });
  $('#scrim').hidden = true;
  $('#sheetVisitor').hidden = true;
  renderVisitorInvite();
  toast(liked ? `${visitor.name}很喜欢。它留下一点心意。` : `${visitor.name}收下了。它朝你点点头。`);
}

// ── 布置面板 ────────────────────────────────
function renderList() {
  const host = $('#decorList');
  if (!host) return;
  host.innerHTML = '';
  const s = getState();
  const owned = s.inventory.furniture || [];
  const placed = s.decor[area] || [];

  if (!owned.length) {
    host.append(el('div', { class: 'item-empty' }, '还没有家具。去商店看看吧。'));
    return;
  }

  for (const id of owned) {
    const item = findItem(content, id);
    if (!item) continue;
    const fits = item.area === area;
    const isPlaced = placed.includes(id);
    const otherArea = item.area && item.area !== area;

    host.append(el('div', { class: 'item' + (isPlaced ? ' is-on' : '') + (otherArea ? ' is-locked' : '') },
      el('div', { class: 'item-ic item-ic-img' },
        el('img', { src: item.art, alt: item.name })),
      el('div', { class: 'item-b' },
        el('div', { class: 'item-name' }, item.name),
        el('div', { class: 'item-desc' }, otherArea
          ? `这个要放在${AREA_LABEL[item.area]}`
          : item.desc)
      ),
      fits
        ? el('button', {
            class: 'claim',
            type: 'button',
            onclick: () => {
              if (isPlaced) {
                dispatch({ type: 'REMOVE_FURNITURE', area, itemId: id });
                toast(`把「${item.name}」收起来了。`);
                renderFurnitureSprites(area);
              } else {
                dispatch({ type: 'PLACE_FURNITURE', area, itemId: id });
                toast(`把「${item.name}」放好了。`);
                renderFurnitureSprites(area, { placedId: id });
                document.dispatchEvent(new CustomEvent('app:furniture-placed', { detail: item }));
              }
              renderList();
            }
          }, isPlaced ? '收起' : '摆放')
        : el('div', { class: 'item-badge' }, '—')
    ));
  }
}
