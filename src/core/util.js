// 小工具：toast、图标、DOM 快捷方式

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined) continue;
    node.append(c.nodeType ? c : document.createTextNode(c));
  }
  return node;
}

let toastTimer = null;
export function toast(msg, ms = 3200) {
  const t = $('#toast');
  if (!t) return;
  clearTimeout(toastTimer);
  t.textContent = msg;
  t.hidden = false;
  t.classList.remove('is-out');
  toastTimer = setTimeout(() => {
    t.classList.add('is-out');
    toastTimer = setTimeout(() => { t.hidden = true; }, 320);
  }, ms);
}

// 手绘感线条图标（stroke 由 CSS 控制）
export const ICONS = {
  umbrella: `<svg class="ic" viewBox="0 0 32 32"><path d="M16 5v22"/><path d="M5.5 17.5c1.6-6.2 5.4-9.3 10.5-9.3s8.9 3.1 10.5 9.3c-2.2-1.3-4.1-1-5.2.3-.9 1-1.9.8-2.7-.2-.9-1.1-1.7-1.1-2.6 0-.8 1-1.8 1.2-2.7.2-1.1-1.3-3-1.6-5.2-.3z"/><path d="M16 27.5c1 0 1.8.9 1.8 2"/></svg>`,
  berry: `<svg class="ic" viewBox="0 0 32 32"><circle cx="12.5" cy="19" r="5.2"/><circle cx="20" cy="17.5" r="4.6"/><circle cx="16.5" cy="23.5" r="4.2"/><path d="M16.4 12.2c.2-2.6 1.6-4.6 4-5.8-.4 2.6-1.8 4.5-4 5.8z"/><path d="M16.2 12.3c-1.6-1.4-2-3.2-1.3-5.3-1.8 1.6-2.3 3.5-1.3 5.3"/></svg>`,
  map: `<svg class="ic" viewBox="0 0 32 32"><path d="M5.5 8.5 12 6.2l8.5 2.8 6-2.3v17l-6 2.3-8.5-2.8-6.5 2.3z"/><path d="M12 6.2v17"/><path d="M20.5 9v17"/><path d="M15.2 13.2c1.4 0 2.4 1.1 2.4 2.4 0 1.7-2.4 3.6-2.4 3.6s-2.4-1.9-2.4-3.6c0-1.3 1-2.4 2.4-2.4z"/></svg>`,
  parcel: `<svg viewBox="0 0 24 24"><path d="M3.5 8.2 12 4.5l8.5 3.7v9.6L12 21.5 3.5 17.8z"/><path d="M3.5 8.2 12 12l8.5-3.8"/><path d="M12 12v9.5"/><path d="M7.8 6.3 16.2 10"/></svg>`,
  amber: `<svg viewBox="0 0 20 20"><path d="M10 2.5c2.6 2.2 4.6 4.6 4.6 7.1 0 2.7-2 4.7-4.6 4.7S5.4 12.3 5.4 9.6c0-2.5 2-4.9 4.6-7.1z"/></svg>`,
  hazelnut: `<svg viewBox="0 0 20 20"><path d="M10 2.6c3.6 2.1 5.6 5 5.6 8 0 3.3-2.5 5.6-5.6 5.6S4.4 13.9 4.4 10.6c0-3 2-5.9 5.6-8z"/><path d="M6.6 5.6c1 .4 2 .5 3.4.5s2.4-.1 3.4-.5"/></svg>`,
  bento: `<svg class="ic" viewBox="0 0 32 32"><rect x="5.5" y="10" width="21" height="14" rx="2.4"/><path d="M5.5 15h21"/><path d="M16 10v14"/><circle cx="10.8" cy="12.4" r=".9"/><circle cx="21.2" cy="12.4" r=".9"/></svg>`,
  scarf: `<svg class="ic" viewBox="0 0 32 32"><path d="M8 8c0 4 3.6 7 8 7s8-3 8-7"/><path d="M8 8c1.6 2.6 4.6 4 8 4s6.4-1.4 8-4"/><path d="M11.5 14.4c.8 4.6 1.2 8 1.2 12"/><path d="M20.5 14.4c-.8 4.6-1.2 8-1.2 12"/><path d="M12.2 22.4c1.6 1.4 3.4 2 4.8 2"/></svg>`,
  tent: `<svg class="ic" viewBox="0 0 32 32"><path d="M16 5 5.5 25h21z"/><path d="M16 5v20"/><path d="M11.5 25 16 15l4.5 10"/></svg>`,
  bowl: `<svg class="ic" viewBox="0 0 32 32"><path d="M6 15h20c0 6-4 10-10 10S6 21 6 15z"/><path d="M9 15c0-3 2.4-5 7-5"/><path d="M23 15c0-2-1.2-3.4-3-4.2"/></svg>`,
  lantern: `<svg class="ic" viewBox="0 0 32 32"><path d="M16 3.5v3"/><rect x="10" y="6.5" width="12" height="16" rx="3"/><path d="M10 12h12"/><path d="M10 17h12"/><path d="M16 22.5v4"/><path d="M13.5 26.5h5"/></svg>`,
  bag: `<svg class="ic" viewBox="0 0 32 32"><path d="M7 11.5h18l-1.6 15a2 2 0 0 1-2 1.8H10.6a2 2 0 0 1-2-1.8z"/><path d="M11.5 11.5V9a4.5 4.5 0 0 1 9 0v2.5"/></svg>`,
  desk: `<svg class="ic" viewBox="0 0 32 32"><path d="M4 13h24"/><path d="M6.5 13v14"/><path d="M25.5 13v14"/><path d="M6.5 19.5h19"/><rect x="11" y="7" width="10" height="6" rx="1.2"/></svg>`,
  home: `<svg class="ic" viewBox="0 0 24 24"><path d="M4 11 12 4l8 7"/><path d="M6.5 10.2V20h11v-9.8"/><path d="M10 20v-5.2h4V20"/></svg>`,
  yard: `<svg class="ic" viewBox="0 0 24 24"><path d="M4 19h16"/><path d="M7 19c0-4 1.6-7 5-7s5 3 5 7"/><path d="M12 12V6"/><path d="M12 6c-1.6-1-1.8-2.6-1.2-4"/><path d="M12 6c1.6-1 1.8-2.6 1.2-4"/></svg>`,
  shop: `<svg class="ic" viewBox="0 0 24 24"><path d="M4 8h16l-1 12H5z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M4 12h16"/></svg>`,
  mail: `<svg class="ic" viewBox="0 0 24 24"><path d="M3.5 10.5h17v8.2a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3z"/><path d="M3.5 10.5 12 4.2l8.5 6.3"/><path d="M8 14.2h8"/></svg>`
};

// 浮尘
export function spawnMotes(host, n = 9) {
  if (!host) return;
  host.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const m = document.createElement('span');
    m.className = 'mote';
    const size = 3 + Math.random() * 4;
    m.style.width = m.style.height = `${size}px`;
    m.style.left = `${6 + Math.random() * 88}%`;
    m.style.top = `${24 + Math.random() * 66}%`;
    m.style.animationDuration = `${11 + Math.random() * 13}s`;
    m.style.animationDelay = `${-Math.random() * 18}s`;
    host.append(m);
  }
}

// 从 id 推断物品分类
export function bucketOf(id = '') {
  if (id.startsWith('bento.')) return 'bento';
  if (id.startsWith('tool.')) return 'tool';
  if (id.startsWith('charm.')) return 'charm';
  if (id.startsWith('furn.')) return 'furniture';
  return null;
}

// 在内容表里查物品
export function findItem(content, id) {
  const b = bucketOf(id);
  if (!b) return null;
  return (content.items[b] || []).find(i => i.id === id) || null;
}
