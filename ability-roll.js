'use strict';
// https://mapleplanet.io/guide/probability · 명성치/서큘레이터 공통 옵션 확률(%).
const AbilitySim = (() => {
  const A = typeof module !== 'undefined' ? require('./ability.js') : Abilities;
  const order = ['R', 'E', 'U', 'L'];
  const costs = {
    R: [[100, 16000]],
    E: [[400, 32000]],
    U: [
      [1500, 64000],
      [3000, 128000],
      [5000, 256000],
      [10000, 256000],
    ],
    L: [
      [5000, 256000],
      [10000, 512000],
      [15000, 1024000],
      [20000, 1024000],
    ],
  };
  const change = { R: [0.05, 0], E: [0.025, 0.01], U: [0.005, 0.1], L: [0, 0.3] };
  const rates = {
    default: [3.16678, 2.85671, 1.82342, 1.7395],
    stat: [3.16678, 3.06072, 2.73517, 3.13101],
    hp: [3.02602, 2.04055, 1.51943, 1.39162],
    all: [2.81488, 2.04055, 1.21564, 1.39162],
    normal: [2.46309, 2.04055, 1.21564, 1.10002],
    pair: [3.16678, 2.85671, 2.43119, 2.43526],
    crit: [0, 0.16166, 0.15312, 0.15605],
    atk: [0, 1.3604, 0.15312, 0.15605],
    magic: [0, 1.3604, 0.30623, 0.31209],
    total: [0, 1.3604, 0.20416, 0.20806],
    stance: [0, 1.07772, 1.02078, 1.04031],
  };
  function group({ id, mode }) {
    if (['STR', 'DEX', 'INT', 'LUK'].includes(id)) return 'stat';
    if (['HP', 'MP'].includes(id)) return 'hp';
    if (['HPPct', 'MPPct', 'armorBonus'].includes(id)) return 'all';
    if (['boss', 'ignore'].includes(id)) return 'crit';
    if (mode === 'pair' || ['HPRecovery', 'MPRecovery'].includes(id)) return 'pair';
    return Object.hasOwn(rates, id) ? id : 'default';
  }
  const distributions = [
    [],
    [100],
    [60, 40],
    [40, 35, 25],
    [40, 35, 15, 10],
    [40, 20, 15, 15, 10],
    [20, 20, 20, 15, 15, 10],
  ];
  const pools = Object.fromEntries(
    order.map((g, i) => [
      g,
      Object.values(A.map)
        .filter((o) => o.values[g].length)
        .map((o) => {
          const values = o.values[g];
          const weights =
            values.length === 2 && (o.mode === 'ratio' || ['aimTo', 'avoidTo', 'normal'].includes(o.id))
              ? [75, 25]
              : distributions[values.length];
          return { id: o.id, weight: rates[group(o)][i], values, weights };
        }),
    ]),
  );
  function cost(grade, { fixed = false, locks = [], circle = false } = {}) {
    const n = locks.filter(Boolean).length;
    if (!order.includes(grade) || (circle && grade !== 'L') || n > 2 || (n && !fixed && !circle))
      throw RangeError('잠금 조건을 확인하세요.');
    const cost = costs[grade][fixed || circle ? n + 1 : 0];
    if (!cost) throw RangeError('유니크부터 고정할 수 있어요.');
    return { honor: cost[0] - (circle ? 10000 : 0), meso: cost[1], circles: Number(circle) };
  }
  // 공식 확률표의 소수 다섯 자리를 정수 가중치로 보존한다.
  const units = (o) => Math.round(o.weight * 100000);
  function line(grade, used, rng) {
    const pool = pools[grade];
    let sum = 0;
    for (const o of pool) if (!used.has(o.id)) sum += units(o);
    let r = rng() * sum;
    for (const o of pool) {
      if (used.has(o.id) || (r -= units(o)) >= 0) continue;
      const v = rng() * 100;
      let total = 0;
      const idx = o.weights.findIndex((w) => (total += w) > v);
      used.add(o.id);
      return { grade, id: o.id, value: o.values[idx] };
    }
    throw Error('옵션 목록 확인');
  }
  function roll(lines, options = {}, rng = Math.random) {
    let grade = lines[0].grade;
    const { fixed = false, circle = false, locks = [] } = options;
    const paid = cost(grade, options);
    const used = new Set();
    for (let i = 0; i < 3; i++)
      if (locks[i]) {
        const { id, grade: g, value } = lines[i];
        if (!A.map[id]?.values[g]?.includes(value) || used.has(id) || (i && !A.following[grade].includes(g)))
          throw RangeError('잠글 수 없는 옵션입니다.');
        used.add(id);
      }
    if (!fixed && !circle) {
      const [up, down] = change[grade],
        p = rng();
      grade = order[order.indexOf(grade) + (p < up ? 1 : p >= 1 - down ? -1 : 0)];
    }
    const drawn = lines.map((o, i) => {
      if (locks[i]) return { ...o };
      let g = grade;
      if (i)
        g =
          grade === 'L'
            ? rng() < (circle ? 0.25 : 0.15)
              ? 'U'
              : 'E'
            : grade === 'U' && rng() < 0.3
              ? 'E'
              : 'R';
      return line(g, used, rng);
    });
    // 잠금은 줄 번호가 아닌 옵션을 따라간다.
    const sorted = [
      drawn[0],
      ...drawn.slice(1).sort((a, b) => order.indexOf(b.grade) - order.indexOf(a.grade)),
    ];
    return { ability: sorted, locks: sorted.map((o) => !!locks[drawn.indexOf(o)]), paid };
  }
  return { roll, cost, pools, change };
})();
if (typeof module !== 'undefined') module.exports = AbilitySim;
