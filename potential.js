'use strict';
// 미라클 큐브 무기 옵션 및 직업별 비교 모델. 전투 스펙 기본값은 모두 편집용 예시.
const Potential = (() => {
  const cycle = typeof module !== 'undefined' ? require('./skills.js') : SkillCycle;
  const abilities = typeof module !== 'undefined' ? require('./ability.js') : Abilities;
  const names = { U: '유니크', E: '에픽', R: '레어', N: '노멀' };
  const lower = { U: 'E', E: 'R', R: 'N' };
  const stats = ['STR', 'DEX', 'INT', 'LUK'];
  const victory = {
    none: ['없음', 0, 0],
    horn: ['혼벞', 30, 40],
    pink: ['핑벞', 35, 45],
    ghost: ['요괴벞', 40, 50],
    lion: ['반레온벞', 45, 60],
  };
  function pool(level, grade) {
    if (!Number.isInteger(level) || level < 1 || level > 300 || !Object.hasOwn(names, grade))
      throw Error('무기 조건을 확인하세요.');
    const step = level >= 75 ? 3 : level >= 35 ? 2 : 1;
    // 공식 미라클 큐브 무기 표. 고정 수치 경계와 보공30의 100제 경계가 다르다.
    const base = 1 + [25, 45, 65, 85, 105].filter((min) => level >= min).length;
    const flat = { U: base * 2 + 4, E: base * 2 + 2, R: base * 2, N: base }[grade];
    const pct = { U: 3, E: 2, R: 1, N: 0 }[grade] * step;
    const result = [];
    const add = (key, label, short, value, isPercent = true) => {
      const id = grade + '-' + key + (key === 'boss' ? value : '');
      result.push({
        id,
        key,
        grade,
        label,
        short,
        value,
        text: label + (isPercent ? ' ' + value + '%' : ' +' + value),
      });
    };
    if (grade === 'U' && level >= 100) add('boss', '보공', '보', 30);
    if (grade === 'U' && level >= 50) add('boss', '보공', '보', 20);
    if (grade !== 'N' && level >= (grade === 'R' ? 30 : 50))
      add('ignore', '방무', '방', grade === 'U' ? 30 : 15);
    if (pct) add('total', '총뎀', '총', pct);
    for (const [key, label, short] of [
      ['atk', '공격력', '공'],
      ['magic', '마력', '마'],
      ...stats.map((s, i) => [s, s, ['힘', '덱', '인', '럭'][i]]),
    ]) {
      if (pct) add(key + 'Pct', label, short, pct);
      add(key, label, short, flat, false);
    }
    if (pct) {
      add('crit', '크확', '크', grade === 'U' ? pct : grade === 'E' ? 8 : 4);
      if (grade === 'R') add('all', '올스탯', '올', Math.min(5, base), false);
      else add('allPct', '올스탯', '올', grade === 'U' ? step * 2 : step);
    }
    if (grade === 'E') {
      add('hp', 'HP', '체', pct);
      add('mp', 'MP', '엠', pct);
    }
    return result;
  }
  function table(level, grade) {
    const first = pool(level, grade),
      rest = [...first, ...pool(level, lower[grade])];
    // 레어·에픽 방무 15%처럼 값이 같아도 등급과 줄 위치는 보존.
    return { first, rest, byId: new Map(rest.map((o) => [o.id, o])), count: first.length * rest.length ** 2 };
  }
  const slots = (t, i) => (i ? t.rest : t.first);
  function compatible(t, ids) {
    return [0, 1, 2].map((i) => {
      const allowed = slots(t, i);
      const old = ids[i];
      if (allowed.some((o) => o.id === old)) return old;
      if (old === 'U-boss30' && t.byId.has('U-boss20')) return 'U-boss20';
      return '';
    });
  }
  // 1줄은 장비 등급, 2·3줄은 같은 등급 또는 한 단계 아래. 순서만 다른 행의 개수를 합산한다.
  function combinations(t) {
    // rest의 앞부분이 첫 줄 후보다. 정렬된 위치 i ≤ j ≤ k만 만들면 순서만 다른 조합을 다시 방문하지 않는다.
    const groups = [];
    const first = t.first.length, pool = t.rest;
    for (let i = 0; i < first; i++) {
      for (let j = i; j < pool.length; j++) {
        for (let k = j; k < pool.length; k++) {
          const lines = [pool[i], pool[j], pool[k]];
          const high = k < first ? 3 : j < first ? 2 : 1;
          // 가능한 첫 줄 수 × 나머지 두 줄의 순서 수. 같은 옵션이 있으면 중복 순열을 뺀다.
          const ways = i === k ? 1 : i === j || j === k ? high : high * 2;
          const id = lines.map(o => o.id).sort().join('|');
          groups.push({ lines, id, ways, high });
        }
      }
    }
    return groups;
  }
  // 주스탯, 부스탯, 무기상수, 기본 무기, 부스터 적용 전 공속 단계, 크확, 크뎀.
  const jobs = {
    히어로: ['STR', 'DEX', 4.6, '니플하임', 6, 0, 0],
    팔라딘: ['STR', 'DEX', 4, '엑서큐서너스', 5, 0, 0],
    다크나이트: ['STR', 'DEX', 5, '알슈피스', 6, 0, 0],
    '아크메이지(불·독)': ['INT', null, 1, '에아스 핸드', 6, 0, 0],
    '아크메이지(썬·콜)': ['INT', null, 1, '에아스 핸드', 6, 0, 0],
    비숍: ['INT', null, 1, '에아스 핸드', 6, 0, 0],
    보우마스터: ['DEX', 'STR', 3.4, '엔가우', 6, 50, 110],
    신궁: ['DEX', 'STR', 3.6, '블랙뷰티', 6, 50, 110],
    나이트로드: ['LUK', null, 5, '람피온', 4, 50, 100],
    섀도어: ['LUK', 'DEX', 3.6, '페스카즈', 4, 0, 0],
    바이퍼: ['STR', 'DEX', 4.8, '에퀴녹스', 5, 5, 5],
    캡틴: ['DEX', 'STR', 3.6, '블라인드니스', 5, 0, 0],
    소울마스터: ['STR', 'DEX', 4.6, '니플하임', 6, 0, 0],
    플레임위자드: ['INT', null, 1, '에아스 핸드', 6, 0, 0],
    윈드브레이커: ['DEX', 'STR', 3.4, '엔가우', 6, 40, 100],
    나이트워커: ['LUK', null, 5, '람피온', 4, 50, 100],
    스트라이커: ['STR', 'DEX', 4.8, '에퀴녹스', 5, 0, 0],
    아란: ['STR', 'DEX', 5, '보라색 서핑보드', 5, 10, 100],
    에반: ['INT', null, 1, '에아스 핸드', 6, 30, 50],
  };
  const legacyWeaponBase = {
    니플하임: 114,
    엑서큐서너스: 112,
    알슈피스: 116,
    '에아스 핸드': 142,
    엔가우: 109,
    블랙뷰티: 112,
    람피온: 56,
    페스카즈: 109,
    에퀴녹스: 86,
    블라인드니스: 86,
    디에스이라에: 116,
  };
  const timeless = {
    니플하임: 112,
    엑서큐서너스: 110,
    알슈피스: 114,
    '에아스 핸드': 140,
    엔가우: 107,
    블랙뷰티: 110,
    람피온: 56,
    페스카즈: 107,
    에퀴녹스: 84,
    블라인드니스: 84,
    디에스이라에: 114,
  };
  const ammoName = (job) =>
    ['나이트로드', '나이트워커'].includes(job) ? '표창' : job === '캡틴' ? '불릿' : '';
  const ammoExample = (job) => ({ 표창: 28, 불릿: 20 })[ammoName(job)] || 0;
  const exampleLevel = (job) => (job === '아란' ? 95 : 120);
  const swords = {
    one: { label: '한손검', name: '엑서큐서너스', factor: 4, speed: 5 },
    two: { label: '두손검', name: '니플하임', factor: 4.6, speed: 6 },
  };
  const defaultHand = (job) => job === '팔라딘' ? 'one' : ['히어로', '소울마스터'].includes(job) ? 'two' : '';
  const exampleWeapon = (job, hand = defaultHand(job)) =>
    job === '아란' ? 114 : timeless[hand ? swords[hand].name : jobs[job][3]] + 20 + ammoExample(job);
  const validSword = (o) => o && ['weapon', 'weaponStat', 'factor', 'speed'].every((k) =>
    Number.isFinite(o[k]) && o[k] >= (k === 'weaponStat' ? 0 : k === 'factor' ? 0.01 : 1) && o[k] <= 99999)
    && o.factor <= 20 && Number.isInteger(o.speed) && o.speed >= 2 && o.speed <= 9;
  function restoreSword(s) {
    const hand = defaultHand(s.job);
    for (const w of [s, s.swap]) {
      if (!w) continue;
      if (!hand) delete w.hand;
      else if (!Object.hasOwn(swords, w.hand)) w.hand = w === s ? hand : s.hand;
      if (!hand || !validSword(w.otherSword)) delete w.otherSword;
    }
  }
  // 공·주스탯·상수·공속은 검별로, 레벨·잠재는 현재/후보별로 유지한다.
  function switchSword(s, hand, swap = false) {
    const w = swap ? s.swap : s;
    if (!defaultHand(s.job) || !w || !Object.hasOwn(swords, hand) || hand === w.hand) return;
    const { weapon, weaponStat, speed, factor } = swap ? candidate(s) : s;
    const saved = w.otherSword;
    w.otherSword = { weapon, weaponStat, speed, factor };
    const next = saved || (swap ? (s.hand === hand ? s : s.otherSword) : null);
    w.hand = hand;
    w.weapon = next?.weapon ?? exampleWeapon(s.job, hand);
    w.weaponStat = next?.weaponStat ?? 0;
    if (!swap) {
      w.factor = next?.factor ?? swords[hand].factor;
      w.speed = next?.speed ?? swords[hand].speed;
    }
  }
  function applyBoard(s) {
    if (s.job !== '아란') return;
    s.level = exampleLevel(s.job);
    s.weapon = exampleWeapon(s.job);
    s.speed = jobs[s.job][4];
  }
  function migrateWeapon(profile) {
    const { upgrade, ...next } = profile;
    const name = next.job === '아란' ? '디에스이라에' : jobs[next.job][3];
    const oldExample = next.level === 120 && next.weapon === legacyWeaponBase[name] && upgrade === 20;
    if (upgrade != null) next.weapon = oldExample ? timeless[name] + 20 : next.weapon + upgrade;
    if (next.ammo == null) {
      next.ammo = ammoName(next.job) ? Math.min(next.extra, ammoExample(next.job)) : 0;
      next.weapon += next.ammo;
      next.extra -= next.ammo;
    }
    if (next.job === '아란' && !next.boardRevision) {
      // 보공30이 걸린 120제나 직접 입력한 무기는 예시로 덮어쓰지 않는다.
      if (
        next.level === 120 &&
        next.weapon === 134 &&
        next.speed === 4 &&
        ![...(next.current ?? []), ...(next.target ?? [])].some(Boolean)
      )
        applyBoard(next);
      next.boardRevision = true;
    }
    return next;
  }
  // 수치에는 무기와 탄환을 제외한다. 직접 입력 합계에 이미 들어 있는 축복은 공·마% 적용 전에 분리한다.
  const gearDefaults = () => ({
    mode: 'parts',
    gloves: 12,
    badge: 6,
    beads: 5,
    pendant: 5,
    face: 0,
    eye: 0,
    rings: 0,
    other: 0,
    total: null,
  });
  const blessing = (s) => s.bless * (jobs[s.job][0] === 'INT' ? 2 : 1);
  function gearAttack(s) {
    const g = s.equip;
    return g.mode === 'manual'
      ? g.total - blessing(s)
      : g.gloves + g.badge + g.beads + g.pendant + g.face + g.eye + g.rings + g.other;
  }
  const oldCrit = {
    히어로: [15, 30],
    팔라딘: [10, 0],
    다크나이트: [10, 0],
    '아크메이지(불·독)': [15, 30],
    '아크메이지(썬·콜)': [15, 30],
    비숍: [10, 0],
    섀도어: [20, 50],
    바이퍼: [10, 0],
    캡틴: [20, 40],
    소울마스터: [15, 30],
    플레임위자드: [15, 30],
    스트라이커: [20, 50],
  };
  // 과거 예시와 복구용 사본도 새 장비 체크 상태로 추론하지 않는다.
  function migrateCombat(s) {
    const old = oldCrit[s.job];
    if (!s.combatRevision && old) {
      if (s.crit === old[0]) s.crit = jobs[s.job][5];
      if (s.cd === old[1]) s.cd = jobs[s.job][6];
    }
    delete s.boss;
    delete s.ignore;
    delete s.total;
    delete s.legacyCombat;
    if (s.effects) {
      s.effects = { ...s.effects };
      for (const k of ['otherIgnore', 'otherBoss', 'otherTotal']) delete s.effects[k];
    }
    s.vonLeon = s.vonLeon === true;
    s.combatRevision = 'clean';
    return s;
  }
  function warrior(s) {
    const b = s.self,
      percent = b.mw === '30' ? 15 : b.mw === '20' ? 10 : 0;
    const amount = (ap) => Math.floor((ap * percent) / 100);
    const [main, sub] = jobs[s.job];
    return {
      percent,
      [main]: amount(b.mainAP),
      ...(sub ? { [sub]: amount(b.subAP) } : {}),
      ...(s.job === '섀도어' ? { STR: amount(b.thirdAP) } : {}),
    };
  }
  // 공·마는 장비 %와 분리한다. 추가 피해 배율과 AP는 별도로 처리한다.
  const bonuses = {
    히어로: ['어드밴스드 콤보 10개', 90, 'rate'],
    팔라딘: ['쉴드 마스터리 (방패 착용)', 20],
    보우마스터: ['보우 엑스퍼트', 10],
    신궁: ['크로스보우 엑스퍼트', 10],
    나이트로드: ['쉐도우 파트너', 60, 'shadow'],
    나이트워커: ['쉐도우 파트너', 50, 'shadow'],
    섀도어: ['챠크라 패시브', 20],
    캡틴: ['배틀쉽 탑승', 10],
    바이퍼: ['에너지 차지 완충', 20],
    스트라이커: ['에너지 차지 완충', 20],
    아란: ['하이 마스터리', 10],
    에반: ['드래곤 퓨리 (MP 50~80%)', 110],
    '아크메이지(불·독)': ['메디테이션', 20, 'meditation'],
    '아크메이지(썬·콜)': ['메디테이션', 20, 'meditation'],
    플레임위자드: ['메디테이션', 20, 'meditation'],
  };
  const periodNames = {
    히어로: '인레이지',
    보우마스터: '집중',
    에반: '오닉스의 축복',
    비숍: '인피니티',
    '아크메이지(불·독)': '인피니티',
    '아크메이지(썬·콜)': '인피니티',
  };
  function period(job) {
    if (periodNames[job] === '인피니티')
      return { on: true, interval: 300, power: 0, duration: 0, boss: 10, bossDuration: 40 };
    if (job === '에반') return { on: true, interval: 120, power: 50, duration: 60, boss: 0, bossDuration: 0 };
    const on = ['히어로', '보우마스터'].includes(job);
    return {
      on,
      interval: 360,
      power: on ? 30 : 0,
      duration: 360,
      boss: job === '히어로' ? 10 : 0,
      bossDuration: 60,
    };
  }
  function classEffect(s, victoryPower) {
    const cfg = bonuses[s.job],
      own = s.self;
    const isShip = s.job === '캡틴' && !['0', '2'].includes(s.rotation.primary);
    const value = own.active && cfg && !isShip ? own.value : 0;
    const kind = cfg?.[2];
    const stacks = s.job === '아란' ? Math.min(10, Math.floor(own.combo / 10)) : 0;
    const power = kind === 'meditation' ? Math.max(0, value - victoryPower) : kind ? 0 : value;
    return {
      stacks,
      power: power + stacks,
      crit: stacks * 6,
      cd: stacks * 10,
      multiplier: kind === 'shadow' || kind === 'rate' ? 1 + value / 100 : 1,
      shadow: kind === 'shadow' && value > 0,
    };
  }
  const selfDefaults = (job) => ({
    active: !!bonuses[job],
    value: bonuses[job]?.[1] || 0,
    combo: 100,
    evadeShare: 0,
    evadeMode: 'share',
    evadesPerMinute: 0,
    weaponSkill: 'default',
    snow: 'auto',
    mw: '30',
    mainAP: 1018,
    subAP: 4,
    thirdAP: 4,
    booster: !!cycle.boostNames[job],
    steps: job === '에반' ? 3 : job === '비숍' ? 0 : 2,
  });
  const shieldSlot = (s) => s.hand === 'one' || s.job === '섀도어' || jobs[s.job][0] === 'INT';
  function additionalGear(job, enabled = true) {
    return {
      ...(defaultHand(job) || job === '섀도어' || jobs[job][0] === 'INT'
        ? { shield: { enabled, stat: 20, pct: 21 } } : {}),
      ...(job === '에반' ? { dragon: { enabled, stat: 60 } } : {}),
    };
  }
  function restoreGearStats(s) {
    // 이전 프리셋에서 직접 입력한 합계는 추가 장비를 포함할 수 있다.
    const example = s.main === outfitStat(s.outfit) && s.mainPct === 180;
    const defaults = additionalGear(s.job, example || s.hand === 'two');
    for (const k of ['shield', 'dragon']) {
      if (!defaults[k]) {
        delete s[k];
        continue;
      }
      const previous = s[k];
      s[k] = defaults[k];
      if (typeof previous?.enabled === 'boolean') s[k].enabled = previous.enabled;
      for (const field of k === 'shield' ? ['stat', 'pct'] : ['stat']) {
        const v = previous?.[field];
        if (Number.isInteger(v) && v >= 0 && v <= (field === 'pct' ? 100 : 9999)) s[k][field] = v;
      }
    }
  }
  function gearStats(s) {
    const shield = shieldSlot(s) && s.shield?.enabled;
    const dragon = s.job === '에반' && s.dragon?.enabled;
    return {
      flat: (shield ? s.shield.stat : 0) + (dragon ? s.dragon.stat : 0),
      pct: shield ? s.shield.pct : 0,
    };
  }
  function restoreEquipment(p) {
    const s = migrateCombat(migrateWeapon(p));
    const defaults = selfDefaults(s.job);
    if (!s.self) {
      // 기존 저장 공속은 자체 부스터가 반영된 값. 이전 기본값은 무기 공속으로 교체한다.
      const isMagic = jobs[s.job][0] === 'INT';
      const raw = s.job === '아란' && s.level !== 95 ? 6 : jobs[s.job][4];
      const oldStage = isMagic ? 3 : s.job === '다크나이트' ? 5 : raw - defaults.steps;
      if (
        !p.boardRevision &&
        s.boardRevision &&
        s.level === 95 &&
        p.level === 120 &&
        p.weapon === 134 &&
        p.speed === 4
      )
        s.speed = 5;
      else if (s.speed === oldStage) s.speed = raw;
      else if (s.speed + defaults.steps <= 9) s.speed += defaults.steps;
      else defaults.booster = false;
    }
    if (s.self?.combo == null) {
      if (s.job === '아란' && s.crit === 45 && s.cd === 100) s.crit = 10;
      if (
        ['에반', '아크메이지(불·독)', '아크메이지(썬·콜)', '비숍'].includes(s.job) &&
        !s.periodic?.on &&
        !s.periodic?.power &&
        !s.periodic?.boss &&
        s.periodic?.interval === 360
      )
        s.periodic = period(s.job);
    }
    s.self = { ...defaults, ...s.self };
    if (!Number.isFinite(s.self.value) || s.self.value < 0 || s.self.value > 999)
      s.self.value = defaults.value;
    if (!Number.isInteger(s.self.combo) || s.self.combo < 0 || s.self.combo > 30000)
      s.self.combo = defaults.combo;
    if (!Number.isFinite(s.self.evadeShare) || s.self.evadeShare < 0 || s.self.evadeShare > 100)
      s.self.evadeShare = 0;
    if (!['rate', 'share'].includes(s.self.evadeMode)) s.self.evadeMode = 'share';
    if (!Number.isFinite(s.self.evadesPerMinute) || s.self.evadesPerMinute < 0 || s.self.evadesPerMinute > 600)
      s.self.evadesPerMinute = 0;
    if (!['auto', 'on', 'off'].includes(s.self.snow)) s.self.snow = 'auto';
    if (!['0', '20', '30'].includes(s.self.mw)) s.self.mw = defaults.mw;
    for (const key of ['mainAP', 'subAP', 'thirdAP'])
      if (!Number.isInteger(s.self[key]) || s.self[key] < 0 || s.self[key] > 9999)
        s.self[key] = defaults[key];
    if (!cycle.boostNames[s.job]) s.self.booster = false;
    if (!Number.isInteger(s.self.steps) || s.self.steps < 0 || s.self.steps > 3)
      s.self.steps = defaults.steps;
    const w = s.swap;
    if (
      w &&
      (!Number.isInteger(w.level) ||
        w.level < 1 ||
        w.level > 300 ||
        !['U', 'E', 'R'].includes(w.grade) ||
        !Number.isFinite(w.weapon) ||
        w.weapon < 1 ||
        w.weapon > 99999 ||
        !Number.isFinite(w.weaponStat) ||
        w.weaponStat < 0 ||
        w.weaponStat > 99999 ||
        !Array.isArray(w.lines) ||
        w.lines.length !== 3)
    )
      delete s.swap;
    restoreSword(s);
    restoreGearStats(s);
    const oldDefault = jobs[s.job][0] === 'INT' ? 90 : 68;
    if (!s.equip) {
      s.equip = gearDefaults();
      if (Number.isFinite(s.gear) && s.gear !== oldDefault) {
        s.equip.mode = 'manual';
        s.equip.total = s.gear + blessing(s);
      }
    }
    delete s.gear;
    const g = s.equip;
    g.face ??= 0;
    g.eye ??= 0;
    g.rings ??= 0;
    if (
      !['parts', 'manual'].includes(g.mode) ||
      !['gloves', 'badge', 'beads', 'pendant', 'face', 'eye', 'rings', 'other'].every(
        (k) => Number.isFinite(g[k]) && g[k] >= 0 && g[k] <= 9999,
      ) ||
      (g.total != null && (!Number.isFinite(g.total) || g.total < 0 || g.total > 99999)) ||
      (g.mode === 'manual' && (g.total == null || g.total < blessing(s)))
    )
      throw Error('장비 입력값을 확인하세요.');
    return s;
  }
  const outfitStat = (type) => (type === 'two' ? 4500 : 4000);
  function sample(job) {
    const [main, , factor, weapon, speed, crit, cd] = jobs[job];
    const outfit =
      main === 'LUK' || (main === 'STR' && !['바이퍼', '스트라이커'].includes(job)) ? 'two' : 'one';
    return {
      job,
      outfit,
      ...(defaultHand(job) ? { hand: defaultHand(job) } : {}),
      level: exampleLevel(job),
      ...(job === '아란' ? { boardRevision: true } : {}),
      grade: 'U',
      weapon: exampleWeapon(job),
      equip: gearDefaults(),
      ...additionalGear(job),
      bless: 32,
      ammo: ammoExample(job),
      extra: 0,
      main: outfitStat(outfit),
      sub: 220,
      third: 100,
      mainPct: 180,
      subPct: 25,
      powerPct: 0,
      weaponStat: weapon === '람피온' ? 8 : 0,
      combatRevision: 'clean',
      vonLeon: false,
      factor,
      speed,
      self: selfDefaults(job),
      crit,
      cd,
      guild: { boss: true, ignore: true },
      ability: abilities.defaults(),
      characterLevel: 200,
      conversion: 0,
      aim: 0,
      armor: 0,
      resist: 0,
      periodic: period(job),
      rotation: cycle.initial(job),

      current: ['', '', ''],
      target: ['', '', ''],
      buffs: {
        victory: 'pink',
        sharp: 'full',
        wind: true,
        rage: true,
        spray: true,
        echo: true,
        other: false,
      },
      effects: {
        fullCrit: 20,
        fullCd: 140,
        smallCrit: 10,
        smallCd: 115,
        wind: 2,
        rage: 12,
        sprayAtk: 30,
        sprayMagic: 30,
        echo: 4,
        otherAtk: 0,
      },
    };
  }

  const mult = (p) => 1 + p / 100;
  // 0초에 처음 사용. 마지막 구간은 1시간에서 남은 초만 포함.
  function timing(s, enabled = true) {
    const a = s.periodic;
    const active = enabled && a.on;
    const n = Math.floor(3600 / a.interval),
      last = 3600 - n * a.interval;
    const weight = (t) => (active ? (n * Math.min(t, a.interval) + Math.min(last, t)) / 3600 : 0);
    return {
      uses: active ? Math.ceil(3600 / a.interval) : 0,
      power: weight(a.duration),
      boss: weight(a.bossDuration),
    };
  }
  // 아란은 물리 공격에 얼음 속성이 붙는다. 물리와 얼음이 모두 반감돼도 50%는 한 번만 적용한다.
  function snowCharge(s) {
    if (s.job !== '아란') return null;
    const ice = !!s.rule?.types.includes('얼음'),
      physical = !!s.rule?.physical;
    const on = 1.1 * (ice || physical ? 0.5 : 1),
      off = physical ? 0.5 : 1;
    const active = s.self.snow === 'on' || (s.self.snow === 'auto' && on > off);
    return { active, on, off, ice, physical, raw: active ? 1.1 : 1, net: active ? on : off };
  }
  function averageDamage(damage, naked, boosted, boss, tm) {
    const overlap = Math.min(tm.power, tm.boss);
    return damage(boosted, boss) * overlap +
      damage(boosted, 0) * (tm.power - overlap) +
      damage(naked, boss) * (tm.boss - overlap) +
      damage(naked, 0) * (1 - Math.max(tm.power, tm.boss));
  }
  // 한 순위표 안에서 장비, 버프, 스킬 연계는 동일하다. 이 값은 계산 요청마다 새로 만든다.
  function prepareDamage(s, defense, enabled) {
    const [stat, second] = jobs[s.job],
      magic = stat === 'INT';
    const ab = abilities.values(s, stat, second);
    const b = enabled ? s.buffs : {}, e = s.effects;
    const mw = warrior(s);
    const added = gearStats(s);
    const type = magic ? 'magic' : 'atk';
    const gearBase = gearAttack(s) + (s.weapon - s.ammo);
    const win = victory[b.victory || 'none'][magic ? 2 : 1];
    const own = classEffect(s, win);
    const flat =
      own.power +
      win +
      ab[type] +
      blessing(s) +
      s.ammo +
      s.extra +
      (b.rage && !magic ? e.rage : 0) +
      (b.spray ? (magic ? e.sprayMagic : e.sprayAtk) : 0) +
      (b.other ? e.otherAtk : 0);
    const echo = mult(b.echo ? e.echo : 0);
    const tm = timing(s, enabled),
      a = s.periodic;
    // 길드 스킬은 파티 버프를 끈 비교 기준에도 유지하는 패시브다.
    const set = s.vonLeon === true ? 15 : 0;
    const guildBoss = s.guild.boss ? 5 : 0;
    const periodicBoss = a.boss * tm.boss;
    // 직업 패시브는 저장된 기본 수치에 이미 포함된다. 변신·확정타는 스킬별로 처리한다.
    const sharp = b.sharp === 'full' ? e.fullCrit : b.sharp === 'small' ? e.smallCrit : 0;
    const sharpCd = b.sharp === 'full' ? e.fullCd : b.sharp === 'small' ? e.smallCd : 0;
    const cd = s.cd + own.cd + sharpCd;
    const plan = cycle.plan(s, enabled);
    const snow = snowCharge(s);
    // DPS는 스킬별 반감 계산이 뒤따르므로 차지 자체의 효과만 먼저 적용한다.
    const selfFactor =
      own.multiplier * (s.weaponFactor ?? 1) * (snow ? (s.separateResistance ? snow.raw : snow.net) : 1);
    const extra = ab.bonus * selfFactor * (plan.main.hits * plan.mainRate + plan.sub.hits * plan.subRate);

    return function evaluateLines(lines, scoreOnly) {
      const p = {};
      for (const o of lines) if (o) p[o.key] = (p[o.key] || 0) + o.value;
      const amount = (k) => p[k] || 0;
      const statValue = (key, start, pct, flat = 0, addedPct = 0) =>
        (start / mult(pct) + (mw[key] || 0) + flat + amount(key) + amount('all')) *
          mult(pct + addedPct + amount(key + 'Pct') + amount('allPct')) +
        ab[key];
      const rawMain = statValue(stat, s.main, s.mainPct, s.weaponStat + added.flat, added.pct);
      const primary = magic ? Math.floor(rawMain + 1e-9) : rawMain;
      const secondary =
        (second ? statValue(second, s.sub, s.subPct) : 0) +
        (s.job === '섀도어' ? statValue('STR', s.third, s.subPct) : 0);
      const gear = gearBase + amount(type) + (magic ? primary : 0);
      const scaledGear = gear * mult(s.powerPct + amount(type + 'Pct'));
      const naked = ((magic ? Math.floor(scaledGear + 1e-9) : scaledGear) + flat) * echo;
      const boosted = naked + a.power * echo;
      const power = naked + (boosted - naked) * tm.power;
      const base = (x) =>
        magic ? ((x * x) / 1000 + x) / 30 + primary / 200 : ((primary * s.factor + secondary) * x) / 100;
      const ignore = ab.ignore + set + (s.guild.ignore ? 10 : 0) + amount('ignore');
      const left = Math.max(0, defense - ignore);
      const basicBoss = ab.boss + set + guildBoss + amount('boss');
      const boss = basicBoss + periodicBoss;
      const total = ab.total + amount('total');
      const rawCrit = s.crit + own.crit + ab.crit + amount('crit') + sharp;
      const crit = Math.min(100, rawCrit);
      const critical = cycle.criticalPlan(s, plan, rawCrit, cd);
      const coefficient = (critical.perAttack ?? critical.perSec) * selfFactor;
      // 마법 스킬의 기본 공격력은 퍼센트가 아니므로 정규화한 계수를 원래 단위로 되돌린다.
      const damage = (x, y) =>
        base(x) * mult(basicBoss + total + y) * (1 - left / 100) * coefficient * (magic ? 100 : 1) + extra;
      const index = averageDamage(damage, naked, boosted, a.boss, tm);
      if (scoreOnly) return index;
      const burst = damage(boosted, a.boss),
        normal = damage(naked, 0);
      return {
        power,
        stages: { naked, boosted, basicBoss, timing: tm, perPower: magic ? null : base(1) },
        critical,
        source: {
          weaponCrit: amount('crit'),
          abilityCrit: ab.crit,
          sharp,
          sharpCd,
          set,
          guild: s.guild.ignore ? 10 : 0,
          ability: ab.ignore,
          abilityBoss: ab.boss,
          guildBoss,
          periodicBoss,
          weapon: amount('ignore'),
        },
        burst,
        normal,
        ...(s.weaponComparison
          ? { perAttack: coefficient }
          : { perSec: coefficient, delay: plan.delay, speed: plan.speed }),
        snow,
        own,
        selfFactor,
        extraPerHit: ab.bonus * selfFactor,
        primary,
        added,
        mw,
        secondary,
        crit,
        cd,
        boss,
        total,
        ignore,
        left,
        index,
        excess: Math.max(0, ignore - defense),
      };
    };
  }
  function calculate(s, defense, lines = [], enabled = true) {
    return prepareDamage(s, defense, enabled)(lines, false);
  }
  function toggleSwap(s) {
    if (!s.swap)
      s.swap = {
        ...(s.hand ? { hand: s.hand } : {}),
        level: s.level,
        weapon: s.weapon,
        weaponStat: s.weaponStat,
        grade: s.grade,
        lines: s.target.slice(),
        enabled: false,
      };
    s.swap.enabled = !s.swap.enabled;
  }
  function candidate(s) {
    if (!s.swap?.enabled) return s;
    const { level, weapon, weaponStat, grade, lines } = s.swap;
    const next = { ...s, level, weapon, weaponStat, grade, target: lines };
    const hand = s.swap.hand;
    if (s.hand && hand && s.hand !== hand) {
      const { factor, speed } = s.otherSword ?? swords[hand];
      Object.assign(next, { hand, factor, speed });
    }
    return next;
  }
  const change = (x, y) => 100 * (x.index / y.index - 1);
  function rank(s, def, groups, base) {
    const evaluate = prepareDamage(s, def, true);
    const sorted = groups
      .map((g) => {
        const damage = evaluate(g.lines, true);
        return { ...g, damage, gain: change({ index: damage }, base) };
      })
      .sort((a, b) => b.damage - a.damage);
    // 반올림 전 피해로 순위를 정한다. 부동소수점 연산 오차만 무시하고 동점 인원만큼 다음 순위를 건너뛴다.
    let first = 0;
    for (const [i, row] of sorted.entries()) {
      const leader = sorted[first];
      if (Math.abs(leader.damage - row.damage) > 1e-12 * Math.max(1, Math.abs(leader.damage))) first = i;
      row.position = first + 1;
    }
    return sorted;
  }

  function matches(lines, term) {
    const q = term.trim().toLowerCase().replace(/\s/g, '');
    if (!q) return true;
    if (lines.some((l) => l.text.toLowerCase().replace(/\s/g, '').includes(q))) return true;
    const list = lines.map((o) => o.short);
    for (const ch of q) {
      const pos = list.indexOf(ch);
      if (pos < 0) return false;
      list.splice(pos, 1);
    }
    return true;
  }
  return {
    names,
    jobs,
    timeless,
    bonuses,
    periodNames,
    toggleSwap,
    candidate,
    snowCharge,
    warrior,
    exampleLevel,
    exampleWeapon,
    swords,
    switchSword,
    gearStats,
    shieldSlot,
    applyBoard,
    ammoName,
    ammoExample,
    migrateWeapon,
    gearAttack,
    blessing,
    restoreEquipment,
    victory,
    table,
    slots,
    compatible,
    combinations,
    outfitStat,
    sample,
    timing,
    averageDamage,
    calculate,
    rank,
    change,
    matches,
  };
})();
if (typeof module !== 'undefined') module.exports = Potential;
