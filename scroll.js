'use strict';
const ScrollSim = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const presets = [60, 10, 100, 30, 70, 15, 65];
  // 혼돈의 주문서 60% · 플래닛 아이템 2049100. 성공 후 스탯 하나당 만분율.
  const chaosWeights = [99, 198, 1021, 1587, 1931, 1838, 1370, 800, 365, 297, 494];
  const chaos = { chaos: true, chance: 60, breakRate: 0, power: 0, stat: 0 };
  const product = x => x.chaos ? 'chaos' : x.custom ? 'custom' : String(x.chance);
  const label = id => id === 'chaos' ? '혼돈의 주문서 60%' : id === 'custom' ? '직접 입력'
    : ([30, 70].includes(Number(id)) ? '저주 ' : '') + id + '%';
  function rollChaos(value, rng) {
    if (value <= 0) return 0;
    let draw = rng() * 10000;
    for (const [i, weight] of chaosWeights.entries())
      if ((draw -= weight) < 0) return Math.max(-value, 5 - i);
    return 0;
  }
  // 성공해도 0인 스탯은 변하지 않는다. 탄환은 장비에 붙은 공격력에서 제외한다.
  function chaosOdds(x, weapon, left, target) {
    const p = x.chance / 100;
    let distribution = new Map([[weapon - x.ammo, 1]]);
    for (let i = 0; i < left; i++) {
      const next = new Map();
      const add = (v, mass) => next.set(v, (next.get(v) || 0) + mass);
      for (const [v, mass] of distribution) {
        if (!v) { add(0, mass); continue; }
        add(v, mass * (1 - p));
        for (const [k, w] of chaosWeights.entries())
          add(Math.max(0, v + 5 - k), mass * p * w / 10000);
      }
      distribution = next;
    }
    let probability = 0;
    for (const [v, mass] of distribution) if (v + x.ammo >= target) probability += mass;
    return Math.min(1, probability);
  }
  // MapleStory.io KMS 389 아이템 표. 같은 확률이라도 무기군마다 주문서 번호가 다르다.
  const equipment = {
    니플하임: { id: 1402046, type: '두손검', stat: 'STR', group: 40 },
    엑서큐서너스: { id: 1302081, type: '한손검', stat: 'STR', group: 30 },
    알슈피스: { id: 1432047, type: '창', stat: 'STR', group: 43 },
    디에스이라에: { id: 1442063, type: '폴암', stat: 'STR', group: 44 },
    '보라색 서핑보드': { id: 1442057, type: '폴암', stat: 'STR', group: 44 },
    '에아스 핸드': { id: 1382057, type: '스태프', stat: 'INT', group: 38 },
    엔가우: { id: 1452057, type: '활', stat: 'DEX', group: 45 },
    블랙뷰티: { id: 1462050, type: '석궁', stat: 'DEX', group: 46 },
    람피온: { id: 1472068, type: '아대', stat: 'LUK', group: 47, ammoName: '표창', ammo: 28 },
    페스카즈: { id: 1332073, type: '단검', stat: 'LUK', group: 33 },
    에퀴녹스: { id: 1482023, type: '너클', stat: 'STR', group: 48 },
    블라인드니스: { id: 1492023, type: '건', stat: 'DEX', group: 49, ammoName: '불릿', ammo: 20 },
  };
  const names = Object.fromEntries(Object.entries(equipment).map(([name, { type }]) => [name, type + ' · ' + name]));
  names.accessory = '카오스 혼테일의 목걸이 · 혼줌용';
  function equipmentInfo(name) {
    if (name === 'accessory') return { id: 1122076, name: '카오스 혼테일의 목걸이' };
    const { id } = equipment[name];
    return { id, name: name === '보라색 서핑보드' ? name : '타임리스 ' + name };
  }
  function scrollInfo(name, key) {
    if (key === 'custom') return { id: null, name: '직접 입력' };
    if (key === 'chaos') return { id: 2049100, name: '혼돈의 주문서 60%' };
    const { type, group, stat } = equipment[name];
    if (!presets.includes(Number(key))) throw RangeError('주문서 종류 오류');
    const curse = group === 48 || group === 49 ? 3 : 4;
    const bonus = group === 30 || group === 48 ? 11 : 6;
    const offset = { 100: 0, 60: 1, 10: 2, 70: curse, 30: curse + 1, 65: bonus, 15: bonus + 1 }[key];
    return {
      id: 2040000 + group * 100 + offset,
      name: `${type} ${stat === 'INT' ? '마력' : '공격력'} 주문서 ${key}%`,
    };
  }
  const icon = id => 'https://maplestory.io/api/KMS/389/item/' + id + '/icon';
  const nameOf = s => s.hand ? P.swords[s.hand].name : P.jobs[s.job][3];
  const compatible = (x, s) => x.name === nameOf(s) && x.ammo === s.ammo;
  function preset(key, chance) {
    if (chance === 'chaos') return { ...chaos };
    if (!presets.includes(chance)) throw RangeError('주문서 종류 오류');
    const gear = equipment[key] || equipment[P.jobs[key]?.[3]];
    if (!gear) throw RangeError('무기 종류 오류');
    const ranged = gear.stat === 'DEX' || !!gear.ammoName;
    const big = [10, 15, 30].includes(chance);
    const power = big ? 5 : chance === 100 ? 1 : 2;
    const stat = big ? (ranged ? 1 : 3) : chance === 100 || ranged ? 0 : 1;
    return { chaos: false, chance, breakRate: [30, 70].includes(chance) ? 50 : 0, power, stat };
  }
  function start(s, name = nameOf(s)) {
    if (name === 'accessory') return {
      name, statName: 'STR', attackName: '공격력', ammo: 0,
      base: 2, baseStat: 25, slots: 3, history: [], destroyed: false, price: 0, ...chaos,
    };
    if (!Object.hasOwn(equipment, name)) throw RangeError('무기 종류 오류');
    const { stat: statName, ammoName, ammo: defaultAmmo = 0 } = equipment[name];
    const ammo = name === nameOf(s) ? s.ammo : defaultAmmo;
    const base = name === '보라색 서핑보드' ? 99 : P.timeless[name];
    return {
      name, statName, ammoName, ammo,
      base: base + ammo,
      baseStat: 0,
      slots: 7,
      history: [],
      destroyed: false,
      price: 0,
      ...preset(name, 60),
    };
  }
  function summary(x) {
    const weapon = x.history.reduce((n, o) => n + (o.success ? o.power : 0), x.base);
    const weaponStat = x.history.reduce((n, o) => n + (o.success ? o.stat : 0), x.baseStat);
    const successes = x.history.filter((o) => o.success).length;
    const spent = x.history.reduce((n, o) => n + o.price, 0);
    return { weapon, weaponStat, spent, successes, left: x.destroyed ? 0 : x.slots - x.history.length };
  }
  function outcome(event) {
    if (!event) return 'ready';
    if (event.destroyed) return 'break';
    return event.success ? 'hit' : 'miss';
  }
  function apply(x, all = false, rng = Math.random) {
    const { chance, breakRate, power, stat, price, slots } = x;
    if (
      !Number.isInteger(slots) ||
      slots < 1 ||
      slots > 30 ||
      ![chance, breakRate, power, stat, price].every((n) => Number.isFinite(n) && n >= 0) ||
      chance > 100 ||
      breakRate > 100
    )
      throw RangeError('주문서 수치 오류');
    const next = { ...x, history: [...x.history] };
    const item = product(x);
    let { weapon, weaponStat } = summary(x);
    while (!next.destroyed && next.history.length < slots) {
      const success = rng() * 100 < chance;
      next.destroyed = !success && breakRate > 0 && rng() * 100 < breakRate;
      const delta = success && x.chaos ? rollChaos(weapon - x.ammo, rng) : power;
      const statDelta = success && x.chaos ? rollChaos(weaponStat, rng) : stat;
      if (success) { weapon += delta; weaponStat += statDelta; }
      next.history.push({ item, chance, breakRate, power: delta, stat: statDelta, price, success, destroyed: next.destroyed });
      if (!all) break;
    }
    return next;
  }
  // 남은 슬롯을 같은 주문서로 채웠을 때, 파괴되지 않고 목표 합공 이상일 확률.
  function odds(x, target) {
    if (x.destroyed) return 0;
    const { weapon, left } = summary(x);
    if (x.chaos) return chaosOdds(x, weapon, left, target);
    const p = x.chance / 100,
      safe = (1 - p) * (1 - x.breakRate / 100);
    const dist = Array(left + 1).fill(0);
    dist[0] = 1;
    for (let i = 1; i <= left; i++) {
      for (let j = i; j >= 0; j--) dist[j] = dist[j] * safe + (j ? dist[j - 1] * p : 0);
    }
    return Math.min(
      1,
      dist.reduce((sum, n, i) => sum + (weapon + i * x.power >= target ? n : 0), 0),
    );
  }
  function outlook(x) {
    const { weapon, left } = summary(x);
    const step = x.chaos ? (weapon > x.ammo ? 5 : 0) : x.power;
    const max = weapon + (x.chance > 0 ? left * step : 0);
    const need = weapon >= x.target ? 0 : max < x.target ? null : Math.ceil((x.target - weapon) / step);
    return { max, need, probability: odds(x, x.target) };
  }
  return { equipmentInfo, scrollInfo, icon, product, label, names, nameOf, compatible, start, preset, presets, outcome, apply, summary, odds, outlook };
})();
if (typeof module !== 'undefined') module.exports = ScrollSim;
