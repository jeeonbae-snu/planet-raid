'use strict';
const ScrollSim = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const presets = [60, 10, 100, 30, 70, 15, 65];
  function preset(job, chance) {
    if (!presets.includes(chance)) throw RangeError('주문서 종류 오류');
    const ranged = P.jobs[job][0] === 'DEX' || !!P.ammoName(job);
    const big = [10, 15, 30].includes(chance);
    const power = big ? 5 : chance === 100 ? 1 : 2;
    const stat = big ? (ranged ? 1 : 3) : chance === 100 || ranged ? 0 : 1;
    return { chance, breakRate: [30, 70].includes(chance) ? 50 : 0, power, stat };
  }
  function start(s) {
    const base = s.job === '아란' ? 99 : P.timeless[s.hand ? P.swords[s.hand].name : P.jobs[s.job][3]];
    return {
      base: base + s.ammo,
      baseStat: 0,
      slots: 7,
      history: [],
      destroyed: false,
      price: 0,
      ...preset(s.job, 60),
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
    while (!next.destroyed && next.history.length < slots) {
      const success = rng() * 100 < chance;
      next.destroyed = !success && breakRate > 0 && rng() * 100 < breakRate;
      next.history.push({ chance, breakRate, power, stat, price, success, destroyed: next.destroyed });
      if (!all) break;
    }
    return next;
  }
  // 남은 슬롯을 같은 주문서로 채웠을 때, 파괴되지 않고 목표 합공 이상일 확률.
  function odds(x, target) {
    if (x.destroyed) return 0;
    const { weapon, left } = summary(x);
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
    const max = weapon + (x.chance > 0 ? left * x.power : 0);
    const need = weapon >= x.target ? 0 : max < x.target ? null : Math.ceil((x.target - weapon) / x.power);
    return { max, need, probability: odds(x, x.target) };
  }
  return { start, preset, presets, outcome, apply, summary, odds, outlook };
})();
if (typeof module !== 'undefined') module.exports = ScrollSim;
