'use strict';
// 파일 및 계정 백업에는 주간 템플릿과 시간대만 담는다. ID와 권한은 가져오지 않는다.
const PresetData = (() => {
  const check = (ok) => {
    if (!ok) throw Error('프리셋 파일의 형식이나 일정 내용을 확인하세요.');
  };
  function validate(raw, jobs, bosses) {
    check(raw?.format === 'planet-raid.presets.v1' && Array.isArray(raw.weeks) && Array.isArray(raw.times));
    function text(value, max) {
      check(typeof value === 'string' && value.length <= max);
      return value;
    }
    function clock(value) {
      check(typeof value === 'string' && /^[0-4][0-9]:[0-5][0-9]$/.test(value));
      return Number(value.slice(0, 2)) * 60 + Number(value.slice(-2));
    }
    function time(item) {
      const start = clock(item?.start);
      if (item?.end === null && start < 1500) return { start: item.start, end: null };
      const end = clock(item?.end);
      check(start < 1500 && end > start && end - start < 1440);
      return { start: item.start, end: item.end };
    }
    const times = raw.times.map(time);
    const weeks = raw.weeks.map((w) => {
      check(text(w?.name, 32).trim() && Array.isArray(w.rows) && w.rows.length);
      return {
        name: w.name,
        rows: w.rows.map((r) => {
          check(
            Number.isInteger(r?.day) &&
              r.day >= 0 &&
              r.day < 7 &&
              jobs.includes(r.job) &&
              bosses.includes(r.boss),
          );
          return { day: r.day, job: r.job, boss: r.boss, ...time(r), memo: text(r.memo ?? '', 90) };
        }),
      };
    });
    const active = raw.active ?? -1;
    check(Number.isInteger(active) && active >= -1 && active < times.length);
    return { format: 'planet-raid.presets.v1', weeks, times, active };
  }
  function pack(model, jobs, bosses) {
    const times = model.timePresets || [];
    return validate(
      {
        format: 'planet-raid.presets.v1',
        weeks: model.weekPresets || [],
        times,
        active: times.findIndex((t) => t.id === model.defaultTimeId),
      },
      jobs,
      bosses,
    );
  }
  function combine(db, data) {
    const weekPresets = [...(db.weekPresets || [])],
      timePresets = [...(db.timePresets || [])];
    let defaultTimeId = db.defaultTimeId,
      added = 0;
    data.times.forEach((item, i) => {
      let found = timePresets.find((t) => t.start === item.start && t.end === item.end);
      if (!found) {
        found = { ...item, id: crypto.randomUUID() };
        timePresets.push(found);
        added++;
      }
      if (i === data.active && !defaultTimeId) defaultTimeId = found.id;
    });
    for (const w of data.weeks) {
      let name = w.name,
        n = 1;
      while (true) {
        const found = weekPresets.find((t) => t.name === name);
        if (!found) {
          weekPresets.push({ ...w, name, id: crypto.randomUUID() });
          added++;
          break;
        }
        if (JSON.stringify(found.rows) === JSON.stringify(w.rows)) break;
        const suffix = ' (' + ++n + ')';
        name = w.name.slice(0, 32 - suffix.length) + suffix;
      }
    }
    return { added, values: { weekPresets, timePresets, defaultTimeId } };
  }
  return { validate, pack, combine };
})();
if (typeof module !== 'undefined') module.exports = PresetData;
