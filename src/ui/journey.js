// 出行：出发 / 途中投递 / 归来结算
import { $, toast, findItem } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';
import { makeJourney, tickJourney, settleJourney } from '../game/journey.js';

let content = null;
let timer = null;

export function initJourney(c) {
  content = c;

  // 装好行囊点「准备好了」→ 出发
  $('#btnPackDone').addEventListener('click', () => {
    const s = getState();
    if (s.journey.active) {
      $('#scrim').hidden = true;
      $('#sheetPack').hidden = true;
      toast(hasLoadout(s.desk) ? '放在桌上了。它回家后会自己挑。' : '桌上还没有放东西。');
      return;
    }
    const fromDesk = !hasLoadout(s.pack) && hasLoadout(s.desk);
    const pack = fromDesk ? s.desk : s.pack;
    const now = Date.now();
    const j = makeJourney(content, pack, now);
    dispatch({
      type: 'DEPART',
      destinationId: j.destinationId,
      destinationName: j.destinationName,
      departedAt: now,
      returnAt: j.returnAt,
      maxPostcards: j.maxPostcards,
      packed: pack,
      fromDesk,
      consumeCharm: Boolean(findItem(content, pack.charm || '')?.once)
    });
    dispatch({ type: 'JOURNEY_TICK', newTraces: [] });

    const bento = pack.bento ? findItem(content, pack.bento) : null;
    toast(pack.bento
      ? `收拾好了。它去${j.destinationName}了。`
      : `……没带便当。它可能会去很久。`);

    $('#scrim').hidden = true;
    $('#sheetPack').hidden = true;

  });

  // 时间推进：每 4 秒结算一次（fast 模式下更密）
  const FAST = /[?&]fast=1/.test(location.search);
  timer = setInterval(tick, FAST ? 700 : 4000);
  document.addEventListener('visibilitychange', tick);
  tick();
}

function hasLoadout(loadout = {}) {
  return Boolean(loadout.bento || loadout.tool || loadout.charm);
}

export function stopJourney() { clearInterval(timer); }

function tick() {
  const s = getState();
  const j = s.journey;
  if (!j.active) return;

  const now = Date.now();

  // 途中明信片
  const made = tickJourney(content, j, now);
  if (made.length) {
    dispatch({ type: 'JOURNEY_TICK', newTraces: made });
    dispatch({ type: 'DELIVER_TRACES', traces: made });
    toast('有新明信片寄到了。');
  }

  // 归来
  if (now >= j.returnAt) {
    const r = settleJourney(content, j, now);
    dispatch({
      type: 'ARRIVE',
      souvenirs: r.souvenirs,
      hazelnut: r.hazelnut,
      traces: r.traces
    });
    toast(`它回来了。带回 ${r.souvenirs.length} 件小东西和 ${r.hazelnut} 颗榛果。`);
  }
}

export function journeyStatus() {
  const j = getState().journey;
  if (!j.active) return null;
  const left = Math.max(0, j.returnAt - Date.now());
  const mins = Math.ceil(left / 60000);
  return {
    name: j.destinationName,
    mins,
    postcards: getState().traces.filter(t => t.id.startsWith('tr_' + j.departedAt)).length
  };
}
