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
      const add = (key, value, text, weight) => rows.push({ id: '', key, value, grade, text, weight });
      const step = Math.min(12, Math.round(level / 10));
      const flat = step * { N: 5, R: 10, E: 15, U: 20 }[grade];
      for (const name of ['HP', 'MP']) add(name.toLowerCase() + 'Flat', flat, '최대 ' + name + ' +' + flat, 20);
      if (grade === 'R' || grade === 'E') {
        const amount = grade === 'E' ? step * 3 + 17 : step * 2 + 8;
        for (const name of ['HP', 'MP'])
          add(name.toLowerCase() + 'Heal', amount, '공격 시 3%로 ' + name + ' ' + amount + ' 회복', 10);
      }
      if (grade === 'R') {
        const levelUp = level >= 105 ? 1 : 0;
        for (const [key, value] of Object.entries({ poison: 5 + levelUp, stun: 2, slow: 2, blind: 2 + levelUp, freeze: 2, seal: 2 }))
          add(key, value, extras[key].split(' ')[0] + ' ' + value, 5);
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
  const options = {
    boss: '보공 %', ignore: '방무 %', total: '총뎀 %', atkPct: '공격력 %', magicPct: '마력 %', crit: '크확 %',
    STRPct: 'STR %', DEXPct: 'DEX %', INTPct: 'INT %', LUKPct: 'LUK %', allPct: '올스탯 %',
    atk: '공격력 +', magic: '마력 +', STR: 'STR +', DEX: 'DEX +', INT: 'INT +', LUK: 'LUK +',
    all: '올스탯 +', hp: 'HP %', mp: 'MP %',
  };
  const extras = {
    hpFlat: '최대 HP +', mpFlat: '최대 MP +', hpHeal: 'HP 회복 +', mpHeal: 'MP 회복 +',
    poison: '중독 Lv.', stun: '스턴 Lv.', slow: '슬로우 Lv.', blind: '암흑 Lv.', freeze: '빙결 Lv.', seal: '봉인 Lv.',
  };
  // 합계는 같은 키의 요구량을 더한다. 줄별은 큰 조건부터 서로 다른 줄에 대응시킨다.
  function matcher({ kind, rows }) {
    if (!['sum', 'lines'].includes(kind) || !Array.isArray(rows) || !rows.length || rows.length > 3)
      throw RangeError('한 가지에서 세 가지까지 조건을 입력하세요.');
    const goals = new Map();
    for (const { key, min } of rows) {
      if ((!Object.hasOwn(options, key) && !Object.hasOwn(extras, key)) || !Number.isSafeInteger(min) || min < 1)
        throw RangeError('옵션과 최소 수치를 확인하세요.');
      if (!goals.has(key)) goals.set(key, []);
      goals.get(key).push(min);
    }
    const rules = [...goals].map(([key, values]) => ({
      key, values: values.sort((a, b) => b - a), sum: values.reduce((a, b) => a + b, 0),
    }));
    return (draw) => rules.every(({ key, values, sum }) => {
      const found = draw.filter((o) => o.key === key).map((o) => o.value);
      if (kind === 'sum') return found.reduce((a, b) => a + b, 0) >= sum;
      found.sort((a, b) => b - a);
      return values.every((v, i) => found[i] >= v);
    });
  }
  // 등급이 정해진 뒤 각 줄에서 목표와 무관한 옵션의 확률은 하나로 묶는다.
  function conditioned(level, grade, suspicious, keys, matches) {
    const weighted = (g) => {
      const rows = pool(level, g, suspicious);
      const total = rows.reduce((n, o) => n + o.weight, 0);
      const eligible = rows.filter((o) => keys.has(o.key));
      const other = total - eligible.reduce((n, o) => n + o.weight, 0);
      return [...eligible, { weight: other }].map((o) => ({ ...o, p: o.weight / total }));
    };
    const high = weighted(grade), low = weighted(lower[grade]);
    const mix = (rate) => [
      ...high.map((o) => ({ ...o, p: rate * o.p })),
      ...low.map((o) => ({ ...o, p: (1 - rate) * o.p })),
    ];
    const second = mix(same[1]), third = mix(same[2]);
    let hit = 0;
    for (const a of high) for (const b of second) for (const c of third)
      if (matches([a, b, c])) hit += a.p * b.p * c.p;
    return Math.min(1, hit);
  }
  function estimate({ level, grade, suspicious = false, criteria }) {
    if (!Object.hasOwn(promotion, grade) || (suspicious && level < 85))
      throw RangeError('무기 레벨과 등급을 확인하세요.');
    const matches = matcher(criteria);
    const keys = new Set(criteria.rows.map((o) => o.key));
    const grades = ['R', 'E', 'U'].slice(['R', 'E', 'U'].indexOf(grade));
    const hit = grades.map((g) => conditioned(level, g, suspicious, keys, matches));
    const transitions = grades.map((g, i) => {
      const up = promotion[g], promoted = hit[i + 1] ?? 0;
      return {
        success: (1 - up) * hit[i] + up * promoted,
        advance: up * (1 - promoted),
        stay: (1 - up) * (1 - hit[i]),
      };
    });
    // E(g) = 1 + 같은 등급 실패확률 × E(g) + 승급 후 실패확률 × E(g+1)
    // 승급 후 불가능해질 수 있는 조건은 유한 기댓값을 표시하지 않는다.
    let mean = 0;
    for (let i = grades.length - 1; i >= 0; i--) {
      const { success, advance } = transitions[i];
      mean = (1 + (advance ? advance * mean : 0)) / (success + advance);
    }
    const possible = hit.some((p) => p > 0);
    const remaining = grades.map((_, i) => Number(i === 0));
    let cumulative = 0, by100 = 0;
    for (let draw = 1; draw <= 1000 && possible; draw++) {
      for (let i = grades.length - 1; i >= 0; i--) {
        const { success, advance, stay } = transitions[i], mass = remaining[i];
        cumulative += mass * success;
        if (advance) remaining[i + 1] += mass * advance;
        remaining[i] *= stay;
      }
      if (draw === 100) by100 = Math.min(1, cumulative);
    }
    return { possible, mean, next: transitions[0].success, by100, by1000: Math.min(1, cumulative) };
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
  return { create, promotion, pool, odds, same, options, extras, matcher, estimate };
})();
if (typeof module !== 'undefined') module.exports = CubeSim;
