// 出行：目的地抽样、途中明信片、归来结算
// 全部是纯函数，吃 (content, state, now) → 产出

// 便当时长档 → 毫秒范围
// demo 用分钟级；生产配置见 content.journey.durations 的 prodHours
// 加 ?fast=1 可把时长压缩到秒级，方便快速体验完整闭环
const FAST = /[?&]fast=1/.test(location.search);
const TIME_SCALE = FAST ? 0.02 : 1;

function durationOf(content, durKey) {
  const d = content.journey.durations[durKey] || content.journey.durations.mid;
  return (d.minMs + Math.random() * (d.maxMs - d.minMs)) * TIME_SCALE;
}

// 按工具与权重抽目的地
export function pickDestination(content, packed) {
  const toolId = packed.tool;
  const list = content.journey.destinations.filter(d => !d.requiresTool || d.requiresTool === toolId);
  const pool = list.length ? list : content.journey.destinations;
  const total = pool.reduce((n, d) => n + (d.weight || 1), 0);
  let r = Math.random() * total;
  for (const d of pool) {
    r -= (d.weight || 1);
    if (r <= 0) return d;
  }
  return pool[pool.length - 1];
}

// 便当决定时长档
function durKeyFor(packed, dest) {
  const bento = packed.bento;
  if (!bento) return 'long';                 // 没带便当 → 去很久
  if (bento.startsWith('bento.scone') || bento.startsWith('bento.sandwich')) return 'short';
  if (bento.startsWith('bento.bagel')) return 'long';
  return dest.durKey === 'long' ? 'long' : 'mid';
}

export function makeJourney(content, pack, now) {
  const dest = pickDestination(content, pack);
  const durKey = durKeyFor(pack, dest);
  const dur = durationOf(content, durKey);
  return {
    destinationId: dest.id,
    destinationName: dest.name,
    departedAt: now,
    returnAt: now + dur,
    packed: { ...pack },
    postcardsSent: 0,
    maxPostcards: 2 + (pack.charm ? 1 : 0),
    pendingTraces: []
  };
}

// 途中：按经过的时间生成明信片（0～2 张）
export function tickJourney(content, j, now) {
  if (!j.active || now < j.departedAt) return [];
  const span = j.returnAt - j.departedAt;
  const progress = (now - j.departedAt) / span;
  const out = [];

  // 明信片均匀分布在 30%~90% 之间；护身符会多争取一张
  const count = Math.max(1, Math.min(j.maxPostcards || 2, 3));
  const step = 0.6 / count;
  const gates = Array.from({ length: count }, (_, i) => 0.3 + step * i + Math.random() * step * 0.5);
  for (let i = 0; i < count; i++) {
    if (j.postcardsSent + out.length === i && progress >= gates[i]) {
      out.push(makePostcard(content, j, now, i));
    }
  }
  return out;
}

function makePostcard(content, j, now, index) {
  const dest = content.journey.destinations.find(d => d.id === j.destinationId)
            || content.journey.destinations[0];
  const pool = dest.postcards[0];
  const text = pool.texts[Math.floor(Math.random() * pool.texts.length)];
  // 装备即叙事：带了某件道具就在文案后补一句（文案已提过就不再补）
  const packed = j.packed || {};
  const TAILS = {
    'tool.scarf': ['围巾', '\n围巾很暖和。'],
    'tool.lantern': ['灯', '\n提灯在夜里很亮。'],
    'tool.tent': ['帐篷', '\n帐篷搭好了，今晚睡在外面。'],
    'tool.bowl': ['碗', '\n木碗很好用。我坐在里面当小船。'],
    'tool.tent2': ['伙伴', '\n路上遇到了同路的伙伴。']
  };
  const tailDef = TAILS[packed.tool];
  const tail = tailDef && !text.includes(tailDef[0]) ? tailDef[1] : '';
  return {
    id: 'tr_' + now + '_' + index,
    type: 'postcard',
    art: pool.art,
    title: `从${dest.name}寄来的`,
    text: text + tail,
    from: '小栗',
    date: '刚刚',
    read: false
  };
}

// 归来：伴手礼 + 榛果 + 便签
export function settleJourney(content, j, now) {
  const dest = content.journey.destinations.find(d => d.id === j.destinationId)
            || content.journey.destinations[0];
  const charm = j.packed?.charm;
  const lucky = charm === 'charm.bell' || charm === 'charm.clover';

  // 伴手礼 1-3 件
  const n = 1 + Math.floor(Math.random() * (lucky ? 3 : 2));
  const souvenirs = [];
  for (let i = 0; i < n; i++) {
    const s = dest.souvenirs[Math.floor(Math.random() * dest.souvenirs.length)];
    if (!souvenirs.includes(s)) souvenirs.push(s);
  }

  // 榛果 10-30（幸运加成）
  const hazelnut = Math.round((10 + Math.random() * 20) * (lucky ? 1.4 : 1));

  // 一张「到家」便签（从内容表便签池抽取）
  const pools = content.journey.returnNotes || {};
  const pool = j.packed?.bento ? pools.withBento : pools.noBento;
  const noteText = pool && pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : (j.packed?.bento
        ? '回来了。有点累，但是很开心。\n……你准备的便当很好吃。'
        : '回来了。有点累。\n（它好像饿着肚子回来的。）');
  const note = {
    id: 'tr_' + now + '_back',
    type: 'note',
    title: '它回来了',
    text: noteText,
    from: '小栗',
    date: '刚刚',
    read: false
  };

  return { souvenirs, hazelnut, traces: [note] };
}
