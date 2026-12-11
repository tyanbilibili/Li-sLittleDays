// 行囊：三槽准备（便当 / 道具 / 护身符）+ 桌子
import { $, $$, el, toast, ICONS, findItem } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';

let content = null;
let activeTab = 'bento';

const SLOT_META = {
  bento: { label: '便当', icon: 'bento', hint: '必须带，不然它不回来' },
  tool: { label: '道具', icon: 'bag', hint: '会影响去哪，也会出现在明信片里' },
  charm: { label: '护身符', icon: 'bag', hint: '提高幸运' }
};

export function initPack(c) {
  content = c;

  $('#packTabs').addEventListener('click', e => {
    const b = e.target.closest('.tab');
    if (!b) return;
    $$('#packTabs .tab').forEach(t => t.classList.toggle('is-on', t === b));
    activeTab = b.dataset.pk;
    renderList();
  });

  // 「准备好了」由 journey.js 监听（出发逻辑在那里）

  document.addEventListener('app:render-pack', render);
}

function render() {
  const away = getState().journey.active;
  $('#sheetPack .sheet-title').textContent = away ? '给下次出门备好东西' : '给它收拾行李';
  $('#sheetPack .sheet-sub').textContent = away
    ? '它还在路上。放在桌上的东西，它回家后会自己挑。'
    : '带点吃的吧。它去得远的时候，会用得上。';
  $('#btnPackDone').textContent = away ? '放在桌上' : '准备好了';
  renderSlots();
  renderList();
}

function renderSlots() {
  const host = $('#packSlots');
  host.innerHTML = '';
  const state = getState();
  const away = state.journey.active;
  const target = away ? state.desk : state.pack;

  for (const key of ['bento', 'tool', 'charm']) {
    const meta = SLOT_META[key];
    const id = target[key];
    const item = id ? findItem(content, id) : null;
    const slot = el('button', {
      class: 'slot' + (item ? ' is-filled' : ''),
      type: 'button',
      onclick: () => {
        if (!item) { activeTab = key; syncTabs(); renderList(); return; }
        if (!away && (key === 'bento' || (key === 'charm' && item.once))) {
          toast('放进行囊后就算送给它了。');
          return;
        }
        dispatch(away
          ? { type: 'SET_DESK', slot: key, itemId: null }
          : { type: 'PACK', slot: key, itemId: null });
        render();
      }
    },
      el('div', { class: 'slot-kicker' }, away ? `${meta.label} · 桌上` : meta.label),
      item
        ? el('div', { html: ICONS[item.icon] || ICONS.bag })
        : el('div', { class: 'slot-empty' }, '＋'),
      el('div', { class: 'slot-name' }, item ? item.name : meta.hint)
    );
    host.append(slot);
  }
}

function syncTabs() {
  $$('#packTabs .tab').forEach(t => t.classList.toggle('is-on', t.dataset.pk === activeTab));
}

function renderList() {
  const host = $('#packList');
  host.innerHTML = '';
  const s = getState();
  const owned = s.inventory[activeTab] || [];
  const target = s.journey.active ? s.desk : s.pack;

  if (!owned.length) {
    host.append(el('div', { class: 'item-empty' },
      activeTab === 'bento' ? '还没有便当。去商店买点吃的吧。' : '还没有这类东西。去商店看看。'));
    return;
  }

  for (const id of owned) {
    const item = findItem(content, id);
    if (!item) continue;
    const equipped = target[activeTab] === id;
    host.append(el('button', {
      class: 'item' + (equipped ? ' is-on' : ''),
      type: 'button',
      onclick: () => {
        if (s.journey.active) {
          dispatch({ type: 'SET_DESK', slot: activeTab, itemId: equipped ? null : id });
        } else {
          if (!equipped && s.pack[activeTab]) {
            toast('这个槽位已经放好东西了。先点它取出来。');
            return;
          }
          dispatch({ type: 'PACK', slot: activeTab, itemId: equipped ? null : id, once: item.once });
        }
        render();
      }
    },
      el('div', { class: 'item-ic', html: ICONS[item.icon] || ICONS.bag }),
      el('div', { class: 'item-b' },
        el('div', { class: 'item-name' }, item.name),
        el('div', { class: 'item-desc' }, item.desc)
      ),
      el('div', { class: 'item-badge' }, equipped ? '已放入' : '放入')
    ));
  }
}
