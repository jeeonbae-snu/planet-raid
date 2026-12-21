'use strict';
// https://mapleplanet.io/guide/probability · 부위별 잠재능력. 등급 추첨 후 그 등급 안에서만 가중치 적용.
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
  const slots = ['무기', '한벌옷', '하의', '상의', '얼굴장식', '눈장식', '귀고리', '펜던트',
    '벨트', '반지', '모자', '장갑', '신발', '방패', '망토'];
  const accessories = new Set(['얼굴장식', '눈장식', '귀고리', '펜던트', '벨트', '반지']);
  const skills = {
    장갑: [120, 'sharpEyes', '샤프 아이즈'], 모자: [70, 'door', '미스틱 도어'],
    신발: [70, 'haste', '헤이스트'], 하의: [70, 'hyperBody', '하이퍼 바디'],
    한벌옷: [70, 'hyperBody', '하이퍼 바디'],
  };
  const limits = { skill: 1, invincible: 1, chanceShield: 2, chanceInvincible: 2 };
  function armor(rows, add, level, grade, odd, slot, step, flat) {
    const tier = 1 + Number(level >= 35) + Number(level >= 75);
    const pct = rows.find(o => o.key === 'STRPct')?.value;
    if (pct) for (const key of ['hp', 'mp']) add(key, pct, key.toUpperCase() + ' ' + pct + '%', odd ? 3 : 6);
    if (odd) {
      for (const [key, name] of [['def', '물리방어력'], ['mdef', '마법방어력']]) {
        add(key, flat, name + ' +' + flat, 30);
        if (pct) add(key + 'Pct', pct, name + ' ' + pct + '%', 5);
      }
      if (grade === 'U') add('recovery', tier * 10, 'HP 회복 효율 +' + tier * 10 + '%', 5);
      if (grade === 'R' && accessories.has(slot))
        for (const name of ['HP', 'MP']) add(name + 'Regen', step * 2, '4초마다 ' + name + ' ' + step * 2 + ' 회복', 10);
      if (slot === '장갑' && grade === 'E')
        for (const name of ['HP', 'MP'])
          add(name + 'Kill', step * 5 + 35, '처치 시 15%로 ' + name + ' ' + (step * 5 + 35) + ' 회복', 10);
      if (slot === '장갑' && grade === 'U')
        for (const v of [1, 2]) if (level >= v * 20) add('steal', v, '오토스틸 ' + v + '%', 5);
    }
    if (slot === '신발') {
      const speed = tier + Number(level >= 115);
      const v = grade === 'N' ? speed : 2 * (speed + { R: 0, E: 1, U: 2 }[grade]);
      add('speed', v, '이동속도 +' + v, odd ? 20 : 5);
      add('jump', v, '점프력 +' + v, odd ? 20 : 5);
    }
    const top = slot === '상의' || slot === '한벌옷';
    if (top || slot === '하의') {
      if (grade === 'E') {
        for (const i of [2, 3, 4]) {
          const value = i * step + i - 1, chance = i === 4 ? 30 : 20;
          add('reduce' + chance, value, `피격 시 ${chance}%로 피해 ${value} 무시`, odd ? 0.8 : 4);
        }
      }
      if (odd && grade === 'U')
        for (const v of [20, 40]) if (level >= v)
          add('shield', v, `피격 시 5%로 피해 ${v}% 무시`, 5, 'chanceShield');
    }
    if (top && (grade === 'E' || grade === 'U')) {
      const seconds = grade === 'E' ? 1 : 2;
      add('invincible', seconds, '피격 후 무적시간 +' + seconds + '초', 5, 'invincible');
      if (grade === 'E' && level >= 50) add('debuff', 2, '상태이상 지속시간 −2초', 5);
      if (grade === 'U') {
        const time = 5 + Number(level >= 45) + Number(level >= 85);
        add('proc', time, '피격 시 2%로 ' + time + '초간 무적', 5, 'chanceInvincible');
      }
    }
    if (grade !== 'U') return;
    if (slot === '모자')
      for (const [min, v] of [[30, 1], [70, 2]]) if (level >= min)
        add('skillLevel', v, '모든 스킬레벨 +' + v, odd ? 2 : 5);
    const skill = skills[slot];
    if (skill && level >= skill[0]) add(skill[1], 1, '쓸만한 ' + skill[2], odd ? 5 : 3, 'skill');
  }
  function pool(level, grade, suspicious = false, slot = '무기') {
    if (!slots.includes(slot)) throw RangeError('장비 부위를 확인하세요.');
    const weapon = slot === '무기';
    // 피해에 영향이 없는 수상한 큐브 전용 옵션도 확률 분모와 결과에 포함한다.
    const rows = (
      grade === 'N' ? P.table(level, 'R').rest.filter((o) => o.grade === 'N') : P.table(level, grade).first
    ).filter(o => weapon || /^(STR|DEX|INT|LUK|all)(Pct)?$/.test(o.key))
      .map((o) => ({ ...o, weight: weight(o, suspicious) }));
    const add = (key, value, text, weight, group) => rows.push({ id: '', key, value, grade, text, weight, group });
    const step = Math.max(1, Math.min(12, Math.round(level / 10)));
    const flat = step * { N: 5, R: 10, E: 15, U: 20 }[grade];
    if (suspicious)
      for (const name of ['HP', 'MP']) add(name.toLowerCase() + 'Flat', flat, '최대 ' + name + ' +' + flat, 20);
    if (!weapon) armor(rows, add, level, grade, suspicious, slot, step, flat);
    else if (suspicious) {
      if (grade === 'R' || grade === 'E') {
        const amount = grade === 'E' ? step * 3 + 17 : step * 2 + 8;
        for (const name of ['HP', 'MP'])
          add(name.toLowerCase() + 'Heal', amount, '공격 시 3%로 ' + name + ' ' + amount + ' 회복', 10);
      }
      if (grade === 'R' && level >= 10) {
        const low = level < 75 ? 1 : 2;
        const poison = 1 + [25, 45, 65, 85, 105].filter(v => level >= v).length;
        const blind = level >= 105 ? 3 : level >= 55 ? 2 : 1;
        for (const [key, value] of Object.entries({ poison, stun: low, slow: low, blind, freeze: low, seal: low }))
          add(key, value, extras[key].split(' ')[0] + ' ' + value, 5);
      }
    }
    return rows;
  }
  const next = { R: 'E', E: 'U', U: 'U' },
    lower = { U: 'E', E: 'R', R: 'N' };
  const same = [1, 0.1, 0.01];
  // 한 번의 재설정에서 승급 여부에 따라 달라지는 두 조건부 확률의 가중 평균.
  function odds(x, goal) {
    const up = promotion[x.grade];
    if (goal === 'up') return up;
    const keys = new Set(goal === 'two' ? ['ignore', 'boss'] : [goal]);
    const matches = draw => draw.filter(o => keys.has(o.key)).length >= (goal === 'two' ? 2 : 1);
    const chance = grade => conditioned(x, grade, keys, matches);
    return (1 - up) * chance(x.grade) + (up ? up * chance(next[x.grade]) : 0);
  }
  const options = {
    boss: '보공 %', ignore: '방무 %', total: '총뎀 %', atkPct: '공격력 %', magicPct: '마력 %', crit: '크확 %',
    STRPct: 'STR %', DEXPct: 'DEX %', INTPct: 'INT %', LUKPct: 'LUK %', allPct: '올스탯 %',
    atk: '공격력 +', magic: '마력 +', STR: 'STR +', DEX: 'DEX +', INT: 'INT +', LUK: 'LUK +',
    all: '올스탯 +', hp: 'HP %', mp: 'MP %',
    speed: '이동속도 +', jump: '점프력 +', skillLevel: '모든 스킬레벨 +',
    invincible: '피격 후 무적 (초)', proc: '피격 시 2% 무적 (초)', debuff: '상태이상 단축 (초)',
    reduce20: '20% 확률 피해 무시 +', reduce30: '30% 확률 피해 무시 +',
    ...Object.fromEntries(Object.values(skills).map(([, key, label]) => [key, '쓸만한 ' + label])),
  };
  const extras = {
    def: '물리방어력 +', mdef: '마법방어력 +', defPct: '물리방어력 %', mdefPct: '마법방어력 %',
    HPRegen: '4초마다 HP 회복 +', MPRegen: '4초마다 MP 회복 +',
    HPKill: '처치 시 HP 회복 +', MPKill: '처치 시 MP 회복 +',
    steal: '오토스틸 %', recovery: 'HP 회복 효율 %', shield: '5% 확률 피해 무시 %',
    hpFlat: '최대 HP +', mpFlat: '최대 MP +', hpHeal: 'HP 회복 +', mpHeal: 'MP 회복 +',
    poison: '중독 Lv.', stun: '스턴 Lv.', slow: '슬로우 Lv.', blind: '암흑 Lv.', freeze: '빙결 Lv.', seal: '봉인 Lv.',
  };
  function available({ level, grade, slot, suspicious }) {
    const grades = ['U', 'E', 'R', 'N'].slice(0, ['U', 'E', 'R'].indexOf(grade) + 2);
    const keys = new Set(grades.flatMap(g => pool(level, g, suspicious, slot).map(o => o.key)));
    return Object.fromEntries(Object.entries({ ...options, ...extras }).filter(([key]) => keys.has(key)));
  }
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
  // 같은 등급 안에서 앞선 줄에 의해 제한된 옵션을 제외하고 남은 가중치를 재분배한다.
  function allowed(rows, drawn) {
    if (!drawn.some(o => o.group)) return rows;
    return rows.filter(row => !row.group || drawn.filter(o => o.group === row.group).length < limits[row.group]);
  }
  const totalWeight = rows => rows.reduce((n, o) => n + o.weight, 0);
  function conditioned({ level, suspicious, slot }, grade, keys, matches) {
    // 목표에도, 뒤따르는 줄의 중복 제한에도 영향을 주지 않는 결과만 하나로 합친다.
    const compact = g => {
      const all = pool(level, g, suspicious, slot);
      const keep = all.filter(o => keys.has(o.key) || o.group);
      const weight = totalWeight(all) - totalWeight(keep);
      if (weight > 0) keep.push({ weight });
      return keep;
    };
    const high = compact(grade), low = compact(lower[grade]);
    const drawn = [];
    function walk() {
      if (drawn.length === 3) return Number(matches(drawn));
      const rate = same[drawn.length];
      let probability = 0;
      for (const rows of [high, low]) {
        const part = rows === high ? rate : 1 - rate;
        if (!part) continue;
        const eligible = allowed(rows, drawn);
        const factor = part / totalWeight(eligible);
        for (const row of eligible) {
          drawn.push(row);
          probability += factor * row.weight * walk();
          drawn.pop();
        }
      }
      return probability;
    }
    return Math.min(1, walk());
  }
  function estimate(x) {
    const { grade, criteria } = x;
    if (!Object.hasOwn(promotion, grade)) throw RangeError('장비 등급을 확인하세요.');
    const matches = matcher(criteria);
    const keys = new Set(criteria.rows.map((o) => o.key));
    const grades = ['R', 'E', 'U'].slice(['R', 'E', 'U'].indexOf(grade));
    const hit = grades.map((g) => conditioned(x, g, keys, matches));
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
  function create(level, suspicious = false, slot = '무기') {
    const pools = Object.fromEntries(['U', 'E', 'R', 'N'].map(g => [g, pool(level, g, suspicious, slot)]));
    return (grade, rng = Math.random) => {
      if (!Object.hasOwn(promotion, grade)) throw RangeError('잠재 등급 오류');
      if (promotion[grade] && rng() < promotion[grade]) grade = next[grade];
      const rows = [];
      for (const rate of same) {
        const g = rate === 1 || rng() < rate ? grade : lower[grade];
        const eligible = allowed(pools[g], rows);
        let n = rng() * totalWeight(eligible);
        rows.push(eligible.find(row => (n -= row.weight) < 0) ?? eligible.at(-1));
      }
      return { grade, rows, current: rows.map((o) => o.id) };
    };
  }
  return { create, slots, skills, available, promotion, pool, odds, same, options, extras, matcher, estimate };
})();
if (typeof module !== 'undefined') module.exports = CubeSim;
