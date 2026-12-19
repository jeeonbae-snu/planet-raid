'use strict';
// 페리온 갤러리 229406의 개체별 HP. 단위는 억, null은 확인되지 않은 구간이다.
const RaidEstimate = (() => {
  const D = typeof module !== 'undefined' ? require('./dps.js') : SkillDPS;
  const P = typeof module !== 'undefined' ? require('./potential.js') : Potential;
  const cycle = typeof module !== 'undefined' ? require('./skills.js') : SkillCycle;
  const bosses = typeof module !== 'undefined' ? require('./raids.js').BOSSES : BOSSES;
  const phase = (name, hp, max = 1, extra = {}) => ({ name, hp, max, targets: 1, ...extra });
  const book = {
    반레온: { minutes: 90, level: 200, min: 6, max: 12, patch: 757, phases: [phase('반레온', 250)] },
    '하드 반레온': {
      minutes: 90,
      level: 200,
      min: 6,
      max: 12,
      patch: 757,
      phases: [phase('하드 반레온', 440)],
      note: '권장 레이팅 250 기준이에요. 미달 시 개인 딜 효율을 조정하세요.',
    },
    요괴: { minutes: 60, level: 190, max: 12, patch: 705, phases: [phase('요괴 대사', 220)] },
    두꺼비: {
      minutes: 60,
      level: 160,
      patch: 689,
      phases: [
        phase('두꺼비 영주', 65),
        phase('가마 요괴', 50, 1, { phase2: true }),
        phase('폭주한 가마 요괴', 85, 1, { phase2: true }),
      ],
    },
    카텔: {
      minutes: 150,
      level: 110,
      phases: [phase('입장 머리 2개', 33), phase('본체 8부위', 100, 8)],
      note: '왼쪽·오른쪽 머리는 순서대로, 본체는 설정한 평균 타깃 수로 계산해요.',
    },
    익스트림자쿰: {
      minutes: 60,
      level: 150,
      min: 1,
      max: 6,
      patch: 779,
      phases: [phase('팔 추가분', null, 8, { arms: true, optional: true }), phase('본체', 73)],
      note: '자료에는 본체만 있어요. 팔에 따로 쓰는 시간이 없으면 팔 체력을 0으로 두세요.',
    },
    '카오스 자쿰': {
      minutes: 90,
      level: 100,
      phases: [
        phase('팔 8개', 17.448, 8),
        phase('본체 1단계', 5.28),
        phase('본체 2단계', 7.04),
        phase('본체 3단계', 8.8),
      ],
      note: '팔 8개의 합계와 본체 3단계를 순서대로 계산해요.',
    },
    핑크빈: {
      minutes: 60,
      min: 1,
      phases: [phase('석상 합계', 21, 5, { statue: true }), phase('본체', 21)],
      note: '석상은 5종을 한 번씩 합산했어요. 재등장분은 합계에 더하세요. 반감은 본체에만 적용해요.',
    },
    '카오스 핑크빈': {
      minutes: 90,
      min: 6,
      max: 12,
      level: 200,
      patch: 792,
      phases: [phase('석상 합계', null, 5, { statue: true, optional: true }), phase('본체 합계', null)],
      note: '게시글 이후에 추가된 보스예요. 석상과 본체의 누적 체력을 입력하세요. 방어율·반감은 본체에만 적용해요.',
    },
  };
  function conditions(boss) {
    const info = book[boss],
      b = bosses[boss];
    return {
      boss,
      minutes: info.minutes,
      uptime: 100,
      downtime: 0,
      holy: true,
      phases: info.phases.map((p) => ({ ...p, defense: p.statue ? 0 : p.arms ? b.arms : b.defense || 0 })),
    };
  }
  // 공대 스펙은 자유 형식이다. 메모, 범위, 단위가 불분명한 문자열을 숫자로 추측하지 않는다.
  function amount(raw) {
    const str = String(raw ?? '').trim();
    if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*만?$/.test(str)) return null;
    const n = Number(str.replace(/[,만\s]/g, '')) * (str.endsWith('만') ? 10000 : 1);
    return Number.isFinite(n) && n <= 1e12 ? Math.round(n) : null;
  }
  const valid = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  function validate(c) {
    if (
      !valid(c.minutes, 1, 1440) ||
      !valid(c.uptime, 1, 100) ||
      !valid(c.downtime, 0, 86400) ||
      c.downtime >= c.minutes * 60
    )
      return '전투 조건 확인';
    for (const p of c.phases) {
      if (!valid(p.hp, p.optional ? 0 : 0.00000001, 1000000)) return p.name + ' 체력 입력';
      if (!valid(p.defense, 0, 100) || !Number.isInteger(p.targets) || !valid(p.targets, 1, p.max))
        return p.name + ' 설정 확인';
    }
    return '';
  }
  // 순차 구간의 시간은 각각 합산한다. 다중 타깃의 DPS는 이미 모든 대상에 입힌 합계다.
  function project(c, rates) {
    const error = validate(c);
    if (error) return { error };
    const health = c.phases.map((p) => Math.round(p.hp * 1e8));
    const hp = health.reduce((a, b) => a + b, 0);
    const budget = c.minutes * 60 - c.downtime;
    const required = hp / budget;
    if (!rates.length) return { error: '인원을 선택하세요' };
    if (rates.some((row) => health.some((h, i) => h && !valid(row[i], 0, Number.MAX_SAFE_INTEGER))))
      return { error: '공대원 수치 확인' };
    let left = budget,
      dealt = 0,
      seconds = 0;
    const stages = health.map((h, i) => {
      const dps = (rates.reduce((sum, row) => sum + (row[i] || 0), 0) * c.uptime) / 100;
      const time = h === 0 ? 0 : dps ? h / dps : Infinity;
      dealt += Math.min(h, left * dps);
      left = Math.max(0, left - time);
      seconds += time;
      return { dps, time, hp: h };
    });
    const time = seconds + c.downtime;
    const clear = seconds <= budget + 1e-8;
    return {
      stages,
      hp,
      required,
      time,
      clear,
      margin: budget - seconds,
      effective: hp / seconds,
      minUptime: (seconds * c.uptime) / budget,
      remaining: clear ? 0 : Math.max(1, Math.round(hp - dealt)),
    };
  }
  const sources = ['stat', 'profile', 'sample', 'manual', 'support'];
  function member(m = {}, i = 0) {
    return {
      job: Object.hasOwn(P.jobs, m.job) ? m.job : '',
      nick: String(m.nick || '').slice(0, 24),
      level: m.level || null,
      bossAtk: String(m.bossAtk ?? ''),
      ignoreAtk: String(m.ignoreAtk ?? ''),
      mode: 'stat',
      profile: null,
      manual: {},
      efficiency: 100,
      a: i < 6,
      b: true,
    };
  }
  function roster(team) {
    if (!team?.isLeader || !Array.isArray(team.members)) throw Error('공대장만 명단을 불러올 수 있어요.');
    return team.members.map(member);
  }
  function example() {
    return ['히어로', '팔라딘', '보우마스터', '바이퍼', '나이트로드', '비숍', '아란'].map((job, i) => ({
      ...member({ job, level: 200 }, i),
      mode: 'sample',
    }));
  }
  function buffsFor(group, mode) {
    const has = (...jobs) => group.some((m) => jobs.includes(m.job));
    return {
      sharp: mode.sharp === 'auto' ? (has('보우마스터', '신궁') ? 'full' : 'off') : mode.sharp,
      wind: mode.wind === 'auto' ? has('바이퍼', '스트라이커') : mode.wind === 'on',
      rage: mode.rage,
      spray: mode.spray,
      echo: mode.echo,
    };
  }
  function defaults() {
    return { sharp: 'auto', wind: 'auto', rage: false, spray: false, echo: false };
  }
  // 스탯창 기준점 = 자버프 + 핑벞. 지속시간이 쿨타임 이상인 공격력 버프도 자버프에 포함한다.
  // 물리는 최대 스공 1당, 마법은 스탯창 마력 1당 필요한 고정 공/마를 역산한다.
  function matchStat(s, value, defense, lines) {
    const base = { ...s, buffs: { victory: 'pink', sharp: 'off' } };
    const measured = P.calculate(base, defense, lines);
    const magic = P.jobs[s.job][0] === 'INT';
    const needed = magic ? value : value / measured.stages.perPower;
    const reference = measured.stages.timing.power === 1 ? measured.stages.boosted : measured.stages.naked;
    s.extra += needed - reference;
    s.buffs.victory = 'pink';
    s.buffs.other = false;
  }
  function ratesFor(m, c, buffs) {
    const { job, mode, efficiency } = m;
    const fail = (label) => ({ error: label, rates: c.phases.map(() => null) });
    if (!valid(efficiency, 0, 100)) return fail('효율 확인');
    if (mode === 'support') return { rates: c.phases.map(() => 0) };
    if (mode === 'manual') {
      const direct = amount(m.manual?.[c.boss]);
      if (!direct) return fail('DPS 입력');
      return { rates: c.phases.map(() => (direct * efficiency) / 100) };
    }
    if (!Object.hasOwn(P.jobs, job)) return fail('직업 선택');
    if (mode === 'profile' && m.profile?.job !== job) return fail('세팅 선택');
    const template = m.profile?.job === job && mode !== 'sample' ? m.profile : P.sample(job);
    const table = P.table(template.level, template.grade);
    const rates = [];
    const cached = new Map();
    for (const p of c.phases) {
      if (p.hp === 0 && p.optional) {
        rates.push(0);
        continue;
      }
      const stat = p.defense > 0 ? 'ignoreAtk' : 'bossAtk';
      const value = amount(m[stat]);
      if (mode === 'stat' && !value) return fail((stat === 'ignoreAtk' ? '방무' : '보공') + ' 수치 입력');
      const key = [p.defense, p.targets, p.phase2, p.statue].join('/');
      if (!cached.has(key)) {
        const s = structuredClone(template);
        if (m.level) s.characterLevel = m.level;
        D.selectChargeBoss(s, c.boss, true);
        D.prepare(s);
        const r = s.rotation;
        const initial = cycle.initial(job);
        r.optimize ??= r.primary === initial.primary && r.secondary === initial.secondary;
        r.targetCount = p.targets;
        D.syncPotential(s, c.boss, p.defense, table);
        const lines = s.current.map((id) => table.byId.get(id));
        if (mode === 'stat') matchStat(s, value, p.defense, lines);
        Object.assign(s.buffs, buffs);
        const target = { boss: p.statue ? '' : c.boss, phase2: !!p.phase2, holy: c.holy };
        const score = D.selectedDamage(s, p.defense, lines, target).index;
        if (!valid(score, 0, Number.MAX_SAFE_INTEGER)) return fail('스펙 확인');
        cached.set(key, (score * efficiency) / 100);
      }
      rates.push(cached.get(key));
    }
    return { rates };
  }
  function estimate(c, members, side, mode, cache = new Map()) {
    const group = members.filter((m) => m[side]);
    const { min, max, level } = book[c.boss];
    const count = group.length;
    const reasons = [];
    if (count && (count < min || count > max))
      reasons.push(min && max ? min + '~' + max + '인 입장' : '최대 ' + max + '명');
    if (level && group.some((m) => m.level && m.level < level)) reasons.push('Lv.' + level + ' 미만 포함');
    const entry = reasons.join(' · ');
    const out = { count, entry, results: new Map(), groups: [] };
    const error = validate(c);
    if (error) return { ...out, error };
    for (let start = 0; start < count; start += 6) {
      const party = group.slice(start, start + 6);
      const buffs = buffsFor(party, mode);
      out.groups.push(buffs);
      const key = JSON.stringify(buffs);
      for (const m of party) {
        const last = cache.get(m);
        let result = last?.key === key ? last.result : null;
        if (!result) {
          result = ratesFor(m, c, buffs);
          cache.set(m, { key, result });
        }
        out.results.set(m, result);
      }
    }
    const projection = project(
      c,
      group.map((m) => out.results.get(m).rates),
    );
    return { ...out, ...projection, eligible: !!projection.clear && !entry };
  }
  function compare(c, members, modes) {
    const cache = new Map();
    return ['a', 'b'].map((side) => estimate(c, members, side, modes[side], cache));
  }
  return {
    book,
    conditions,
    member,
    roster,
    example,
    defaults,
    amount,
    validate,
    project,
    sources,
    buffsFor,
    ratesFor,
    compare,
  };
})();
if (typeof module !== 'undefined') module.exports = RaidEstimate;
