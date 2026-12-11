// 集中状态 — 只读快照 + 动作，不依赖任何业务模块
const KEY = 'kuri-days:demo';
const BACKUP_KEY = 'kuri-days:demo:backup';

export const initial = {
  schemaVersion: 4,
  scene: 'home',
  kuriMood: 'idle',
  currencies: { hazelnut: 300, amber: 6 },
  inventory: {
    bento: ['bento.quiche'],
    tool: [],
    charm: [],
    furniture: []
  },
  pack: { bento: null, charm: null, tool: null },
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

let state = load() || structuredClone(initial);
const listeners = new Set();

export function getState() { return state; }

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function dispatch(action) {
  state = reducer(state, action);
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

    case 'PACK': {
      const slot = action.slot;                        // bento | charm | tool
      if (action.itemId && s.pack[slot] && s.pack[slot] !== action.itemId) return s;
      const pack = { ...s.pack };
      pack[slot] = action.itemId;                      // null = 取出
      // 消耗品（便当/一次性护身符）在装入时就扣掉
      let inv = s.inventory;
      if (action.itemId && slot === 'bento') {
        inv = { ...inv, bento: inv.bento.filter(i => i !== action.itemId) };
      } else if (action.itemId && slot === 'charm' && action.once) {
        inv = { ...inv, charm: inv.charm.filter(i => i !== action.itemId) };
      }
      return { ...s, pack, inventory: inv };
    }

    case 'SET_DESK':
      return { ...s, desk: { ...s.desk, [action.slot]: action.itemId } };

    case 'DEPART': {
      // 消耗已装入的便当/一次性护身符（已在 PACK 时扣，这里只转交）
      const packed = action.packed || s.pack;
      const desk = action.fromDesk ? { bento: null, charm: null, tool: null } : s.desk;
      const inventory = action.fromDesk
        ? {
            ...s.inventory,
            bento: packed.bento ? s.inventory.bento.filter(i => i !== packed.bento) : s.inventory.bento,
            charm: action.consumeCharm && packed.charm
              ? s.inventory.charm.filter(i => i !== packed.charm)
              : s.inventory.charm
          }
        : s.inventory;
      return {
        ...s,
        inventory,
        desk,
        journey: {
          ...s.journey,
          active: true,
          destinationId: action.destinationId,
          destinationName: action.destinationName,
          departedAt: action.now,
          returnAt: action.returnAt,
          packed: { ...packed },
          postcardsSent: 0,
          maxPostcards: action.maxPostcards ?? 2,
          pendingTraces: []
        },
        pack: { bento: null, tool: null, charm: null }
      };
    }

    case 'JOURNEY_TICK': {
      if (!s.journey.active) return s;
      return {
        ...s,
        journey: {
          ...s.journey,
          postcardsSent: s.journey.postcardsSent + (action.newTraces?.length || 0),
          pendingTraces: [...s.journey.pendingTraces, ...(action.newTraces || [])]
        }
      };
    }

    case 'DELIVER_TRACES': {
      const incoming = action.traces || [];
      return {
        ...s,
        traces: [...incoming, ...s.traces].slice(0, 200),
        journey: { ...s.journey, pendingTraces: [] }
      };
    }

    case 'ARRIVE': {
      const gained = action.hazelnut || 0;
      return {
        ...s,
        journey: {
          ...initial.journey,
          active: false
        },
        currencies: { ...s.currencies, hazelnut: s.currencies.hazelnut + gained },
        souvenirs: [...(action.souvenirs || []), ...s.souvenirs].slice(0, 120),
        traces: [...(action.traces || []), ...s.traces].slice(0, 200),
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

    case 'MARK_READ':
      return s.tracesRead.includes(action.id) ? s
        : { ...s, tracesRead: [...s.tracesRead, action.id] };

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

function load() {
  const primary = localStorage.getItem(KEY);
  const backup = localStorage.getItem(BACKUP_KEY);
  for (const raw of [primary, backup]) {
    try {
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const restored = restore(parsed);
      if (restored) return restored;
    } catch { /* 继续尝试备份 */ }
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
    return {
      ...base,
      ...parsed,
        schemaVersion: initial.schemaVersion,
      // 嵌套对象逐层补默认值，旧存档缺字段时不会变成 undefined
      currencies: { ...base.currencies, ...(parsed.currencies || {}) },
      inventory: {
        bento: list(inventory.bento, base.inventory.bento),
        tool: list(inventory.tool, base.inventory.tool),
        charm: list(inventory.charm, base.inventory.charm),
        furniture: list(inventory.furniture, base.inventory.furniture)
      },
      pack: { ...base.pack, ...pack },
      desk: { ...base.desk, ...desk },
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
}

function list(value, fallback = []) {
  return Array.isArray(value) ? value : fallback;
}

function save(s) {
  try {
    const previous = localStorage.getItem(KEY);
    if (previous) localStorage.setItem(BACKUP_KEY, previous);
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch { /* 忽略 */ }
}

export function reset() {
  state = structuredClone(initial);
  try { localStorage.removeItem(BACKUP_KEY); } catch { /* 忽略 */ }
  save(state);
  listeners.forEach(fn => fn(state, { type: 'RESET' }));
}
