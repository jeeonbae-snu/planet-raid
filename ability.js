'use strict';
// 플래닛 확률형 아이템 > 어빌리티. 첫째 줄 등급별 허용 옵션과 선택 가능한 실제 수치.
const Abilities = (() => {
  const grades = { L: '레전드리', U: '유니크', E: '에픽', R: '레어' };
  const following = { L: ['U', 'E'], U: ['E', 'R'], E: ['R'], R: ['R'] };
  const map = {};
  const span = (min, max, step = 1) =>
    Array.from({ length: 1 + Math.floor((max - min) / step) }, (_, i) => min + step * i);
  const add = (id, name, unit, sets, mode = 'none') => {
    const [R = [], E = [], U = [], L = []] = sets.map((v) => v || []);
    map[id] = { id, name, unit, values: { R, E, U, L }, mode };
  };
  const sets = (a, b, c, d, step = 1) => [a, b, c, d].map((x) => (x ? span(x[0], x[1], step) : []));
  const stats = ['STR', 'DEX', 'INT', 'LUK'],
    statsRange = sets([5, 10], [15, 20], [25, 30], [35, 40]);
  const percent = (id, name, vals) => add(id, name, '%', vals, 'hit');
  percent('boss', '보공', sets(null, null, [5, 10], [15, 20]));
  percent('ignore', '방무', sets(null, null, [5, 10], [11, 15]));
  percent('total', '총뎀', sets(null, [1, 3], [4, 6], [7, 9]));
  percent('crit', '크리티컬 확률', sets(null, [1, 3], [4, 7], [8, 10]));
  add('atk', '공격력', '', sets(null, [4, 7], [8, 12], [13, 17]), 'hit');
  add('magic', '마력', '', sets(null, [6, 12], [15, 21], [27, 30], 3), 'hit');
  for (const key of [...stats, 'all']) add(key, key === 'all' ? '올스탯' : key, '', statsRange, 'hit');
  for (const a of stats)
    for (const b of stats) if (a !== b) add(a + '_' + b, a + ' + ' + b, '', statsRange, 'pair');
  for (const [a, b] of [
    ['STR', 'DEX'],
    ['DEX', 'STR'],
    ['INT', 'LUK'],
    ['LUK', 'DEX'],
  ])
    add(a + '_' + b + 'Pct', a + ' 비례 ' + b, '%', sets(null, null, [1, 2], [3, 4]), 'ratio');
  for (const [id, name] of [
    ['atkLevel', '레벨당 공 +1'],
    ['magicLevel', '레벨당 마 +2'],
  ])
    add(id, name, '레벨마다', [[], [], [], [18, 17, 16, 15, 14, 13]], 'level');
  for (const [id, name] of [
    ['aim', '높은 명중치'],
    ['armor', '물리 방어력'],
    ['resist', '마법 방어력'],
  ])
    add(
      id + 'Bonus',
      name + ' 비례 추가 피해',
      '%',
      [[], [], [13, 15, 18, 20, 23, 25], [38, 40, 43, 45, 48, 50]],
      'extra',
    );
  add('normal', '일반 몬스터 데미지', '%', sets([2, 3], [4, 5], [7, 9], [10, 12]));
  add('stance', '스탠스 확률', '%', sets(null, [5, 8], [9, 14], [15, 20]));
  for (const [id, name] of [
    ['jump', '점프력'],
    ['move', '이동속도'],
  ])
    add(id, name, '', sets([4, 8], [10, 14], [18, 20], null, 2));
  for (const [id, name] of [
    ['aim', '명중'],
    ['avoid', '회피'],
  ]) {
    add(id, name + '치', '', sets([1, 5], [6, 10], [11, 15], [20, 25]));
    add(id + 'Pct', name + '치 증가', '%', sets(null, null, [1, 5], [6, 10]));
    add(id + 'Rate', name + (id === 'avoid' ? '율' : '률'), '%', sets(null, null, [3, 5], [8, 10]));
    add(
      id + 'To',
      name + '치 비례 ' + (id === 'aim' ? 'MP' : 'HP'),
      '%',
      sets([10, 15], [20, 25], [35, 40], [45, 50], 5),
    );
  }
  for (const [id, name] of [
    ['armor', '물리'],
    ['resist', '마법'],
  ]) {
    const other = id === 'armor' ? '마법' : '물리';
    add(id, name + ' 방어력', '', sets([30, 60], [90, 120], [150, 180], [210, 240], 6));
    add(id + 'Pct', name + ' 방어력 증가', '%', sets(null, null, [5, 7], [8, 10]));
    add(id + 'To', name + ' 방어력 비례 ' + other + ' 방어력', '%', [[2], [3], [4], [5]]);
    add(
      id + 'Ignore',
      other + ' 피격 시 ' + name + ' 방어력 비례 무시',
      '%',
      sets(null, [2, 4], [5, 7], [9, 10]),
    );
  }
  for (const key of ['HP', 'MP']) {
    add(key, '최대 ' + key, '', sets([75, 150], [225, 300], [375, 450], [525, 600], 15));
    add(key + 'Pct', '최대 ' + key + ' 증가', '%', sets(null, null, [1, 3], [5, 8]));
    add(
      key + 'Recovery',
      '5초당 ' + key + ' 회복',
      '',
      key === 'HP'
        ? sets([40, 50], [55, 65], [70, 80], [90, 100], 5)
        : sets([20, 30], [40, 50], [55, 65], [70, 80], 5),
    );
  }
  const blank = (grade) => ({ grade, id: '', value: 0 });
  const defaults = () => [blank('L'), blank('U'), blank('E')];
  function normalize(lines) {
    const used = new Set();
    return defaults().map((_, i) => {
      const entry = lines?.[i],
        grade = Object.hasOwn(grades, entry?.grade) ? entry.grade : defaults()[i].grade;
      if (!Object.hasOwn(map, entry?.id) || used.has(entry.id)) return blank(grade);
      const vals = map[entry.id].values[grade];
      if (!vals.length) return blank(grade);
      used.add(entry.id);
      return { grade, id: entry.id, value: vals.includes(+entry.value) ? +entry.value : vals.at(-1) };
    });
  }
  const values = (s, stat, second) => {
    const out = {
      STR: 0,
      DEX: 0,
      INT: 0,
      LUK: 0,
      atk: 0,
      magic: 0,
      crit: 0,
      boss: 0,
      total: 0,
      ignore: 0,
      bonus: 0,
    };
    for (const { id, value: v } of s.ability) {
      if (!id) continue;
      const type = map[id].mode;
      if (id === 'all') for (const name of stats) out[name] += v;
      else if (type === 'hit') out[id] += v;
      else if (type === 'pair') {
        const [a, b] = id.split('_');
        out[a] += v;
        out[b] += Math.ceil(v / 2);
      } else if (type === 'ratio') {
        const [a, b] = id.slice(0, -3).split('_');
        const base =
          a === stat
            ? s.main
            : a === second
              ? s.sub
              : a === 'STR' && s.job === '섀도어'
                ? s.third
                : s.conversion;
        out[b] += Math.floor((base * v) / 100);
      } else if (type === 'level') {
        if (id === 'atkLevel') out.atk += Math.floor(s.characterLevel / v);
        else out.magic += 2 * Math.floor(s.characterLevel / v);
      } else if (type === 'extra') out.bonus += Math.floor((s[id.slice(0, -5)] * v) / 100);
    }
    return out;
  };
  return { grades, following, map, defaults, normalize, values };
})();
if (typeof module !== 'undefined') module.exports = Abilities;
