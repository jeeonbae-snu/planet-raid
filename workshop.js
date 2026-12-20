'use strict';
// 한 직업의 현재 장비는 읽기 전용 기준이다. 시뮬레이션은 반영할 필드만 반환한다.
const Workshop = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const A = typeof module !== 'undefined' ? require('./ability.js') : Abilities;
  const cube = typeof module !== 'undefined' ? require('./cube.js') : CubeSim;
  const ability = typeof module !== 'undefined' ? require('./ability-roll.js') : AbilitySim;
  const scroll = typeof module !== 'undefined' ? require('./scroll.js') : ScrollSim;
  const empty = (g) => [g, ...Array(2).fill(A.following[g][0])].map((grade) => ({ id: '', value: 0, grade }));
  function start(mode, s, grade) {
    const x = { count: 0, meso: 0, price: 0, honor: 0, circles: 0, goal: '', records: [], pick: null };
    if (mode === 'scroll') return { ...scroll.start(s), target: s.weapon };
    if (mode === 'cube') return { ...x, level: s.level, grade: grade || s.grade, suspicious: false };
    const has = s.ability.some((o) => o.id);
    const g = grade || (has ? s.ability[0].grade : 'R');
    const lines = has && g === s.ability[0].grade ? A.normalize(s.ability) : empty(g);
    return {
      ...x,
      grade: g,
      ability: lines,
      fixed: ['U', 'L'].includes(g),
      locks: [false, false, false],
      circle: false,
    };
  }
  function run(x, n, rng = Math.random) {
    const { ability: lines } = x;
    const roll = lines ? null : cube.create(x.level, x.suspicious);
    x.stopped = false;
    for (let i = 0; i < n; i++) {
      const before = x.grade;
      let rec;
      if (lines) {
        const r = ability.roll(x.ability, x, rng);
        x.ability = r.ability;
        x.locks = r.locks;
        x.grade = x.ability[0].grade;
        for (const key of ['meso', 'honor', 'circles']) x[key] += r.paid[key];
        rec = { patch: { ability: x.ability }, rows: x.ability };
      } else {
        const r = roll(x.grade, rng);
        x.grade = r.grade;
        x.meso += x.price;
        rec = { patch: { grade: r.grade, current: r.current }, rows: r.rows };
      }
      rec.no = ++x.count;
      x.records.push(rec);
      x.pick = rec;
      if (
        x.goal === 'up'
          ? ['R', 'E', 'U', 'L'].indexOf(x.grade) > ['R', 'E', 'U', 'L'].indexOf(before)
          : x.goal === 'two'
            ? rec.rows.filter((o) => ['boss', 'ignore'].includes(o.key)).length >= 2
            : x.goal && rec.rows.some((o, j) => (lines ? o.id === x.goal && !x.locks[j] : o.key === x.goal))
      ) {
        x.stopped = true;
        break;
      }
    }
    x.records = x.records.slice(-1000);
  }
  function compare(spec, defense) {
    const byGrade = {};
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
    return (patch) => (base.index > 0 ? P.change(score(patch), base) : null);
  }
  return { start, run, compare };
})();
if (typeof module !== 'undefined') module.exports = Workshop;
