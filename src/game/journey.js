// 出行：目的地抽样、途中明信片、归来结算
// 全部是纯函数，吃 (content, state, now) → 产出

const FAST = new URLSearchParams(location.search).get('fast') === '1';

export function departureDelay(content, first) {
  return FAST ? 2_000 : content.journey.departureDelayMs[first ? 'first' : 'later'];
}

function durationOf(content, durKey, first) {
  if (FAST) return 7_000;
  if (first) return content.journey.firstTrip.durationMs;
  const { minMs, maxMs } = content.journey.durations[durKey];
  return Math.round(minMs + Math.random() * (maxMs - minMs));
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
  if (!bento) return 'long';
  if (bento.startsWith('bento.scone') || bento.startsWith('bento.sandwich')) return 'short';
  if (bento.startsWith('bento.bagel')) return 'long';
  return dest.durKey === 'long' ? 'long' : 'mid';
}

export function makeJourney(content, pack, now, first = false) {
  const dest = (first && content.journey.destinations.find(d => d.id === content.journey.firstTrip.destinationId))
    || pickDestination(content, pack);
  const durKey = durKeyFor(pack, dest);
  const dur = durationOf(content, durKey, first);
  return {
    destinationId: dest.id,
    destinationName: dest.name,
    departedAt: now,
    returnAt: now + dur,
    packed: { ...pack },
    postcardsSent: 0,
    maxPostcards: 2 + (pack.charm ? 1 : 0),
    first
  };
}

// 以出发时间为基准，即使关页后才结算，明信片也保留原来的日期与顺序。
export function tickJourney(content, j, now, traces = []) {
  if (!j.active || now < j.departedAt) return [];
  const out = [];
  const count = Math.max(1, Math.min(j.maxPostcards || 2, 3));
  for (let i = j.postcardsSent; i < count; i++) {
    const sentAt = Math.round(j.departedAt + (j.returnAt - j.departedAt) * (0.3 + 0.6 * i / count));
    if (now < sentAt) break;
    out.push(makePostcard(content, j, sentAt, i, [...out].reverse().concat(j.pendingTraces || [], traces)));
  }
  return out;
}

function makePostcard(content, j, sentAt, index, traces) {
  const dest = content.journey.destinations.find(d => d.id === j.destinationId)
            || content.journey.destinations[0];
  const pool = dest.postcards[0];
  const seen = traces.filter(t => t.type === 'postcard' && t.destinationId === dest.id).map(t => t.sourceText);
  const text = j.first && index === 0 ? content.journey.firstTrip.postcardText : chooseWriting(pool.texts, seen);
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
    id: 'tr_' + j.departedAt + '_' + index,
    type: 'postcard',
    art: pool.art,
    destinationId: dest.id,
    sourceText: text,
    title: `从${dest.name}寄来的`,
    text: text + tail,
    from: '小栗',
    sentAt,
    read: false
  };
}

// 归来：伴手礼 + 榛果 + 便签
export function settleJourney(content, j, traces = []) {
  const dest = content.journey.destinations.find(d => d.id === j.destinationId)
            || content.journey.destinations[0];
  const charm = j.packed?.charm;
  const lucky = charm === 'charm.bell' || charm === 'charm.clover';

  // 伴手礼 1-3 件
  const n = 1 + Math.floor(Math.random() * (lucky ? 3 : 2));
  const firstGift = j.first ? content.journey.firstTrip.souvenir : null;
  const souvenirs = firstGift ? [firstGift] : [];
  const candidates = [...new Set(dest.souvenirs)].filter(item => item !== firstGift);
  while (souvenirs.length < n && candidates.length) {
    souvenirs.push(candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]);
  }

  // 榛果 10-30（幸运加成）
  const hazelnut = Math.round((10 + Math.random() * 20) * (lucky ? 1.4 : 1));

  // 一张「到家」便签（从内容表便签池抽取）
  const pools = content.journey.returnNotes || {};
  const pool = j.packed?.bento ? [...(dest.returnNotes || []), ...(pools.withBento || [])] : pools.noBento;
  const noteText = pool && pool.length
    ? chooseWriting(pool, traces.filter(t => t.type === 'note').map(t => t.text))
    : (j.packed?.bento
        ? '回来了。有点累，但是很开心。\n……你准备的便当很好吃。'
        : '回来了。有点累。\n（它好像饿着肚子回来的。）');
  const note = {
    id: 'tr_' + j.departedAt + '_back',
    type: 'note',
    title: '它回来了',
    text: noteText,
    from: '小栗',
    sentAt: j.returnAt,
    read: false
  };

  return { souvenirs, hazelnut, traces: [note] };
}

function chooseWriting(pool, seen) {
  const used = new Set(seen);
  const recent = new Set(seen.slice(0, 3));
  const unseen = pool.filter(text => !used.has(text));
  const fresh = unseen.length ? unseen : pool.filter(text => !recent.has(text));
  const options = fresh.length ? fresh : pool;
  return options[Math.floor(Math.random() * options.length)];
}
