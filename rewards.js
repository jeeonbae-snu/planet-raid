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
  function korean(value) {
    let n = BigInt(value);
    const parts = [];
    for (const unit of ['', '만', '억', '조', '경']) {
      const group = n % 10000n;
      if (group) parts.unshift(format(group) + unit);
      n /= 10000n;
    }
    return parts.join(' ') || '0';
  }
  // 숫자 개수 기준으로 커서를 복원해 중간 수정과 붙여넣기가 가능하게 한다.
  function moneyInput(el, event) {
    if (event?.isComposing) return;
    const raw = el.value.trim();
    if (event?.inputType === 'insertFromPaste' && amount(raw) == null) return;
    if (!/^[\d,]*$/.test(raw)) return;
    const digits = raw.replaceAll(',', '');
    if (digits.length > 18) return;
    const before = el.value.slice(0, el.selectionStart);
    const right = digits.length - before.replace(/\D/g, '').length;
    el.value = digits ? format(digits) : '';
    let pos = el.value.length;
    for (let count = 0; pos && count < right;) if (el.value[--pos] !== ',') count++;
    if (event?.inputType === 'deleteContentBackward' && el.value[pos - 1] === ',') pos--;
    el.setSelectionRange(pos, pos);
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
  return { key, amount, format, korean, moneyInput, records, total, save, remove };
})();
if (typeof module !== 'undefined') module.exports = Rewards;
