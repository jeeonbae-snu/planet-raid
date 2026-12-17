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
    '플레임 휠': 6,
    블레이즈: 6,
  };
  const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= 15;
  const distributed = (name) => ['파이널 블로우', '트리플 스윙'].includes(name);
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
  function prepare(s) {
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
    if (s.job === '다크나이트') {
      r.achilles = r.achilles === true;
      r.berserk = r.berserk !== false;
    }
    r.resetElement = r.resetElement ?? isMage(s.job);
    r.holyCharge = r.holyCharge ?? true;
    r.thunderCharge = r.thunderCharge ?? true;
    if (s.job === '팔라딘' && !r.thunderCharge && !r.holyCharge) {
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
    const pal = s.job === '팔라딘',
      electric = pal && r.thunderCharge,
      holy = pal && r.holyCharge;
    const charge = (electric ? 1.25 : 1) * (holy ? 1.5 : 1) * (s.job === '다크나이트' && r.berserk ? 2 : 1);
    const types = pal ? [...(holy ? ['성'] : []), ...(electric ? ['전기'] : [])] : [skill.element];
    if (s.job === '아란') types.splice(0, types.length, P.snowCharge(s).active ? '얼음' : '무속성');
    const blocked = types.filter((el) => rule.types.includes(el));
    const reset = isMage(s.job) && r.resetElement && blocked.length > 0;
    const physical = P.jobs[s.job][0] !== 'INT' && !electric && !holy;
    const reasons = [...(physical && rule.physical ? ['물리'] : []), ...(reset ? [] : blocked)];
    const element = types.filter((x) => x !== '무속성').join('·') || (physical ? '물리' : '무속성');
    const multiplier = reasons.length ? 0.5 : 1;
    const status = reset
      ? element + ' 속성 해제 · 반감 회피'
      : reasons.length
        ? reasons.join('·') + ' 반감 50%'
        : element + ' · 반감 없음';
    return { charge, multiplier, status };
  }
  function evaluate(s, defense, lines, enabled, target, count) {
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
        const { n, weight } = coverage(names[idx], sk, count, s.characterLevel);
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
    const index = sum((p) => p.damage);
    for (const p of parts) p.share = index > 0 ? (100 * p.damage) / index : 0;
    return {
      a: { ...a, index, perSec, normal: reduce(a.normal), burst: reduce(a.burst) },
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
      if (name === '어드밴스드 차지' && !r.holyCharge && !r.thunderCharge) continue;
      add(String(i), job === '신궁' ? '0' : job === '바이퍼' ? '1' : i === 0 ? '1' : '0');
    }
    return candidates;
  }
  // 잠재의 기본 연계는 유지한다. 다른 스킬은 지속 시전할 수 있는 경우에만 단독으로 비교한다.
  function weaponChoices(s) {
    const names = cycle.labels(s.job);
    const r = cycle.initial(s.job);
    const sequence = s.job === '바이퍼' ? '데몰리션 + 피스트 (자동 전환)'
      : s.job === '신궁' ? '스트레이프 + 스나이핑' : names[r.primary];
    const choices = [{ key: 'default', name: sequence }];
    names.slice(0, -2).forEach((name, i) => {
      if (r.book[i].cool || ['패닉', '플레임 기어'].includes(name) || name === sequence) return;
      if (name === '어드밴스드 차지' && s.rotation.holyCharge === false && s.rotation.thunderCharge === false) return;
      choices.push({ key: String(i), name: name + ' 단독' });
    });
    return choices;
  }
  function weaponSpec(s, target) {
    const rotation = cycle.initial(s.job);
    const r = s.rotation,
      rule = resistance(target);
    // 잠재 비교에는 윈드 부스터를 적용하지 않는다. DPS 탭의 설정은 그대로 둔다.
    const base = { ...s, buffs: { ...s.buffs, wind: false }, rule, rotation };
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
      const effect = attack(
        {
          ...s,
          rotation: { ...r, holyCharge: r.holyCharge !== false, thunderCharge: r.thunderCharge !== false },
        },
        rotation.book[0],
        rule,
      );
      base.weaponFactor = effect.charge * effect.multiplier;
    }
    return base;
  }
  function report(base, defense, lines, target) {
    prepare(base);
    const r = base.rotation,
      count = r.targetCount,
      optimize = r.optimize === true;
    base = { ...base, rule: resistance(target), separateResistance: true };
    const variants = alternatives(base);
    const specs = variants.map((rotation) => modeSpec({ ...base, rotation }, r.achilles));
    const values = Array.from({ length: 15 }, (_, i) => {
      const results = specs.map((s) => evaluate(s, defense, lines, true, target, i + 1));
      const options = results.map(({ parts, a }, index) => ({
        name: parts.map((p) => p.name).join(' + '),
        total: a.index,
        primary: variants[index].primary,
        secondary: variants[index].secondary,
        index,
      }));
      const best = options.reduce((a, b) => (b.total > a.total * (1 + 1e-12) ? b : a));
      const active = optimize ? best : options[0];
      return { ...results[active.index], options, active, best, manual: options[0] };
    });
    const selected = values[count - 1],
      k = selected.active.index;
    const s = specs[k];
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
      const result = dps ? report(spec, defense, next, target).a : P.calculate(spec, defense, next);
      return current.index > 0 ? P.change(result, current) : 0;
    }
    return { one: gain(1), points: line.value, line: gain(line.value) };
  }
  return { weaponSpec, weaponChoices, distributed, key, weaponKey, read, report, prepare, elements, resistance, isMage, criticalGain };
})();
if (typeof module !== 'undefined') module.exports = SkillDPS;
