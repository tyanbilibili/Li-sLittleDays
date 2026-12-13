// 集中状态 — 只读快照 + 动作，不依赖任何业务模块
const KEY = 'kuri-days:demo';
const BACKUP_KEY = 'kuri-days:demo:backup';

export const initial = {
  schemaVersion: 5,
  scene: 'home',
  kuriMood: 'idle',
  currencies: { hazelnut: 300, amber: 6 },
  inventory: {
    bento: ['bento.quiche'],
    tool: [],
    charm: [],
    furniture: []
  },
  outing: { departAt: 0, completed: 0, legacyMail: false },
  desk: { bento: null, charm: null, tool: null },
  yard: {
    grownAt: 0,
    harvested: []
  },
  journey: {
    active: false,
    destinationId: null,
    destinationName: null,
    departedAt: 0,
    returnAt: 0,
    packed: { bento: null, tool: null, charm: null },
    postcardsSent: 0,
    maxPostcards: 2,
    pendingTraces: []          // 途中已生成、待投递的痕迹
  },
  decor: { home: [], yard: [] },
  life: { beatId: 'cook_soup', recent: [] },
  traces: [],                  // 已投递的痕迹（含出行带回的）
  souvenirs: [],
  tracesRead: [],
  memorySaved: [],
  memoryNotes: {},
  mailClaimed: [],
  giftsLeft: [],
  lastSaid: null,
  visitor: { active: null, history: [] }
};

let lastPrimary;
export let recoveredLocal = false;
let writingAllowed = true;
let state = load() || structuredClone(initial);
const listeners = new Set();

export function getState() { return state; }

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dispatch(action) {
  const next = reducer(state, action);
  if (next === state) return;
  state = next;
  save(state);
  listeners.forEach(fn => fn(state, action));
  return state;
}

function reducer(s, action) {
  switch (action.type) {
    case 'SET_SCENE':
      return { ...s, scene: action.scene };

    case 'SET_MOOD':
      return { ...s, kuriMood: action.mood };

    case 'HARVEST': {
      if (s.yard.harvested.includes(action.spotId)) return s;
      return {
        ...s,
        currencies: { ...s.currencies, hazelnut: s.currencies.hazelnut + action.amount },
        yard: { ...s.yard, harvested: [...s.yard.harvested, action.spotId] }
      };
    }

    case 'RESET_YARD':
      return { ...s, yard: { grownAt: action.now, harvested: [] } };

    case 'BUY': {
      const cur = action.cur || 'hazelnut';
      const price = action.price;
      if (s.currencies[cur] < price) return s;
      const bucket = action.bucket;                    // bento | tool | charm | furniture
      const owned = s.inventory[bucket] || [];
      // 永久品不重复购买
      if (bucket !== 'bento' && bucket !== 'charm' && owned.includes(action.itemId)) return s;
      return {
        ...s,
        currencies: { ...s.currencies, [cur]: s.currencies[cur] - price },
        inventory: { ...s.inventory, [bucket]: [...owned, action.itemId] }
      };
    }

    case 'SET_DESK': {
      const { slot, itemId } = action;
      if (!Object.hasOwn(s.desk, slot) || (itemId && !s.inventory[slot].includes(itemId))) return s;
      return {
        ...s,
        desk: { ...s.desk, [slot]: itemId },
        outing: slot === 'bento' && !itemId ? { ...s.outing, departAt: 0 } : s.outing
      };
    }

    case 'SCHEDULE_OUTING':
      return s.desk.bento && !s.outing.departAt
        ? { ...s, outing: { ...s.outing, departAt: action.departAt } } : s;

    case 'CANCEL_OUTING':
      return { ...s, outing: { ...s.outing, departAt: 0 } };

    case 'DEPART': {
      if (s.journey.active || !s.outing.departAt) return s;
      const { journey, consumeCharm } = action;
      const { bento, charm } = journey.packed;
      if (!bento || !s.inventory.bento.includes(bento)) return s;
      return {
        ...s,
        inventory: {
          ...s.inventory,
          bento: takeOne(s.inventory.bento, bento),
          charm: consumeCharm ? takeOne(s.inventory.charm, charm) : s.inventory.charm
        },
        desk: { ...initial.desk },
        outing: { ...s.outing, departAt: 0 },
        journey: { ...journey, active: true, pendingTraces: [] }
      };
    }

    case 'DELIVER_TRACES': {
      if (!s.journey.active) return s;
      return {
        ...s,
        traces: mergeTraces(s, action.traces),
        journey: {
          ...s.journey,
          postcardsSent: s.journey.postcardsSent + action.newCount,
          pendingTraces: []
        }
      };
    }

    case 'ARRIVE': {
      if (!s.journey.active) return s;
      const gained = action.hazelnut || 0;
      return {
        ...s,
        journey: {
          ...initial.journey,
          active: false
        },
        currencies: { ...s.currencies, hazelnut: s.currencies.hazelnut + gained },
        souvenirs: [...(action.souvenirs || []), ...s.souvenirs].slice(0, 120),
        outing: { ...s.outing, completed: s.outing.completed + 1 },
        traces: mergeTraces(s, action.traces || []),
        kuriMood: 'happy'
      };
    }

    case 'SET_BEAT':
      return {
        ...s,
        life: {
          beatId: action.beatId,
          recent: [action.beatId, ...(s.life.recent || [])].slice(0, 4)
        }
      };

    case 'PLACE_FURNITURE': {
      const area = action.area;              // home | yard
      const list = s.decor[area] || [];
      if (list.includes(action.itemId)) return s;
      return { ...s, decor: { ...s.decor, [area]: [...list, action.itemId] } };
    }

    case 'REMOVE_FURNITURE': {
      const area = action.area;
      return {
        ...s,
        decor: {
          ...s.decor,
          [area]: (s.decor[area] || []).filter(i => i !== action.itemId)
        }
      };
    }

    case 'VISITOR_ARRIVE':
      if (s.visitor.active) return s;
      return { ...s, visitor: { ...s.visitor, active: action.visitor } };

    case 'WELCOME_VISITOR': {
      const visitor = s.visitor.active;
      if (!visitor) return s;
      const cur = { ...s.currencies };
      if (visitor.reward?.hazelnut) cur.hazelnut += visitor.reward.hazelnut;
      if (visitor.reward?.amber) cur.amber += visitor.reward.amber;
      return {
        ...s,
        currencies: cur,
        visitor: {
          active: null,
          history: [{ ...visitor, welcomedAt: Date.now() }, ...s.visitor.history].slice(0, 30)
        }
      };
    }

    case 'FEED_VISITOR': {
      const visitor = s.visitor.active;
      const itemIndex = s.souvenirs.indexOf(action.item);
      if (!visitor || itemIndex < 0) return s;
      const liked = (visitor.likes || []).includes(action.item);
      const souvenirs = [...s.souvenirs];
      souvenirs.splice(itemIndex, 1);
      const cur = { ...s.currencies };
      const reward = liked ? visitor.reward : { hazelnut: 3 };
      if (reward?.hazelnut) cur.hazelnut += reward.hazelnut;
      if (reward?.amber) cur.amber += reward.amber;
      return {
        ...s,
        currencies: cur,
        souvenirs,
        visitor: {
          active: null,
          history: [{ ...visitor, offeredItem: action.item, liked, welcomedAt: Date.now() }, ...s.visitor.history].slice(0, 30)
        }
      };
    }

    case 'DISMISS_VISITOR': {
      const visitor = s.visitor.active;
      if (!visitor) return s;
      return {
        ...s,
        visitor: {
          active: null,
          history: [{ ...visitor, welcomedAt: Date.now() }, ...s.visitor.history].slice(0, 30)
        }
      };
    }

    case 'LEAVE_GIFT':
      return { ...s, giftsLeft: [...s.giftsLeft, action.id] };

    case 'SAY':
      return { ...s, lastSaid: action.text };

    case 'STORY_DELIVERED':
      return s.traces.some(trace => trace.id === action.trace.id) ? s
        : { ...s, traces: mergeTraces(s, [action.trace]) };

    case 'STORY_REPLY': {
      const trace = s.traces.find(trace => trace.id === action.id && trace.type === 'story');
      if (!trace || trace.reply !== undefined || ![0, 1].includes(action.choice)) return s;
      return { ...s, traces: s.traces.map(t => t.id === trace.id ? { ...t, reply: action.choice } : t) };
    }

    case 'MARK_READ': {
      if (s.tracesRead.includes(action.id)) return s;
      const isStory = s.traces.some(trace => trace.id === action.id && trace.type === 'story');
      return {
        ...s,
        tracesRead: [...s.tracesRead, action.id],
        traces: isStory ? s.traces.map(trace => trace.id === action.id ? { ...trace, readAt: Date.now() } : trace) : s.traces
      };
    }

    case 'SAVE_MEMORY_CARD':
      return s.memorySaved.includes(action.id) ? s
        : { ...s, memorySaved: [...s.memorySaved, action.id] };

    case 'SET_MEMORY_NOTE':
      return { ...s, memoryNotes: { ...s.memoryNotes, [action.id]: action.note } };

    case 'CLAIM_MAIL': {
      if (s.mailClaimed.includes(action.id)) return s;
      const cur = { ...s.currencies };
      const inv = {
        bento: [...s.inventory.bento],
        tool: [...s.inventory.tool],
        charm: [...s.inventory.charm],
        furniture: [...s.inventory.furniture]
      };
      for (const a of action.attachments || []) {
        if (a.kind === 'hazelnut') cur.hazelnut += a.amount;
        else if (a.kind === 'amber') cur.amber += a.amount;
        else if (a.kind === 'item') {
          const b = a.bucket || bucketOf(a.itemId);
          if (b && !inv[b].includes(a.itemId)) inv[b].push(a.itemId);
        }
      }
      return {
        ...s,
        currencies: cur,
        inventory: inv,
        mailClaimed: [...s.mailClaimed, action.id]
      };
    }

    default:
      return s;
  }
}

function bucketOf(itemId = '') {
  if (itemId.startsWith('bento.')) return 'bento';
  if (itemId.startsWith('tool.')) return 'tool';
  if (itemId.startsWith('charm.')) return 'charm';
  if (itemId.startsWith('furn.')) return 'furniture';
  return null;
}

function takeOne(items, id) {
  const index = items.indexOf(id);
  return index < 0 ? items : [...items.slice(0, index), ...items.slice(index + 1)];
}

function mergeTraces(s, incoming) {
  const saved = new Set(s.memorySaved);
  const seen = new Set();
  let ordinary = 0;
  return [...incoming, ...s.traces].filter(trace => {
    if (seen.has(trace.id)) return false;
    seen.add(trace.id);
    return trace.type === 'story' || saved.has(trace.id) || ordinary++ < 200;
  });
}

function load() {
  let primary, backup;
  try {
    primary = localStorage.getItem(KEY);
    lastPrimary = primary;
    backup = localStorage.getItem(BACKUP_KEY);
    recoveredLocal = !primary;
  } catch { return null; }
  for (const raw of [primary, backup]) {
    try {
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const restored = restore(parsed);
      if (restored) return restored;
    } catch { /* 继续尝试备份 */ }
    recoveredLocal = true;
  }
  return null;
}

function restore(parsed) {
    // 只拒绝来自未来版本的存档。旧版本缺少的新字段由默认值补齐，避免更新后丢失进度。
    if (typeof parsed.schemaVersion !== 'number' || parsed.schemaVersion > initial.schemaVersion) return null;
    const base = structuredClone(initial);
    const inventory = parsed.inventory || {};
    const pack = parsed.pack || {};
    const desk = parsed.desk || {};
    const journey = parsed.journey || {};
    const decor = parsed.decor || {};
    const legacy = parsed.schemaVersion < 5;
    const { pack: _legacyPack, ...saved } = parsed;
    const normalized = {
      ...base,
      ...saved,
        schemaVersion: initial.schemaVersion,
      // 嵌套对象逐层补默认值，旧存档缺字段时不会变成 undefined
      currencies: { ...base.currencies, ...(parsed.currencies || {}) },
      inventory: {
        bento: list(inventory.bento, base.inventory.bento),
        tool: list(inventory.tool, base.inventory.tool),
        charm: list(inventory.charm, base.inventory.charm),
        furniture: list(inventory.furniture, base.inventory.furniture)
      },
      desk: { ...base.desk, ...desk },
      outing: {
        ...base.outing,
        ...(legacy ? { legacyMail: true, completed: journey.active || list(parsed.traces).length ? 1 : 0 } : parsed.outing)
      },
      yard: { ...base.yard, ...(parsed.yard || {}) },
      journey: {
        ...base.journey,
        ...journey,
        packed: { ...base.journey.packed, ...(journey.packed || {}) },
        pendingTraces: list(journey.pendingTraces, base.journey.pendingTraces)
      },
      decor: {
        home: list(decor.home, base.decor.home),
        yard: list(decor.yard, base.decor.yard)
      },
      life: { ...base.life, ...(parsed.life || {}) },
      visitor: {
        ...base.visitor,
        ...(parsed.visitor || {}),
        history: Array.isArray(parsed.visitor?.history) ? parsed.visitor.history : [],
        active: parsed.visitor?.active || null
      },
      souvenirs: Array.isArray(parsed.souvenirs) ? parsed.souvenirs : [],
      traces: Array.isArray(parsed.traces) ? parsed.traces : [],
      tracesRead: Array.isArray(parsed.tracesRead) ? parsed.tracesRead : [],
      mailClaimed: Array.isArray(parsed.mailClaimed) ? parsed.mailClaimed : [],
      giftsLeft: Array.isArray(parsed.giftsLeft) ? parsed.giftsLeft : [],
      memorySaved: list(parsed.memorySaved, base.memorySaved),
      memoryNotes: parsed.memoryNotes || {}
    };
    if (legacy) {
      for (const slot of ['bento', 'tool', 'charm']) {
        const id = pack[slot];
        if (!id) continue;
        if (slot === 'bento' || ['charm.clover', 'charm.compass'].includes(id)) {
          normalized.inventory[slot] = [...normalized.inventory[slot], id];
        }
        if (normalized.inventory[slot].includes(id)) normalized.desk[slot] ??= id;
      }
    }
    if (normalized.journey.active) {
      const j = normalized.journey;
      if (!Number.isFinite(j.returnAt) || j.returnAt <= 0) j.active = false;
      else if (!Number.isFinite(j.departedAt) || j.departedAt <= 0 || j.departedAt >= j.returnAt) {
        // 旧版 DEPART 错用了 now 字段，旧旅程仍允许正常收尾。
        j.departedAt = Math.max(1, j.returnAt - 160_000);
      }
    }
    const outing = normalized.outing;
    if (!Number.isFinite(outing.departAt) || outing.departAt < 0) outing.departAt = 0;
    if (!Number.isSafeInteger(outing.completed) || outing.completed < 0) outing.completed = 0;
    return normalized;
}

function list(value, fallback = []) {
  return Array.isArray(value) ? value : fallback;
}

export function saveNow() { return save(state); }

function reportConflict() {
  writingAllowed = false;
  window.dispatchEvent(new Event('app:save-conflict'));
}

window.addEventListener('storage', event => {
  if ((event.key === KEY || event.key === null) && localStorage.getItem(KEY) !== lastPrimary) reportConflict();
});

export function importSave(raw) {
  const file = JSON.parse(raw);
  if (file?.game !== 'kuri-days' || file.format !== 1 || !file.state || typeof file.state !== 'object') {
    throw new Error('这不是《它的小日子》的存档文件。');
  }
  if (file.state.schemaVersion > initial.schemaVersion) throw new Error('这份存档来自更新的游戏版本。');
  const imported = restore(file.state);
  if (!imported || !validImport(imported)) throw new Error('这份存档不完整或已损坏。');
  if (!save(imported)) throw new Error('无法写入当前浏览器，原来的进度没有被替换。');
  state = imported;
  window.dispatchEvent(new Event('app:imported'));
}

function validImport(s) {
  const nonnegative = n => Number.isSafeInteger(n) && n >= 0;
  const shortText = v => typeof v === 'string' && v.length <= 2000;
  const art = v => typeof v === 'string' && /^art\/postcards\/[a-z0-9-]+\.webp$/.test(v);
  const textList = v => Array.isArray(v) && v.every(shortText);
  return ['home', 'yard'].includes(s.scene) && ['hazelnut', 'amber'].every(k => nonnegative(s.currencies[k]))
    && Object.values(s.inventory).every(textList) && Object.values(s.decor).every(textList)
    && Array.isArray(s.yard.harvested) && s.yard.harvested.every(nonnegative) && nonnegative(s.yard.grownAt)
    && Array.isArray(s.life.recent) && s.life.recent.every(shortText)
    && [s.souvenirs, s.tracesRead, s.memorySaved, s.mailClaimed, s.giftsLeft].every(textList)
    && [s.traces, s.journey.pendingTraces].every(list => list.every(t => t && shortText(t.id)
      && shortText(t.title) && shortText(t.text) && shortText(t.from)
      && (!Object.hasOwn(t, 'sentAt') || (nonnegative(t.sentAt) && t.sentAt <= 8.64e15))
      && (t.type === 'note' || (t.type === 'postcard' && art(t.art))
        || (t.type === 'story' && shortText(t.arcId) && nonnegative(t.chapter)
          && (!Object.hasOwn(t, 'echo') || shortText(t.echo))
          && (!Object.hasOwn(t, 'readAt') || (nonnegative(t.readAt) && t.readAt <= 8.64e15))
          && (!Object.hasOwn(t, 'reply') || [0, 1].includes(t.reply))))))
    && s.visitor.history.every(v => v && shortText(v.name))
    && (!s.visitor.active || shortText(s.visitor.active.id))
    && (!s.journey.active || (shortText(s.journey.destinationId) && shortText(s.journey.destinationName)
      && nonnegative(s.journey.postcardsSent)))
    && s.memoryNotes && typeof s.memoryNotes === 'object' && !Array.isArray(s.memoryNotes)
    && Object.values(s.memoryNotes).every(shortText);
}

function save(s) {
  try {
    const previous = localStorage.getItem(KEY);
    if (!writingAllowed || (lastPrimary !== undefined && lastPrimary !== previous)) {
      reportConflict();
      return false;
    }
    const next = JSON.stringify(s);
    if (previous === next) return true;
    try {
      if (JSON.parse(previous)?.schemaVersion > initial.schemaVersion) {
        window.dispatchEvent(new Event('app:save-unavailable'));
        return false;
      }
    } catch { /* 主存档无法解析，可以用恢复出来的进度替换。 */ }
    localStorage.setItem(KEY, next);
    lastPrimary = next;
    window.dispatchEvent(new Event('app:local-saved'));
    try {
      if (previous && restore(JSON.parse(previous))) localStorage.setItem(BACKUP_KEY, previous);
    } catch { /* 保留原有备份 */ }
    return true;
  } catch {
    window.dispatchEvent(new Event('app:save-unavailable'));
    return false;
  }
}

export function reset() {
  state = structuredClone(initial);
  try { localStorage.removeItem(BACKUP_KEY); } catch { /* 忽略 */ }
  save(state);
  listeners.forEach(fn => fn(state, { type: 'RESET' }));
}
