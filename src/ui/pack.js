import { $, $$, el, ICONS, findItem } from '../core/util.js';
import { getState, dispatch, subscribe } from '../core/store.js';

let content;
let activeTab = 'bento';
const slots = {
  bento: { label: '便当', hint: '选一份吃的' },
  tool: { label: '道具', hint: '可能改变去处' },
  charm: { label: '护身符', hint: '可选的小心意' }
};

export function initPack(c) {
  content = c;
  $('#packTabs').addEventListener('click', e => {
    const button = e.target.closest('[data-pk]');
    if (button) { activeTab = button.dataset.pk; render(); }
  });
  $('#btnPackCancel').addEventListener('click', () => dispatch({ type: 'CANCEL_OUTING' }));
  document.addEventListener('app:render-pack', () => { activeTab = 'bento'; render(); });
  subscribe((_, action) => {
    if (!$('#sheetPack').hidden && ['DEPART', 'ARRIVE', 'SET_DESK', 'SCHEDULE_OUTING', 'CANCEL_OUTING'].includes(action.type)) render();
  });
}

function render() {
  const s = getState();
  const away = s.journey.active;
  const scheduled = Boolean(s.outing.departAt);
  $('#sheetPack .sheet-title').textContent = away ? '给下次出门留便当' : '给小栗留份便当';
  $('#sheetPack .sheet-sub').textContent = scheduled ? '便当已经留好了。你也可以在它出门前改主意。'
    : away ? '小栗还在路上。它回家歇过之后，会带上你留的便当。'
      : '给它挑一份吃的。等它想出门了，会自己带上。';
  $('#btnPackDone').textContent = scheduled ? '好了' : '留在桌上';
  $('#btnPackDone').disabled = !s.desk.bento;
  $('#btnPackCancel').hidden = !scheduled;
  $$('#packTabs [data-pk]').forEach(t => {
    t.classList.toggle('is-on', t.dataset.pk === activeTab);
    t.setAttribute('aria-pressed', String(t.dataset.pk === activeTab));
  });

  $('#packSlots').replaceChildren(...Object.entries(slots).map(([key, meta]) => {
    const item = findItem(content, s.desk[key] || '');
    return el('button', {
      class: `slot${item ? ' is-filled' : ''}`, type: 'button',
      'aria-label': item ? `取下${item.name}` : `选择${meta.label}`,
      onclick: () => {
        activeTab = key;
        if (item) dispatch({ type: 'SET_DESK', slot: key, itemId: null });
        else render();
      }
    }, el('div', { class: 'slot-kicker' }, meta.label),
    item ? el('div', { html: ICONS[item.icon] || ICONS.bag }) : el('div', { class: 'slot-empty' }, '＋'),
    el('div', { class: 'slot-name' }, item?.name || meta.hint));
  }));

  const owned = [...new Set(s.inventory[activeTab] || [])];
  const host = $('#packList');
  host.replaceChildren();
  if (!owned.length) {
    host.append(el('div', { class: 'item-empty' }, activeTab === 'bento'
      ? '便当用完了。可以去商店买些；院子的榛果不用花钱。' : '还没有这类东西。不带也可以出门。'));
  }
  for (const id of owned) {
    const item = findItem(content, id);
    if (!item) continue;
    const equipped = s.desk[activeTab] === id;
    const count = s.inventory[activeTab].filter(i => i === id).length;
    host.append(el('button', {
      class: `item${equipped ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(equipped),
      onclick: () => dispatch({ type: 'SET_DESK', slot: activeTab, itemId: equipped ? null : id })
    }, el('div', { class: 'item-ic', html: ICONS[item.icon] || ICONS.bag }),
    el('div', { class: 'item-b' }, el('div', { class: 'item-name' }, item.name + (count > 1 ? ` ×${count}` : '')),
      el('div', { class: 'item-desc' }, item.desc)), el('div', { class: 'item-badge' }, equipped ? '已选' : '选它')));
  }
}
