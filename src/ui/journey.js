// 离页时无需后台进程：回来时按存档中的时间戳依次处理发生过的事情。
import { $, toast, findItem } from '../core/util.js';
import { getState, dispatch } from '../core/store.js';
import { departureDelay, makeJourney, tickJourney, settleJourney } from '../game/journey.js';

export function initJourney(content) {
  $('#btnPackDone').addEventListener('click', () => {
    const s = getState();
    if (!s.desk.bento) return;
    if (!s.outing.departAt) {
      const first = !s.outing.completed && !s.journey.active;
      const start = Math.max(Date.now(), s.journey.active ? s.journey.returnAt : 0);
      dispatch({ type: 'SCHEDULE_OUTING', departAt: start + departureDelay(content, first) });
      toast(s.journey.active ? '便当留在桌上了。小栗回来歇一歇，下次会带上。'
        : '便当留在桌上了。可以先去忙，回来记得看看信箱。', 5000);
    }
    $('#scrim').hidden = true;
    $('#sheetPack').hidden = true;
  });

  let latestTick = Date.now();
  function tick(quiet = false) {
    const now = Date.now();
    const catchingUp = quiet || now - latestTick > 15_000;
    latestTick = now;
    // 最多结算原来的旅程及一趟已明确准备的旅程，不生成重复旅行。
    for (let round = 0; round < 2; round++) {
      const s = getState();
      let j = s.journey;
      if (!j.active) {
        const at = s.outing.departAt;
        if (!at || at > now) return;
        const prepared = Object.fromEntries(Object.entries(s.desk).map(([slot, id]) => [
          slot, s.inventory[slot]?.includes(id) && findItem(content, id) ? id : null
        ]));
        if (!prepared.bento) {
          dispatch({ type: 'CANCEL_OUTING' });
          return;
        }
        dispatch({ type: 'DEPART', journey: makeJourney(content, prepared, at, !s.outing.completed),
          consumeCharm: Boolean(prepared.charm && findItem(content, prepared.charm)?.once) });
        j = getState().journey;
        if (!j.active) return;
      }

      const made = tickJourney(content, j, now, s.traces);
      const incoming = [...made].reverse().concat(j.pendingTraces || []);
      if (now >= j.returnAt) {
        const result = settleJourney(content, j, s.traces);
        dispatch({ type: 'ARRIVE', ...result, traces: [...result.traces, ...incoming] });
        if (!catchingUp) toast('小栗回来了。信箱里有它的到家便签。');
      } else {
        if (incoming.length) {
          dispatch({ type: 'DELIVER_TRACES', traces: incoming, newCount: made.length });
          if (!catchingUp) toast('有新明信片寄到了。');
        }
        return;
      }
    }
  }

  const fast = new URLSearchParams(location.search).get('fast') === '1';
  setInterval(() => tick(document.hidden), fast ? 200 : 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(true); });
  window.addEventListener('pageshow', event => { if (event.persisted) tick(true); });
  tick(true);
}
