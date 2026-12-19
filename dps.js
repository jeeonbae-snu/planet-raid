'use strict';
// 기존 직업별 스킬 데이터를 처음 한 번 복사한다. 이후 두 계산기의 입력은 독립적이다.
const SkillDPS = (() => {
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const cycle = typeof module !== 'undefined' ? require('./skills.js') : SkillCycle;
  const weaponKey = 'planet-raid.weapon.v1',
    key = 'planet-raid.dps.v1';
  function read(storage, dps) {
    const item = dps ? storage.getItem(key) : null;
    return JSON.parse(item ?? storage.getItem(weaponKey));
  }
  function potentialSettings(spec) {
    if (!spec.dpsPotentials?.byBoss) {
      // 구버전의 공통 수동 잠재는 특정 보스에서 선택한 것으로 단정하지 않는다.
      const manual = spec.autoPotential === false || (spec.autoPotential == null && spec.current.some(Boolean));
      spec.dpsPotentials = { byBoss: {}, previous: manual ? spec.current.slice() : null };
      delete spec.autoPotential;
    }
    return spec.dpsPotentials;
  }
  function autoPotential(spec, boss) {
    return potentialSettings(spec).byBoss[boss]?.auto !== false;
  }
  function setPotentialMode(spec, boss, auto, lines) {
    const { byBoss, previous } = potentialSettings(spec);
    const manual = lines ?? byBoss[boss]?.manual ?? previous ?? spec.current;
    byBoss[boss] = { auto, manual: manual.slice() };
  }
  function syncPotential(spec, boss, defense, table = P.table(spec.level, spec.grade)) {
    const choice = potentialSettings(spec).byBoss[boss];
    if (choice?.auto === false && Array.isArray(choice.manual)) {
      spec.current = P.compatible(table, choice.manual);
      return;
    }
    const key = defense > 0 ? 'ignore' : 'boss';
    const best = table.first.filter(o => o.key === key).sort((a,b) => b.value - a.value)[0];
    const id = best?.id || '';
    spec.current = [id, id, ''];
  }
  const elements = ['무속성', '성', '불', '얼음', '전기', '독', '암흑'];
  const skillTypes = {
    페럴라이즈: '독',
    메테오: '불',
    '체인 라이트닝': '전기',
    블리자드: '얼음',
    엔젤레이: '성',
    제네시스: '성',
    생츄어리: '성',
    '플레임 기어': '불',
    '파이어 스트라이크': '불',
    '플레임 휠': '불',
    블레이즈: '불',
  };
  const isMage = (job) => ['아크메이지(불·독)', '아크메이지(썬·콜)', '비숍'].includes(job);
  // 최대 적중 수와 추가 대상 피해율은 직업별로 편집할 수 있는 초기값이다.
  const limits = {
    브랜디쉬: 4,
    '드래곤 버스터': 6,
    '드래곤 쓰레셔': 6,
    생츄어리: 15,
    '어드밴스드 차지': 6,
    '애로우 레인': 6,
    어벤져: 6,
    '배틀쉽 토르페도': 6,
    페럴라이즈: 3,
    메테오: 15,
    '체인 라이트닝': 6,
    블리자드: 10,
    제네시스: 10,
    피어싱: 6,
    '부메랑 스텝': 6,
    '드래곤 스트라이크': 6,
    '소울 드라이버': 6,
    '플레임 기어': 6,
    '파이어 스트라이크': 6,
    '윈드 피어싱': 6,
    '샤크 웨이브': 6,
    '파이널 블로우': 12,
    '트리플 스윙': 12,
    '기본 공격': 12,
    '더블 스윙': 12,
    '플레임 휠': 6,
    블레이즈: 6,
  };
  const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= 15;
  const distributed = (name) => ['파이널 블로우', '트리플 스윙', '기본 공격', '더블 스윙'].includes(name);
  function coverage(name, sk, count, level) {
    const n = Math.min(count, sk.limit);
    let weight = 1 + ((n - 1) * sk.retain) / 100;
    if (distributed(name)) weight = n - ((n - 1) * (80 - level / 10)) / 100;
    if (name === '체인 라이트닝') {
      weight = 1;
      for (let i = 1; i < n; i++) weight += (sk.retain / 100) ** i;
    }
    return { n, weight };
  }
  // 이름, 속성, 마스터 공격력, 타수, 대상 상한, 지속 초, 기본 사용 여부, 예시 공격 간격(ms).
  // 궁수 11/12 공지, 법사·해적·정령은 스킬 표. 공격 간격과 가동률은 실측이 아닌 입력값이다.
  const summons = {
    보우마스터: [['피닉스', '불', 600, 2, 4, 200]],
    신궁: [['프리져', '얼음', 550, 2, 4, 200]],
    '아크메이지(불·독)': [['엘퀴네스', '얼음', 270, 1, 3, 160]],
    '아크메이지(썬·콜)': [['이프리트', '불', 300, 1, 3, 160]],
    비숍: [['바하뮤트', '성', 230, 1, 3, 160]],
    플레임위자드: [['이프리트', '불', 250, 1, 3, 120], ['플레임', '불', 20, 1, 1, 200, false]],
    캡틴: [['서포트 옥토퍼스', '무속성', 500, 1, 1, 40], ['가비오타', '무속성', 450, 1, 1, 0, false, 5000]],
    소울마스터: [['소울', '무속성', 40, 1, 1, 200, false]],
    윈드브레이커: [['스톰', '무속성', 40, 1, 1, 200, false]],
    나이트워커: [['다크니스', '무속성', 40, 1, 1, 200, false]],
    스트라이커: [['라이트닝', '전기', 40, 1, 1, 200, false]],
  };
  function prepareSummons(s) {
    const r = s.rotation;
    const saved = r.summons;
    r.summons = (summons[s.job] || []).map(([name, element, skill, hits, limit, duration, enabled = true, delay = 3000], i) => {
      const p = saved?.[i]?.name === name ? saved[i] : {};
      const check = (key, fallback, lo, hi) =>
        Number.isInteger(p[key]) && p[key] >= lo && p[key] <= hi ? p[key] : fallback;
      return {
        name, duration, enabled: typeof p.enabled === 'boolean' ? p.enabled : enabled,
        element: elements.includes(p.element) ? p.element : element,
        skill: check('skill', skill, 1, 99999), hits: check('hits', hits, 1, 99),
        limit: check('limit', limit, 1, 15), delay: check('delay', delay, duration ? 1 : 5000, 120000),
        uptime: check('uptime', 100, 0, 100), rawHit: check('rawHit', 0, 0, 999999999),
      };
    });
  }
  // 본체 스킬의 크리·공속·속성 해제·추가타는 상속하지 않는다.
  // 8/28 패치에 따라 소환수 방무 5%p를 플레이어 수치에 더한 뒤 보스 방어율에서 뺀다.
  function summonPart(s, p, a, defense, count, rule) {
    const magic = P.jobs[s.job][0] === 'INT';
    const physical = !magic && p.element === '무속성';
    const resisted = (physical && rule.physical) || rule.types.includes(p.element);
    const multiplier = resisted ? 0.5 : 1;
    const n = Math.min(count, p.limit), rate = 1000 / p.delay * (p.uptime / 100);
    const left = Math.max(0, defense - a.ignore - 5);
    const { naked, boosted, basicBoss, timing } = a.stages;
    const rawHit = (power) => p.rawHit || (magic
      ? ((power * power / 1000 + power) / 30 + a.primary / 200) * p.skill
      : (a.primary * 2.5 + a.secondary) * p.skill / 100);
    const value = (power, boss) => rawHit(power) * (1 + (basicBoss + a.total + boss) / 100) *
      (1 - left / 100) * p.hits * n * rate;
    const raw = P.averageDamage(value, naked, boosted, s.periodic.boss, timing);
    const label = physical ? '물리' : p.element;
    return {
      ...p, summon: true, rate, n, left, raw, multiplier, damage: raw * multiplier,
      normal: value(naked, 0) * multiplier, burst: value(boosted, s.periodic.boss) * multiplier,
      status: label + (resisted ? ' 반감 50%' : ' 반감 없음') + ' · 남은 방어율 ' + Number(left.toFixed(2)) + '%',
    };
  }
  const swordCharges = {
    flameCharge: ['플레임', '불', 1.4],
    blizzardCharge: ['블리자드', '얼음', 1.1],
    holyCharge: ['홀리', '성', 1.5],
  };
  function chooseCharge(r, key) {
    for (const k of Object.keys(swordCharges)) r[k] = k === key;
  }
  function chargeInfo(r) {
    const main = Object.keys(swordCharges).find(k => r[k] === true) ?? (r.holyCharge == null ? 'holyCharge' : '');
    const thunder = r.thunderCharge !== false;
    const types = main ? [swordCharges[main][1]] : [];
    if (thunder) types.push('전기');
    return { main, types, multiplier: (main ? swordCharges[main][2] : 1) * (thunder ? 1.25 : 1) };
  }
  // 구버전의 공통 기본값(홀리+선더)은 새 대상의 기본값으로 바꾼다.
  // 직접 고른 조합은 각 보스에 남겨 다른 보스의 설정에 섞이지 않게 한다.
  function selectChargeBoss(s, boss, fromEditor = false) {
    if (s.job !== '팔라딘' || !boss) return;
    const r = s.rotation;
    if (r.chargeBoss === boss) return;
    const { main } = chargeInfo(r);
    const thunder = r.thunderCharge !== false;
    const explicit = r.holyCharge != null || r.thunderCharge != null || r.flameCharge || r.blizzardCharge;
    // 계산기에 직접 넘긴 차지 설정도 지원한다.
    if (!fromEditor && !r.chargeBoss && explicit) return;
    const choices = { ...r.chargesByBoss };
    if (r.chargeBoss) choices[r.chargeBoss] = { main, thunder };
    else if (explicit && (main !== 'holyCharge' || !thunder)) choices[boss] = { main, thunder };
    const saved = choices[boss];
    const pink = boss === '핑크빈' || boss === '카오스 핑크빈';
    chooseCharge(r, saved?.main ?? (pink ? '' : 'holyCharge'));
    r.thunderCharge = saved?.thunder ?? true;
    r.chargeBoss = boss;
    r.chargesByBoss = choices;
  }
  function prepare(s) {
    prepareSummons(s);
    const names = cycle.labels(s.job);
    const r = s.rotation;
    cycle.upgrade(s.job, r);
    if (!validCount(r.targetCount)) r.targetCount = 1;
    r.book.forEach((sk, i) => {
      const name = names[i];
      if (!validCount(sk.limit)) sk.limit = name === '메테오' && isMage(s.job) ? 10 : (limits[name] ?? 1);
      if (!Number.isFinite(sk.retain) || sk.retain < 0 || sk.retain > 200)
        sk.retain = ['페럴라이즈', '체인 라이트닝'].includes(name) ? 70 : 100;
      if (!elements.includes(sk.element)) sk.element = skillTypes[names[i]] || '무속성';
    });
    if (s.job === '아란') {
      r.optimize ??= false;
      if (!Number.isInteger(r.comboStart) || r.comboStart < 0 || r.comboStart > 30000)
        r.comboStart = s.self.combo === 100 ? 0 : s.self.combo;
      r.comboUnit = r.comboUnit === 'cast' ? 'cast' : 'hit';
      r.barrier = r.barrier === true;
      r.barrierStart = r.barrierStart === 'later' ? 'later' : 'ready';
      if (!Number.isInteger(r.barrierMs) || r.barrierMs < 0 || r.barrierMs > 120000) r.barrierMs = 2700;
    }
    if (s.job === '캡틴') {
      r.homing = r.homing !== false;
      if (!Number.isFinite(r.homingUptime) || r.homingUptime < 0 || r.homingUptime > 100) r.homingUptime = 100;
    }
    if (s.job === '다크나이트') {
      r.achilles = r.achilles === true;
      r.berserk = r.berserk !== false;
    }
    r.resetElement = r.resetElement ?? isMage(s.job);
    if (s.job !== '팔라딘') return;
    const info = chargeInfo(r);
    chooseCharge(r, info.main);
    r.thunderCharge = r.thunderCharge !== false;
    if (!info.types.length) {
      if (names[r.primary] === '어드밴스드 차지') r.primary = '0';
      if (r.primary === r.secondary || names[r.secondary] === '어드밴스드 차지')
        r.secondary = r.primary === '0' ? '1' : '0';
    }
  }
  function resistance({ boss, phase2 = false, holy = true } = {}) {
    if (boss === '핑크빈' || boss === '카오스 핑크빈')
      return {
        physical: true,
        types: ['성', '불', '얼음', '암흑'],
        text: '물리·성·불·얼음·암흑 반감 · 독·전기 제외',
      };
    if (boss === '카오스 자쿰' || boss === '카텔')
      return { physical: false, types: ['성', '불', '얼음', '전기', '독'], text: '성·불·얼음·전기·독 반감' };
    if (boss === '두꺼비' && phase2)
      return {
        physical: false,
        types: holy ? ['성'] : [],
        text: '2페이즈 이후 성속성 반감 미확인 · ' + (holy ? '가정 적용' : '가정 해제'),
      };
    return { physical: false, types: [], text: boss === '두꺼비' ? '1페이즈 · 반감 없음' : '반감 없음' };
  }
  function attack(s, skill, rule) {
    const r = s.rotation;
    const sword = s.job === '팔라딘' ? chargeInfo(r) : null;
    const charge = sword?.multiplier ?? (s.job === '다크나이트' && r.berserk ? 2 : 1);
    const types = sword ? sword.types : [skill.element];
    if (s.job === '아란') types.splice(0, types.length, P.snowCharge(s).active ? '얼음' : '무속성');
    const blocked = types.filter((el) => rule.types.includes(el));
    const reset = isMage(s.job) && r.resetElement && blocked.length > 0;
    const physical = P.jobs[s.job][0] !== 'INT' && !sword?.types.length;
    const reasons = [...(physical && rule.physical ? ['물리'] : []), ...(reset ? [] : blocked)];
    const element = types.filter((x) => x !== '무속성').join('·') || (physical ? '물리' : '무속성');
    const multiplier = reasons.length ? 0.5 : 1;
    const status = reset
      ? element + ' 속성 해제 · 반감 회피'
      : reasons.length
        ? reasons.join('·') + ' 반감 50%'
        : element + ' · 반감 없음';
    return { charge, multiplier, status: sword && !physical ? '마법 판정 · ' + status : status };
  }
  // 아란은 연계의 각 동작을 끝낼 때 직전 중첩으로 공격하고, 적중한 만큼 다음 동작의 콤보를 올린다.
  const swingOrder = (primary) => primary === '1' ? [2, 3, 1] : primary === '0' ? [2, 3, 1, 0] : [];
  function swingTimeline(steps, r) {
    const hour = 3600000;
    const cycleMs = steps.reduce((sum, step) => sum + step.timing.total, 0);
    const gain = steps.reduce((sum, step) => sum + step.gain, 0);
    const continuous = steps.every(step => step.timing.total <= 7000);
    let combo = r.comboStart, time = 0;
    let capMs = combo >= 100 ? 0 : null;
    let ready = r.barrierStart === 'later' ? 300000 : 0;
    const barrierTimes = [];
    const totals = steps.map(() => Array(11).fill(0));
    const minute = steps.map(() => Array(11).fill(0));
    while (time < hour) {
      // 연계를 마친 뒤 200콤보 이상에서 사용한다. 남은 콤보 전체가 사라지고 시전 중엔 공격하지 않는다.
      if (r.barrier && time >= ready && combo >= 200) {
        barrierTimes.push(time);
        combo = 0;
        ready = time + 300000;
        time += r.barrierMs;
        if (time >= hour) break;
      }
      // 다음 배리어 사용 가능 시점을 넘겨 건너뛰지 않는다.
      if (continuous && combo >= (r.barrier ? 200 : 100) && time >= 60000) {
        const until = r.barrier ? Math.min(ready, hour) : hour;
        const cycles = Math.floor((until - time) / cycleMs);
        if (cycles > 0) {
          for (const row of totals) row[10] += cycles;
          time += cycles * cycleMs;
          combo = Math.min(30000, combo + cycles * gain);
          continue;
        }
      }
      for (let j = 0; j < steps.length; j++) {
        const step = steps[j];
        time += step.timing.total;
        if (time > hour) break;
        if (step.timing.total > 7000) combo = 0;
        const stack = Math.min(10, Math.floor(combo / 10));
        totals[j][stack]++;
        if (time <= 60000) minute[j][stack]++;
        combo = Math.min(30000, combo + step.gain);
        if (combo >= 100 && capMs === null) capMs = time;
      }
    }
    return { totals, minute, cycleMs, gain, capMs, barrierTimes };
  }
  function evaluateSwings(s, defense, lines, enabled, target, count, order) {
    const r = s.rotation, speed = cycle.speedModel(s, enabled).stage;
    const steps = order.map(i => {
      const sk = r.book[i];
      const gain = Math.min(count, sk.limit) * (r.comboUnit === 'hit' ? sk.hits : 1);
      return { i, gain, timing: cycle.actionTime(s, i, speed) };
    });
    const timeline = swingTimeline(steps, r);
    // 각 스킬과 중첩 상태의 피해를 한 번만 계산한다. 공격력과 크확을 따로 평균 내서 곱하지 않는다.
    let firstMinute = 0, normal = 0, burst = 0, stackSum = 0, casts = 0;
    let first;
    const parts = steps.map(({ i, timing }, j) => {
      const book = r.book.slice();
      book[i] = { ...book[i], cool: 0 };
      const rotation = { ...r, book, primary: String(i), secondary: String(i) };
      const uses = timeline.totals[j].reduce((sum, n) => sum + n, 0);
      const critical = { chance: 0, average: 0, excess: 0, cd: 0, coefficient: 0 };
      let part, damage = 0, raw = 0, coeff = 0;
      timeline.totals[j].forEach((times, stage) => {
        if (!times) return;
        const spec = { ...s, rotation, self: { ...s.self, combo: 10 * stage } };
        const result = evaluateStatic(spec, defense, lines, enabled, target, count);
        first ??= result;
        part = result.parts[0];
        const seconds = timing.total / 1000;
        const weight = seconds * times / 3600;
        firstMinute += part.damage * seconds * timeline.minute[j][stage] / 60;
        damage += part.damage * weight;
        raw += part.raw * weight;
        coeff += part.coeff * weight;
        normal += result.a.normal * weight;
        burst += result.a.burst * weight;
        stackSum += stage * times;
        casts += times;
        for (const key of Object.keys(critical)) critical[key] += part.critical[key] * times / uses;
      });
      return { ...part, main: i === Number(r.primary), rate: uses / 3600, critical, damage, raw, coeff };
    });
    const sum = fn => parts.reduce((total, p) => total + fn(p), 0);
    const index = sum(p => p.damage);
    for (const p of parts) p.share = index ? p.damage * 100 / index : 0;
    const main = parts.at(-1);
    const a = { ...first.a, index, normal, burst, delay: main.delay,
      critical: { main: main.critical, sub: parts[0].critical },
      perSec: sum(p => p.coeff * p.multiplier) };
    const avgStacks = stackSum / casts;
    const delta = avgStacks - a.own.stacks;
    a.power += delta * (enabled && s.buffs.echo ? 1 + s.effects.echo / 100 : 1);
    a.own = { ...a.own, power: a.own.power + delta, stacks: avgStacks, crit: avgStacks * 6, cd: avgStacks * 10 };
    a.crit = sum(p => p.critical.average * p.rate) / sum(p => p.rate);
    a.cd = sum(p => p.critical.cd * p.rate) / sum(p => p.rate);
    const { gain, cycleMs, capMs, barrierTimes } = timeline;
    return { a, body: index, summon: 0, parts, hits: sum(p => p.n * p.hits * p.rate),
      rule: first.rule, unreduced: sum(p => p.raw), combo: { firstMinute, gain, cycleMs, capMs, barrierTimes } };
  }
  function evaluate(s, defense, lines, enabled, target, count) {
    if (s.job === '아란') {
      const order = swingOrder(s.rotation.primary);
      if (order.length) return evaluateSwings(s, defense, lines, enabled, target, count, order);
      s = { ...s, self: { ...s.self, combo: s.rotation.comboStart } };
    }
    return evaluateStatic(s, defense, lines, enabled, target, count);
  }
  function evaluateStatic(s, defense, lines, enabled, target, count) {
    const a = P.calculate(s, defense, lines, enabled),
      plan = cycle.plan(s, enabled),
      names = cycle.labels(s.job);
    const rule = resistance(target);
    const hits = plan.main.hits * plan.mainRate + plan.sub.hits * plan.subRate;
    const fixed = hits * a.extraPerHit;
    const parts = [true, false]
      .map((main) => {
        const idx = main ? plan.p : plan.q,
          sk = main ? plan.main : plan.sub,
          rate = main ? plan.mainRate : plan.subRate;
        const critical = main ? a.critical.main : a.critical.sub;
        const coeff = a.selfFactor * critical.coefficient * rate;
        const effect = attack(s, sk, rule);
        const { n, weight: baseWeight } = coverage(names[idx], sk, count, s.characterLevel);
        // 호밍이 걸린 첫 대상에만 적용한다. 고정 추가 피해와 소환수는 제외한다.
        const homing = s.job === '캡틴' && s.rotation.homing ? 0.2 * s.rotation.homingUptime / 100 : 0;
        const weight = baseWeight + homing;
        if (homing) effect.status += ' · 호밍 1타깃 +' + Number((homing * 100).toFixed(2)) + '%';
        const before = ((a.index - fixed) * coeff * weight) / a.perSec + rate * sk.hits * n * a.extraPerHit;
        const raw = before * effect.charge;
        return {
          name: names[idx],
          critical,
          n,
          weight,
          limit: sk.limit,
          main,
          rate,
          baseHits: sk.hits,
          hits: sk.hits * (a.own.shadow ? 2 : 1),
          timing: main ? plan.mainTime : plan.subTime,
          delay: main ? plan.delay : plan.subDelay,
          ...effect,
          coeff: coeff * effect.charge * weight,
          raw,
          damage: raw * effect.multiplier,
        };
      })
      .filter((p) => p.rate > 0);
    const sum = (fn) => parts.reduce((n, p) => n + fn(p), 0);
    const perSec = sum((p) => p.coeff * p.multiplier);
    const adjustedFixed = sum((p) => p.baseHits * p.rate * p.n * a.extraPerHit * p.charge * p.multiplier);
    const reduce = (value) => ((value - fixed) * perSec) / a.perSec + adjustedFixed;
    const body = sum((p) => p.damage);
    const pets = s.rotation.summons
      .filter((p) => p.enabled && p.uptime > 0)
      .map((p) => summonPart(s, p, a, defense, count, rule));
    parts.push(...pets);
    const index = sum((p) => p.damage);
    for (const p of parts) p.share = index > 0 ? (100 * p.damage) / index : 0;
    return {
      body,
      summon: index - body,
      a: { ...a, index, perSec,
        normal: reduce(a.normal) + sum((p) => p.normal || 0),
        burst: reduce(a.burst) + sum((p) => p.burst || 0) },
      hits: sum((p) => p.n * p.rate * p.hits),
      parts,
      unreduced: sum((p) => p.raw),
      rule,
    };
  }
  // 모드 보정은 저장된 계수에 한 번만 더한다. 주력기와 보조기를 맞바꿔도 같은 스킬에 적용한다.
  function modeSpec(base, enabled) {
    if (!enabled || base.job !== '다크나이트') return base;
    const r = base.rotation;
    return {
      ...base,
      crit: base.crit + 10,
      rotation: {
        ...r,
        book: r.book.map((sk, i) =>
          i === 0
            ? { ...sk, skill: sk.skill + 10, limit: 1 }
            : i === 1
              ? { ...sk, skill: sk.skill + 50 }
              : sk,
        ),
      },
    };
  }
  // 비교 후보는 지속 사용 가능한 기본 스킬과 직접 지정한 조합이다.
  // 변신 전용기, 콤보 소모기, 설치기, 직접 입력 예시는 임의로 연속 시전하지 않는다.
  function alternatives(base) {
    const { job, rotation: r } = base;
    const names = cycle.labels(job);
    const candidates = [r];
    const add = (primary, secondary) => {
      if (primary === r.primary) return;
      if (primary === secondary) secondary = primary === '0' || job === '바이퍼' ? '1' : '0';
      candidates.push({ ...r, primary, secondary });
    };
    if (job === '바이퍼') add('auto', '1');
    for (const [i, name] of names.slice(0, -2).entries()) {
      if (['패닉', '생츄어리', '플레임 기어', '스나이핑'].includes(name)) continue;
      if (job === '바이퍼' && i < 2) continue;
      if (job === '아란' && i > 1) continue;
      if (name === '어드밴스드 차지' && !chargeInfo(r).types.length) continue;
      add(String(i), job === '신궁' ? '0' : job === '바이퍼' ? '1' : i === 0 ? '1' : '0');
    }
    return candidates;
  }
  // 잠재의 기본 연계는 유지한다. 다른 스킬은 지속 시전할 수 있는 경우에만 단독으로 비교한다.
  function weaponChoices(s) {
    const names = cycle.labels(s.job);
    const r = cycle.initial(s.job);
    if (s.job === '아란') r.primary = '0';
    const sequence = s.job === '바이퍼' ? '데몰리션 + 피스트 (자동 전환)'
      : s.job === '신궁' ? '스트레이프 4회 + 스나이핑 1회' : names[r.primary];
    const choices = [{ key: 'default', name: sequence }];
    names.slice(0, -2).forEach((name, i) => {
      if (r.book[i].cool || ['패닉', '플레임 기어'].includes(name) || name === sequence) return;
      if (name === '어드밴스드 차지' && !chargeInfo(s.rotation).types.length) return;
      choices.push({ key: String(i), name: name + ' 단독' });
    });
    return choices;
  }
  function weaponSpec(s, target) {
    const rotation = cycle.initial(s.job);
    if (s.job === '아란') Object.assign(rotation, { primary: '0', secondary: '1' });
    const r = s.rotation,
      rule = resistance(target);
    if (s.job === '섀도어') {
      rotation.darkSight = r.darkSight ?? true;
    }
    // 8/28 마스터 계수는 공통이지만 두 직업의 스트레이프 입력은 독립적으로 유지한다.
    const strafe = cycle.labels(s.job).indexOf('스트레이프');
    if (strafe >= 0) {
      const { skill, hits } = r.book[strafe];
      Object.assign(rotation.book[strafe], { skill, hits });
    }
    const base = { ...s, weaponComparison: true, rule, rotation };
    const key = s.self.weaponSkill;
    if (key && key !== 'default' && weaponChoices(s).some((choice) => choice.key === key)) {
      rotation.primary = key;
      rotation.secondary = key;
    }
    if (s.job === '바이퍼') {
      // 변신 설정은 이 탭에 저장한 값을 반영한다.
      for (const key of ['crit', 'cd', 'duration', 'reuse']) rotation[key] = r[key] ?? rotation[key];
    }
    if (s.job === '다크나이트') {
      base.weaponFactor = r.berserk === false ? 1 : 2;
      return modeSpec(base, r.achilles);
    }
    if (s.job === '팔라딘') {
      const source = { ...s, rotation: { ...s.rotation } };
      selectChargeBoss(source, target?.boss);
      const effect = attack(source, rotation.book[0], rule);
      base.weaponFactor = effect.charge * effect.multiplier;
    }
    return base;
  }
  // 결과표와 비교용 단일 수치가 같은 연계 선택 기준을 쓴다.
  function combatSetup(base, target, includeAlternatives) {
    selectChargeBoss(base, target?.boss);
    prepare(base);
    const r = base.rotation;
    base = { ...base, rule: resistance(target), separateResistance: true };
    const variants = includeAlternatives || r.optimize ? alternatives(base) : [r];
    const specs = variants.map(rotation => modeSpec({ ...base, rotation }, r.achilles));
    return { base, variants, specs, count: r.targetCount, optimize: r.optimize === true };
  }
  function scoreTarget(setup, defense, lines, target, count) {
    const { specs, variants, optimize } = setup;
    const results = specs.map(s => evaluate(s, defense, lines, true, target, count));
    const options = results.map(({ parts, a }, index) => ({
      name: parts.filter(p => !p.summon).map(p => p.name).join(' + '),
      total: a.index,
      primary: variants[index].primary,
      secondary: variants[index].secondary,
      index,
    }));
    const best = options.reduce((a, b) => (b.total > a.total * (1 + 1e-12) ? b : a));
    const active = optimize ? best : options[0];
    return { ...results[active.index], options, active, best, manual: options[0] };
  }
  // 메용과 크확 비교는 현재 타깃의 결과만 필요하다.
  function selectedDamage(spec, defense, lines, target) {
    const setup = combatSetup(spec, target, false);
    return scoreTarget(setup, defense, lines, target, setup.count).a;
  }
  function report(spec, defense, lines, target) {
    const setup = combatSetup(spec, target, true);
    const { base, variants, specs, count, optimize } = setup;
    const r = base.rotation;
    const values = Array.from({ length: 15 }, (_, i) => scoreTarget(setup, defense, lines, target, i + 1));
    const selected = values[count - 1],
      k = selected.active.index;
    const s = specs[k];
    if (selected.combo) {
      const alternate = evaluate({ ...s, rotation: { ...s.rotation, barrier: !r.barrier } },
        defense, lines, true, target, count);
      const [on, off] = r.barrier ? [selected, alternate] : [alternate, selected];
      selected.combo.barrier = { on: on.a.index, off: off.a.index, times: on.combo.barrierTimes };
    }
    // 선택된 연계와 나머지 버프를 고정하고 윈드 부스터 한 가지만 비교한다.
    const windCase = (wind) => {
      const test = { ...s, buffs: { ...s.buffs, wind } };
      const plan = cycle.plan(test);
      const total = s.buffs.wind === wind ? selected.a.index :
        evaluate(test, defense, lines, true, target, count).a.index;
      return { total, stage: plan.speed, delay: plan.delay, count: plan.count, snipe: plan.snipe };
    };
    const wind = s.job === '신궁' ? { off: windCase(false), on: windCase(true) } : null;
    // 같은 장비와 선택된 스킬로 회피 빈도만 바꾼다. 예시가 입력값을 덮지 않는다.
    const evadeCases = cycle.evadeSkills[s.job] ? [0, 15, 30, 60].map(rate => {
      const self = { ...s.self, evadeMode: 'rate', evadesPerMinute: rate };
      const result = evaluate({ ...s, self }, defense, lines, true, target, count);
      return { rate, total: result.a.index, share: cycle.evadeWindow(rate) };
    }) : null;
    let knight = null;
    if (s.job === '다크나이트') {
      const index = (on) =>
        evaluate(modeSpec({ ...base, rotation: variants[k] }, on), defense, lines, true, target, count).a
          .index;
      const [buster, thresher] = s.rotation.book;
      knight = {
        on: index(true),
        off: index(false),
        buster: buster.skill,
        limit: buster.limit,
        thresher: thresher.skill,
      };
    }
    const comparisons = values.map(({ a, best, manual, active }, i) => ({
      count: i + 1,
      total: a.index,
      average: a.index / (i + 1),
      ratio: a.index / values[0].a.index,
      best,
      manual,
      active,
    }));
    return {
      ...selected,
      wind,
      evadeCases,
      knight,
      count,
      comparisons,
      optimize,
      fixed: cycle.plan(s).main.fixed,
      off: evaluate(s, defense, lines, false, target, count).a,
    };
  }
  // 크확만 늘린 가상 비교. 잠재 교체나 저장 없이, 자동 선택이면 바뀐 타깃별 최적 조합까지 다시 평가한다.
  function criticalGain(spec, defense, lines, target, current, dps) {
    const line = P.table(spec.level, spec.grade).first.find((o) => o.key === 'crit');
    function gain(value) {
      const next = [...lines, { key: 'crit', value }];
      const result = dps ? selectedDamage(spec, defense, next, target) : P.calculate(spec, defense, next);
      return current.index > 0 ? P.change(result, current) : 0;
    }
    return { one: gain(1), points: line.value, line: gain(line.value) };
  }
  return { swingOrder, swordCharges, chooseCharge, chargeInfo, selectChargeBoss, weaponSpec, weaponChoices, distributed, key, weaponKey, read, autoPotential, setPotentialMode, syncPotential, report, selectedDamage, prepare, elements, resistance, isMage, criticalGain };
})();
if (typeof module !== 'undefined') module.exports = SkillDPS;
