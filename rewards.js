'use strict';
// 금액은 JSON에 정수 문자열로 저장하고 합산할 때만 BigInt로 변환합니다.
const Rewards = (() => {
  const clock = typeof module !== 'undefined' ? require('./schedule.js') : Schedule;
  const key = (w, id) => clock.date(w) + '/' + id;
  const format = (value) => BigInt(value).toLocaleString('ko-KR');
  function amount(input) {
    const text = String(input).trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
    const raw = text.replaceAll(',', '');
    return raw.length <= 18 ? BigInt(raw).toString() : null;
  }
  function records(db, w, job = '') {
    const prefix = key(w, '');
    return Object.entries(db.rewards || {})
      .filter(([k, r]) => k.startsWith(prefix) && (!job || r.job === job))
      .map(([k, r]) => ({ ...r, id: k.slice(prefix.length) }));
  }
  function total(rows) {
    return rows.reduce((sum, r) => sum + BigInt(r.amount), 0n);
  }
  function save(db, w, source, value, loot, manual = false) {
    const parsed = amount(value);
    if (parsed === null) throw new RangeError('메소는 0 이상의 정수로 입력하세요.');
    db.rewards ??= {};
    const k = key(w, source.id);
    // 보상 시점의 직업과 보스를 보존해 이후 반복 일정을 변경해도 과거 수입은 그대로 둡니다.
    db.rewards[k] = {
      day: source.day,
      job: source.job,
      boss: source.boss,
      start: source.start || '',
      manual,
      amount: parsed,
      loot: loot.trim(),
    };
    if (!manual && !db.done[k] && clock.events(db, w).some((e) => e.id === source.id)) db.done[k] = true;
  }
  function remove(db, w, id) {
    if (db.rewards) delete db.rewards[key(w, id)];
  }
  return { key, amount, format, records, total, save, remove };
})();
if (typeof module !== 'undefined') module.exports = Rewards;
