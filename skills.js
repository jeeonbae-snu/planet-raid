'use strict';
// 계수, 타수, 공속 적용 전 동작(ms), 쿨(초), 공속 고정, 충전(ms), 후딜(ms).
const SkillCycle = (() => {
  const presets = {
    히어로: [
      ['브랜디쉬', 290, 2, 840],
      ['패닉', 350, 1, 900],
    ],
    팔라딘: [
      ['블래스트', 340, 2, 840],
      ['생츄어리', 1400, 1, 1200, 20],
    ],
    다크나이트: [
      ['드래곤 버스터', 170, 3, 1050],
      ['드래곤 쓰레셔', 250, 1, 870],
    ],
    '아크메이지(불·독)': [
      ['페럴라이즈', 120, 2, 780],
      ['메테오', 620, 1, 2400],
    ],
    '아크메이지(썬·콜)': [
      ['체인 라이트닝', 105, 2, 780],
      ['블리자드', 600, 1, 2400],
    ],
    비숍: [
      ['엔젤레이', 140, 2, 810],
      ['제네시스', 670, 1, 2400],
    ],
    보우마스터: [
      ['폭풍의 시', 105, 1, 120, 0, true],
      ['스트레이프', 120, 4, 810],
    ],
    신궁: [
      ['스나이핑', 1500, 2, 900, 4],
      ['스트레이프', 120, 4, 870],
      ['피어싱', 850, 1, 870, 0, false, 2000],
    ],
    나이트로드: [
      ['트리플 스로우', 150, 3, 810],
      ['럭키 세븐', 150, 2, 810],
    ],
    섀도어: [
      ['암살', 250, 7, 1830, 0, false, 0, 390], // 210 × 5 + 350 × 2, 은신 준비는 별도
      ['부메랑 스텝', 500, 2, 810, 1],
      ['새비지 블로우', 80, 6, 720],
    ],
    바이퍼: [
      ['데몰리션', 280, 8, 1560],
      ['피스트', 190, 6, 1140],
      ['드래곤 스트라이크', 420, 2, 1050],
    ],
    캡틴: [
      ['배틀쉽 캐논', 385, 4, 780],
      ['래피드 파이어', 200, 1, 120, 0, true],
    ],
    소울마스터: [
      ['브랜디쉬', 290, 2, 840],
      ['소울 드라이버', 65, 4, 930],
    ],
    플레임위자드: [
      ['플레임 기어', 80, 1, 900],
      ['파이어 스트라이크', 140, 1, 750],
      ['메테오', 500, 1, 2400],
    ],
    윈드브레이커: [
      ['폭풍의 시', 90, 1, 120, 0, true],
      ['윈드 피어싱', 550, 1, 780],
    ],
    나이트워커: [
      ['트리플 스로우', 140, 3, 720],
      ['럭키 세븐', 150, 2, 720],
    ],
    스트라이커: [
      ['피스트', 170, 6, 1260],
      ['샤크 웨이브', 270, 1, 900],
    ],
    아란: [
      ['파이널 블로우', 700, 1, 810],
      ['트리플 스윙', 240, 2, 660],
      ['기본 공격', 100, 1, 540],
      ['더블 스윙', 170, 2, 420],
    ],
    에반: [
      ['일루전', 80, 4, 1260, 0, true],
      ['플레임 휠', 100, 2, 1020],
      ['블레이즈', 210, 1, 840],
    ],
  };
  // [스킬 번호, 이전 예시 계수, 새 예시 계수, 이전 상한, 새 상한]. 다른 입력은 유지한다.
  const revised = {
    히어로: [[1, 400, 350]],
    팔라딘: [[1, 1000, 1400]],
    '아크메이지(불·독)': [[1, 570, 620, 15, 10]],
    '아크메이지(썬·콜)': [[1, 570, 600, 15, 10]],
    비숍: [[1, 600, 670, 15, 10]],
    캡틴: [[1, 170, 200]],
    소울마스터: [
      [0, 260, 290, 3, 4],
      [1, 180, 65, 7, 6],
    ],
    플레임위자드: [
      [0, 150, 80],
      [1, 210, 140],
      [2, 550, 500],
    ],
    윈드브레이커: [[0, 100, 90]],
    나이트워커: [[0, 150, 140]],
    스트라이커: [[0, 230, 170]],
    에반: [
      [0, 80, 95],
      [2, 310, 210],
    ],
  };
  const additions = {
    팔라딘: ['어드밴스드 차지', 200, 2, 900],
    보우마스터: ['애로우 레인', 160, 1, 900],
    나이트로드: ['어벤져', 215, 1, 840],
    나이트워커: ['어벤져', 215, 1, 840],
    캡틴: ['배틀쉽 토르페도', 780, 1, 1080],
  };
  const rows = (job) => (additions[job] ? [...presets[job], additions[job]] : presets[job]);
  function initial(job) {
    const book = [...rows(job), ['직접 입력 A', 250, 1, 720], ['직접 입력 B', 150, 2, 750]].map(
      ([, skill, hits, delay, cool = 0, fixed = false, chargeMs = 0, recoveryMs = 0]) =>
        ({ skill, hits, delay, cool, fixed, chargeMs, recoveryMs }),
    );
    return {
      book,
      skillRevision: 2,
      timingRevision: 2,
      ...(job === '섀도어' ? { darkSight: true, sightMs: 240 } : {}),
      primary: job === '바이퍼' ? 'auto' : ['신궁', '아란', '플레임위자드'].includes(job) ? '1' : '0',
      secondary: ['신궁', '아란'].includes(job) ? '0' : job === '플레임위자드' ? '2' : '1',
      useSnipe: true,
      manual: false,
      archerTiming: 1,
      rangedTiming: 1,
      casts: 4,
      duration: 120,
      reuse: 240,
      crit: 25,
      cd: 5,
    };
  }
  const labels = (job) => [...rows(job).map((r) => r[0]), '직접 입력 A', '직접 입력 B'];
  function upgrade(job, r) {
    if (!r?.book) return;
    // 스킬을 추가해도 기존 직접 입력 A/B의 설정과 선택을 함께 옮긴다.
    if (job === '아란' && r.book.length === 4) {
      const [final, triple] = r.book;
      const sample = !final.cool && !final.fixed && final.delay === 930 && final.skill === 700;
      if (sample && r.primary === '0' && r.secondary === '1') {
        r.primary = '1';
        r.secondary = '0';
        r.optimize = false;
      }
      if (sample) final.delay = 810;
      if (!triple.fixed && triple.delay === 750) triple.delay = 660;
      if (triple.skill === 250) triple.skill = 240;
      r.book.splice(2, 0, ...initial(job).book.slice(2, 4));
      for (const k of ['primary', 'secondary']) if (Number(r[k]) >= 2) r[k] = String(Number(r[k]) + 2);
    }
    const index = presets[job].length;
    if (additions[job] && r.book.length === index + 2) {
      r.book.splice(index, 0, initial(job).book[index]);
      for (const k of ['primary', 'secondary']) if (Number(r[k]) >= index) r[k] = String(Number(r[k]) + 1);
    }
    if (!r.skillRevision) {
      for (const [i, old, value, prev, max] of revised[job] || []) {
        const sk = r.book[i];
        if (!sk) continue;
        if (sk.skill === old) sk.skill = value;
        if (prev && sk.limit === prev) sk.limit = max;
      }
      if (job === '플레임위자드' && r.primary === '0' && r.secondary === '1') {
        r.primary = '1';
        r.secondary = '2';
      }
      r.skillRevision = 1;
    }
    if (r.skillRevision === 1) {
      // 12/10 일루전 패치. 기존 예시와 일치하는 조합만 교체한다.
      const sk = r.book[0];
      if (job === '에반' && sk?.skill === 95 && sk.hits === 4 && sk.fixed &&
          sk.delay === 1260 && !sk.cool && !sk.chargeMs && !sk.recoveryMs) {
        sk.skill = presets.에반[0][1];
      }
      r.skillRevision = 2;
    }
    // 이전의 합산 시간은 예시와 일치하는 경우에만 분해한다. 사용자가 직접 잰 주기는 보존한다.
    const validMs = (n) => Number.isInteger(n) && n >= 0 && n <= 120000;
    if (!r.timingRevision) {
      for (const [who, i, old] of [['신궁', 2, 1260], ['섀도어', 0, 1560]]) {
        if (job !== who || !r.book[i]) continue;
        const sk = r.book[i];
        const legacy = sk.delay === old && !sk.fixed && sk.chargeMs == null && sk.recoveryMs == null;
        if (legacy) {
          const { delay, chargeMs, recoveryMs } = initial(job).book[i];
          Object.assign(sk, { delay, chargeMs, recoveryMs });
        }
        if (job === '섀도어') r.darkSight ??= legacy;
      }
      r.timingRevision = 1;
    }
    if (r.timingRevision === 1) {
      // 기본 동작은 공속 6단계 기준. 직접 수정한 동작이나 선후딜은 유지한다.
      const prev = job === '다크나이트' ? 990 : job === '팔라딘' ? 810 : null;
      const sk = r.book[0];
      if (prev && sk?.delay === prev && !sk.fixed && !sk.chargeMs && !sk.recoveryMs && !sk.cool &&
          sk.hits === presets[job][0][2] && sk.skill === presets[job][0][1]) {
        sk.delay = presets[job][0][3];
      }
      r.timingRevision = 2;
    }
    for (const sk of r.book) {
      if (!validMs(sk.chargeMs)) sk.chargeMs = 0;
      if (!validMs(sk.recoveryMs)) sk.recoveryMs = 0;
    }
    if (job === '섀도어') {
      r.darkSight = r.darkSight === true;
      if (!validMs(r.sightMs)) r.sightMs = 240;
    }
    if (!r.rangedTiming && ['캡틴', '나이트로드'].includes(job)) {
      const captain = job === '캡틴';
      for (const sk of r.book.slice(0, captain ? 1 : 2)) {
        if (!sk.fixed && !sk.chargeMs && !sk.recoveryMs && sk.delay === (captain ? 750 : 720))
          sk.delay = captain ? 780 : 810;
      }
      r.rangedTiming = 1;
    }
    if (!r.archerTiming && ['신궁', '보우마스터'].includes(job)) {
      const sk = r.book[1], mm = job === '신궁';
      if (sk && sk.delay === (mm ? 900 : 720) && !sk.fixed && !sk.chargeMs && !sk.recoveryMs) {
        // 예전 기본 프리셋의 횟수 제한만 해제한다. 직접 측정한 주기와 횟수는 유지한다.
        const sub = r.book[0];
        if (mm && r.casts === 4 && sub?.cool === 4 && !sub.fixed && sub.delay === 900 &&
            sk.skill === 120 && sk.hits === 4 && !sk.cool && r.primary === '1' && r.secondary === '0')
          r.manual = false;
        sk.delay = mm ? 870 : 810;
      }
      r.archerTiming = 1;
    }
    if (r.useSnipe === undefined) {
      if (job === '신궁' && r.primary === '0' && r.secondary === '1') {
        r.primary = '1';
        r.secondary = '0';
      }
      r.useSnipe = true;
    }
  }
  const snipePair = (job, r) => job === '신궁' && ['1', '2'].includes(r.primary) && r.secondary === '0';
  // 변신은 지속 시간 비율, 일반 연계는 주력기 1회가 포함된 한 주기를 모델링한다.
  const boostNames = {
    히어로: '소드 부스터',
    팔라딘: '소드 부스터',
    소울마스터: '소드 부스터',
    다크나이트: '스피어 부스터',
    아란: '폴암 부스터',
    신궁: '크로스보우 부스터',
    보우마스터: '보우 부스터',
    윈드브레이커: '보우 부스터',
    나이트로드: '자벨린 부스터',
    나이트워커: '자벨린 부스터',
    섀도어: '대거 부스터',
    바이퍼: '너클 부스터',
    스트라이커: '너클 부스터',
    캡틴: '건 부스터',
    '아크메이지(불·독)': '매직 부스터',
    '아크메이지(썬·콜)': '매직 부스터',
    플레임위자드: '매직 부스터',
    에반: '매직 부스터',
  };
  function speedModel(s, enabled = true) {
    const name = boostNames[s.job];
    const magic = !name || name === '매직 부스터';
    const booster = name && s.self?.booster ? s.self.steps : 0;
    const wind = enabled && s.buffs.wind && !magic ? s.effects.wind : 0;
    return { base: s.speed, booster, wind, stage: Math.max(2, s.speed - booster - wind) };
  }
  const usesSight = (s, i) => s.job === '섀도어' && i === 0 && s.rotation.darkSight;
  // 공속 2단계부터 6단계까지. 표의 기준 동작 시간과 입력이 다르면 사용자 입력을 우선한다.
  const bowAndClawTimes = [600, 660, 720, 750, 810], crossbowTimes = [630, 690, 720, 780, 870];
  const motionTimes = {
    다크나이트: { 0: [810, 870, 930, 990, 1050, 1140, 1200, 1260] },
    신궁: { 1: crossbowTimes, 2: crossbowTimes },
    보우마스터: { 1: bowAndClawTimes },
    나이트로드: { 0: bowAndClawTimes, 1: bowAndClawTimes },
    캡틴: { 0: [600, 630, 690, 750, 780] },
  };
  function actionTime(s, i, speed) {
    const sk = s.rotation.book[i];
    const charge = sk.chargeMs ?? 0, recovery = sk.recoveryMs ?? 0;
    const setup = usesSight(s, i) ? s.rotation.sightMs : 0;
    // 구버전 동작표의 단계별 시간이 있는 기본값에만 사용. 전체 시간을 직접 넣고 고정할 수도 있다.
    const row = motionTimes[s.job]?.[i];
    const reference = row && sk.delay === row[4] ? row :
      s.job === '섀도어' && i === 0 && sk.delay === 1830 ? [1380, 1500, 1620, 1710] : [];
    const motion = sk.fixed ? sk.delay :
      (reference[speed - 2] ?? Math.ceil((sk.delay * (10 + speed)) / 480) * 30);
    const total = setup + charge + motion + recovery;
    // 충전·은신을 끝내고 공격할 때 쿨이 시작되므로, 동작·후딜과 쿨은 겹칠 수 있다.
    const repeat = setup + charge + Math.max(motion + recovery, sk.cool * 1000);
    return { charge, setup, motion, recovery, total, repeat };
  }
  function plan(s, enabled = true) {
    const r = s.rotation,
      isViper = s.job === '바이퍼',
      auto = isViper && r.primary === 'auto';
    const p = auto ? 0 : Number(r.primary),
      q = auto ? 1 : Number(r.secondary);
    const main = r.book[p],
      sub = r.book[q];
    // 잠재는 한 번 공격할 때의 기대 피해를 비교한다. 연계도 공속과 무관한 공통 비중을 쓴다.
    if (s.weaponComparison) {
      const paired = snipePair(s.job, r) && r.useSnipe !== false;
      const mainRate = auto ? Math.min(1, r.duration / r.reuse) : paired ? r.casts / (r.casts + 1) : 1;
      return { p, q, main, sub, mainRate, subRate: 1 - mainRate };
    }
    const speed = speedModel(s, enabled).stage;
    const mainTime = actionTime(s, p, speed), subTime = actionTime(s, q, speed);
    const t = mainTime.total, u = subTime.total;
    // 스나이핑을 쿨마다 한 번 삽입하고, 남은 시간에 끝낼 수 있는 주력기 횟수를 센다.
    const snipe = snipePair(s.job, r) && r.useSnipe !== false && sub.cool > 0;
    const [first, fill] = snipe ? [subTime, mainTime] : [mainTime, subTime];
    const start = first.total, each = fill.total;
    const cycle = first.repeat;
    const wait = Math.max(0, cycle - start);
    const uPeriod = fill.repeat;
    const limit =
      p === q || (snipePair(s.job, r) && !snipe) || wait < each ? 0 : 1 + Math.floor((wait - each) / uPeriod);
    const count = r.manual ? Math.min(limit, r.casts) : limit;
    const ratio = auto ? Math.min(1, r.duration / r.reuse) : isViper && p === 0 ? 1 : 0;
    const mainRate = (1000 / cycle) * (auto ? ratio : 1);
    const subRate = auto ? ((1 - ratio) * 1000) / uPeriod : Math.min((count * 1000) / cycle, 1000 / uPeriod);
    return {
      p,
      q,
      main,
      sub,
      cycle,
      limit,
      count,
      ratio,
      auto,
      snipe,
      mainRate: snipe ? subRate : mainRate,
      subRate: snipe ? mainRate : subRate,
      speed,
      mainTime,
      subTime,
      delay: t,
      subDelay: u,
    };
  }
  const evadeSkills = { 보우마스터: '햄스트링', 신궁: '블라인드' };
  // 11/12 패치. 독립적인 회피가 분당 r회 발생할 때 직전 1초에 발동이 한 번 이상 있었을 확률.
  const evadeWindow = (perMinute) => -100 * Math.expm1(-0.3 * perMinute / 60);
  function guaranteedShare(s) {
    if (!evadeSkills[s.job]) return 0;
    const own = s.self;
    return own?.evadeMode === 'rate' ? evadeWindow(own.evadesPerMinute) : (own?.evadeShare ?? 0);
  }
  // 플래닛 3/24 합연산. 확률은 타격별로 제한하고, 확정타에는 추가 크확을 적용하지 않는다.
  function criticalCast(s, i, sk, rawCrit, baseCd) {
    const viper = s.job === '바이퍼';
    const transformed = viper && i === 0;
    const raw = rawCrit + (transformed ? s.rotation.crit : 0);
    const cd = baseCd + (transformed ? s.rotation.cd : 0);
    const chance = Math.min(100, raw);
    // 회피 성공 시 발동 확률 30%는 상시 가동률이 아니다. 실제 확정 구간에서 친 비율만 반영한다.
    const evade = guaranteedShare(s);
    const normal = chance + ((100 - chance) * evade) / 100;
    const fist = viper && i === 1;
    const finish = fist ? 1 : s.job === '섀도어' && i === 0 ? Math.min(2, sk.hits) : 0;
    const finishChance = fist ? 100 : finish ? Math.min(100, chance + 90) : 0;
    const criticalHits = ((sk.hits - finish) * normal + finish * finishChance) / 100;
    const average = (100 * criticalHits) / sk.hits;
    const coefficient = (sk.hits * sk.skill + criticalHits * cd) / 100 * (usesSight(s, i) ? 2.5 : 1);
    return { chance, excess: raw - chance, cd, evade, finish, finishChance, average, coefficient };
  }
  function criticalPlan(s, plan, rawCrit, cd) {
    const main = criticalCast(s, plan.p, plan.main, rawCrit, cd);
    const sub = criticalCast(s, plan.q, plan.sub, rawCrit, cd);
    const weighted = main.coefficient * plan.mainRate + sub.coefficient * plan.subRate;
    return s.weaponComparison ? { main, sub, perAttack: weighted } : { main, sub, perSec: weighted };
  }
  const damage = (s, plan, crit, cd) => criticalPlan(s, plan, crit, cd).perSec;
  return { initial, labels, plan, actionTime, damage, criticalPlan, evadeSkills, evadeWindow, guaranteedShare, upgrade, snipePair, boostNames, speedModel };
})();
if (typeof module !== 'undefined') module.exports = SkillCycle;
