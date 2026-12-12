import { dispatch, getState, subscribe } from '../core/store.js';
import { toast } from '../core/util.js';

function dayIndex(ms) {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
}

export function nextStoryChapter(arcs, state, now) {
  const delivered = new Map(state.traces.filter(t => t.type === 'story').map(t => [t.id, t]));
  const read = new Set(state.tracesRead);
  // 最多一封在等你；读过之后，到下个本地日再继续。不签到，也不补发一摞。
  for (const trace of delivered.values()) {
    if (!read.has(trace.id) || dayIndex(now) <= dayIndex(trace.readAt ?? trace.sentAt)) return null;
  }
  for (const arc of arcs) {
    if (state.outing.completed < arc.afterTrips) continue;
    for (const [index, chapter] of arc.chapters.entries()) {
      const id = `story:${arc.id}:${chapter.id}`;
      if (delivered.has(id)) continue;
      // 投递时锁定旧选择；迟来的回应不重写已经收到的信。
      const echo = chapter.echo?.lines[delivered.get(chapter.echo.source)?.reply];
      return {
        id, type: 'story', arcId: arc.id, chapter: index + 1,
        title: chapter.title, from: chapter.from || '小栗', text: chapter.text, sentAt: now, ...(echo ? { echo } : {})
      };
    }
  }
  return null;
}

export function initStories(content) {
  function check(quiet = false) {
    if (document.hidden) return;
    const trace = nextStoryChapter(content.storyArcs, getState(), Date.now());
    if (!trace) return;
    dispatch({ type: 'STORY_DELIVERED', trace });
    if (!quiet) toast('信箱里多了一封手写信。');
  }
  subscribe((_, action) => { if (action.type === 'ARRIVE') queueMicrotask(() => check()); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(true); });
  window.addEventListener('pageshow', event => { if (event.persisted) check(true); });
  setInterval(() => check(), 60_000);
  check(true);
}

export function chapterChoices(arcs, trace) {
  return arcs.find(arc => arc.id === trace.arcId)?.chapters[trace.chapter - 1]?.choices || [];
}
