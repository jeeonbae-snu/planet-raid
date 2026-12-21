'use strict';
// 한 직업의 현재 장비는 읽기 전용 기준이다. 시뮬레이션은 반영할 필드만 반환한다.
const Workshop = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const A = typeof module !== 'undefined' ? require('./ability.js') : Abilities;
  const cube = typeof module !== 'undefined' ? require('./cube.js') : CubeSim;
  const ability = typeof module !== 'undefined' ? require('./ability-roll.js') : AbilitySim;
  const scroll = typeof module !== 'undefined' ? require('./scroll.js') : ScrollSim;
  const empty = (g) => [g, ...Array(2).fill(A.following[g][0])].map((grade) => ({ id: '', value: 0, grade }));
  const modes = ['cube', 'scroll', 'ability'];
  function route(query) {
    const mode = query.get('sim');
    if (modes.includes(mode)) return { mode };
    if (query.has('cube')) return { mode: 'cube' };
    return query.has('sim') && !query.has('weapon') ? {} : null;
  }
  function start(mode, s, grade, slot) {
    const x = {
      count: 0, meso: 0, itemCost: 0, fees: 0, price: 0, unpriced: 0,
      honor: 0, circles: 0, goal: '', records: [], pick: null,
    };
    if (mode === 'scroll') {
      const item = scroll.start(s, slot);
      return { ...item, target: item.name === 'accessory' ? 6 : scroll.compatible(item, s) ? s.weapon : item.base + 20, prices: {} };
    }
    slot ??= '무기';
    if (mode === 'cube')
      return { ...x, slot, level: slot === '무기' ? s.level : 120, grade: grade || (slot === '무기' ? s.grade : 'U'), suspicious: false, prices: {}, appraisal: null,
        criteria: { kind: 'sum', rows: [slot === '무기' ? { key: 'boss', min: 30 } : { key: 'STRPct', min: 21 }] } };
    const has = s.ability.some((o) => o.id);
    const g = grade || (has ? s.ability[0].grade : 'R');
    const lines = has && g === s.ability[0].grade ? A.normalize(s.ability) : empty(g);
    for (let i = 1; i < 3; i++) if (!A.following[g].includes(lines[i].grade)) lines[i] = empty(g)[i];
    return {
      ...x,
      grade: g,
      ability: lines,
      fixed: ['U', 'L'].includes(g),
      locks: [false, false, false],
      circle: false,
    };
  }
  // 120제까지는 상급 돋보기로 감정 가능. 다른 가격으로 구입하면 직접 입력한다.
  function appraisal(level) {
    return level <= 30 ? 4000 : level <= 70 ? 16000 : level <= 120 ? 64000 : 256000;
  }
  function turnCost(x, paid) {
    const abilityRoll = !!x.ability;
    const fee = abilityRoll ? (paid ?? ability.cost(x.grade, x)).meso : (x.appraisal ?? appraisal(x.level));
    const item = !abilityRoll || x.circle ? x.price : 0;
    return { fee, item, total: fee + item, missing: (!abilityRoll || x.circle) && !item };
  }
  function parsePrice(text) {
    const input = text.trim();
    if (!/^(?:\d*|\d{1,3}(?:,\d{3})+)$/.test(input)) return null;
    const amount = Number(input.replaceAll(',', ''));
    return amount <= 10000000000 ? amount : null;
  }
  function priceEdit(text, caret, { inputType = '', data } = {}) {
    // 한 자리 입력·삭제 도중에는 기존 천 단위 구분자의 위치가 어긋날 수 있다.
    const editing = inputType.startsWith('delete') || (inputType === 'insertText' && /^\d$/.test(data));
    const input = editing ? text.replaceAll(',', '') : text;
    const value = parsePrice(input);
    if (value === null) return null;
    let remaining = text.slice(caret).replace(/\D/g, '').length;
    const formatted = input ? value.toLocaleString('ko-KR') : '';
    let pos = formatted.length;
    while (pos > 0 && remaining > 0) if (formatted[--pos] !== ',') remaining--;
    // 쉼표 자체를 지웠을 때 다시 같은 위치에 커서가 갇히지 않도록 한다.
    if (inputType !== 'deleteContentForward' && formatted[pos - 1] === ',') pos--;
    return { value, formatted, pos };
  }
  const product = (x) =>
    x.history ? scroll.product(x) : x.suspicious ? 'odd' : 'miracle';
  function switchItem(x, key) {
    const prev = product(x);
    if (key === prev) return;
    if (x.history) {
      if (x.custom) x.manual = { chance: x.chance, breakRate: x.breakRate, power: x.power, stat: x.stat };
      if (key === 'custom') Object.assign(x, x.manual || scroll.preset(x.name, 60), { chaos: false });
      else Object.assign(x, scroll.preset(x.name, key === 'chaos' ? key : Number(key)));
      x.custom = key === 'custom';
    } else {
      if (!['miracle', 'odd'].includes(key))
        throw RangeError('큐브 종류 오류');
      x.suspicious = key === 'odd';
    }
    x.prices[prev] = x.price;
    x.price = x.prices[key] ?? 0;
  }
  // 95를 입력하는 중간의 9 때문에 기존 수상한 큐브와 단가가 사라지지 않게 한다.
  function setLevel(x, level, previous = x) {
    if (x.count || !Number.isInteger(level) || level < 1 || level > 300)
      throw RangeError('시작 전 장비 레벨을 확인하세요.');
    x.level = level;
    switchItem(x, previous.suspicious ? 'odd' : 'miracle');
    x.goal = supportsGoal(x, previous.goal) ? previous.goal : '';
  }
  // 현재 등급에서 승급할 수 있는 등급까지 포함한다. 잠근 줄은 새 목표에서 제외한다.
  function supportsGoal(x, key) {
    if (!key) return true;
    if (x.ability) {
      if (key === 'up') return !x.fixed && !x.circle && x.grade !== 'L';
      if (!Object.hasOwn(A.map, key) || x.ability.some((o, i) => x.locks[i] && o.id === key)) return false;
      if (!x.fixed && !x.circle) return true;
      return x.locks.some(
        (locked, i) =>
          !locked && (i ? A.following[x.grade] : [x.grade]).some((g) => A.map[key].values[g].length),
      );
    }
    if (key === 'target') return cube.estimate(x).possible;
    if (key === 'up') return x.grade !== 'U';
    const labels = cube.available(x);
    return key === 'two' ? !!(labels.ignore || labels.boss) : Object.hasOwn(labels, key);
  }
  function run(x, n, rng = Math.random) {
    if (!Number.isInteger(n) || n < 1 || n > 1000 || !supportsGoal(x, x.goal))
      throw RangeError('횟수와 목표를 확인하세요.');
    const { ability: lines } = x;
    const matches = x.goal === 'target' ? cube.matcher(x.criteria) : null;
    const roll = lines ? null : cube.create(x.level, x.suspicious, x.slot);
    x.stopped = false;
    x.unavailable = false;
    for (let i = 0; i < n; i++) {
      const before = x.grade;
      let rec, cost;
      if (lines) {
        const r = ability.roll(x.ability, x, rng);
        x.ability = r.ability;
        x.locks = r.locks;
        x.grade = x.ability[0].grade;
        cost = turnCost(x, r.paid);
        for (const key of ['honor', 'circles']) x[key] += r.paid[key];
        rec = { patch: { ability: x.ability }, rows: x.ability };
      } else {
        const r = roll(x.grade, rng);
        x.grade = r.grade;
        cost = turnCost(x);
        const patch = x.slot === '무기' ? { grade: r.grade, current: r.current } : null;
        rec = { patch, rows: r.rows, item: product(x) };
      }
      x.itemCost += cost.item;
      x.fees += cost.fee;
      x.meso += cost.total;
      if (cost.missing) x.unpriced++;
      rec.price = cost.item;
      rec.fee = cost.fee;
      rec.no = ++x.count;
      x.records.push(rec);
      x.pick = rec;
      if (
        matches ? matches(rec.rows) : x.goal === 'up'
          ? ['R', 'E', 'U', 'L'].indexOf(x.grade) > ['R', 'E', 'U', 'L'].indexOf(before)
          : x.goal === 'two'
            ? rec.rows.filter((o) => ['boss', 'ignore'].includes(o.key)).length >= 2
            : x.goal && rec.rows.some((o, j) => (lines ? o.id === x.goal && !x.locks[j] : o.key === x.goal))
      ) {
        x.stopped = true;
        break;
      }
      if (before !== x.grade && !supportsGoal(x, x.goal)) {
        x.unavailable = true;
        break;
      }
    }
    x.records = x.records.slice(-1000);
  }
  function compare(spec, defense) {
    const byGrade = {};
    const scores = new WeakMap();
    const score = (patch) => {
      const s = { ...spec, ...patch };
      const t = (byGrade[s.grade] ??= P.table(s.level, s.grade));
      return P.calculate(
        s,
        defense,
        s.current.map((id) => t.byId.get(id)),
      );
    };
    const base = score({});
    // 기준 피해가 0이어도 실제 피해량 기준의 순위는 유효하다.
    const result = (patch) => {
      if (!scores.has(patch)) scores.set(patch, score(patch).index);
      return scores.get(patch);
    };
    const gain = (patch) => (base.index > 0 ? P.change({ index: result(patch) }, base) : null);
    gain.best = (records) =>
      records.reduce((best, r) => (!best || result(r.patch) >= result(best.patch) ? r : best), null);
    return gain;
  }
  return { modes, route, start, run, appraisal, turnCost, compare, supportsGoal, parsePrice, priceEdit, switchItem, setLevel };
})();
if (typeof module !== 'undefined') module.exports = Workshop;
