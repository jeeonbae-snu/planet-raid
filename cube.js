'use strict';
// https://mapleplanet.io/guide/probability · 무기. 등급 추첨 후 그 등급 안에서만 가중치 적용.
const CubeSim = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const promotion = { R: 0.06, E: 0.018, U: 0 };
  function weight(o, suspicious) {
    if (!suspicious) return ['boss', 'total', 'hp', 'mp'].includes(o.key) ? 6 : 5;
    if (['STR', 'DEX', 'INT', 'LUK'].includes(o.key)) return 20;
    if (['atk', 'magic'].includes(o.key)) return 15;
    if (o.key === 'all' || (o.key === 'ignore' && o.grade === 'R')) return 5;
    if (o.key === 'allPct' || o.key === 'boss') return 2;
    return 3;
  }
  function pool(level, grade, suspicious) {
    // 피해에 영향이 없는 수상한 큐브 전용 옵션도 확률 분모와 결과에 포함한다.
    const rows = (
      grade === 'N' ? P.table(level, 'R').rest.filter((o) => o.grade === 'N') : P.table(level, grade).first
    ).map((o) => ({ ...o, weight: weight(o, suspicious) }));
    if (suspicious) {
      const add = (names, w) => names.forEach((text) => rows.push({ id: '', grade, text, weight: w }));
      const step = Math.min(12, Math.round(level / 10));
      const flat = step * { N: 5, R: 10, E: 15, U: 20 }[grade];
      add(['최대 HP +' + flat, '최대 MP +' + flat], 20);
      if (grade === 'R' || grade === 'E') {
        const amount = grade === 'E' ? step * 3 + 17 : step * 2 + 8;
        add(
          ['HP', 'MP'].map((k) => '공격 시 3%로 ' + k + ' ' + amount + ' 회복'),
          10,
        );
      }
      if (grade === 'R') {
        const levelUp = level >= 105 ? 1 : 0;
        add(['중독 ' + (5 + levelUp), '스턴 2', '슬로우 2', '암흑 ' + (2 + levelUp), '빙결 2', '봉인 2'], 5);
      }
    }
    return rows;
  }
  const next = { R: 'E', E: 'U', U: 'U' },
    lower = { U: 'E', E: 'R', R: 'N' };
  const same = [1, 0.1, 0.01];
  // 한 번의 재설정에서 승급 여부에 따라 달라지는 두 조건부 확률의 가중 평균.
  function odds({ level, grade, suspicious }, goal) {
    const up = promotion[grade];
    if (goal === 'up') return up;
    const hit = (g) => {
      const rows = pool(level, g, suspicious);
      let valid = 0,
        total = 0;
      for (const o of rows) {
        total += o.weight;
        if (goal === 'two' ? ['boss', 'ignore'].includes(o.key) : o.key === goal) valid += o.weight;
      }
      return valid / total;
    };
    const chance = (g) => {
      const high = hit(g),
        low = hit(lower[g]);
      const [a, b, c] = same.map((rate) => rate * high + (1 - rate) * low);
      return goal === 'two' ? a * b + a * c + b * c - 2 * a * b * c : 1 - (1 - a) * (1 - b) * (1 - c);
    };
    return (1 - up) * chance(grade) + (up ? up * chance(next[grade]) : 0);
  }
  function create(level, suspicious = false) {
    if (suspicious && level < 85) throw RangeError('수상한 큐브는 85제부터 지원해요.');
    const pools = Object.fromEntries(
      ['U', 'E', 'R', 'N'].map((g) => {
        const rows = pool(level, g, suspicious);
        const sum = rows.reduce((a, x) => a + x.weight, 0);
        return [
          g,
          (rng) => {
            let n = rng() * sum;
            for (const row of rows) if ((n -= row.weight) < 0) return row;
            return rows.at(-1);
          },
        ];
      }),
    );
    return (grade, rng = Math.random) => {
      if (!Object.hasOwn(promotion, grade)) throw RangeError('잠재 등급 오류');
      if (promotion[grade] && rng() < promotion[grade]) grade = next[grade];
      const rows = [
        pools[grade](rng),
        ...same.slice(1).map((p) => pools[rng() < p ? grade : lower[grade]](rng)),
      ];
      return { grade, rows, current: rows.map((o) => o.id) };
    };
  }
  return { create, promotion, pool, odds, same };
})();
if (typeof module !== 'undefined') module.exports = CubeSim;
