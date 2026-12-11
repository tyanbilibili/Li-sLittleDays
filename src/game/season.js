// 时间氛围：只根据本地时间计算，不依赖网络。
const SEASONS = [
  { key: 'spring', label: '春', months: [2, 3, 4] },
  { key: 'summer', label: '夏', months: [5, 6, 7] },
  { key: 'autumn', label: '秋', months: [8, 9, 10] },
  { key: 'winter', label: '冬', months: [11, 0, 1] }
];

export function seasonOf(date = new Date()) {
  const month = date.getMonth();
  return SEASONS.find(item => item.months.includes(month)) || SEASONS[0];
}

export function phaseOf(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 8) return { key: 'dawn', label: '清晨' };
  if (hour >= 8 && hour < 18) return { key: 'day', label: '白天' };
  if (hour >= 18 && hour < 22) return { key: 'dusk', label: '傍晚' };
  return { key: 'night', label: '夜里' };
}

export function atmosphereText(date = new Date()) {
  const season = seasonOf(date);
  const phase = phaseOf(date);
  return `${season.label} · ${phase.label}`;
}
