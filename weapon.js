'use strict';
function createCombatPage(root, dps) {
  const P = Potential,
    h = escapeHtml,
    key = dps ? SkillDPS.key : SkillDPS.weaponKey;
  const targets = [
    '카오스 핑크빈',
    '익스트림자쿰',
    '카텔',
    '카오스 자쿰',
    '핑크빈',
    '하드 반레온',
    '반레온',
    '두꺼비',
    '요괴',
  ];
  const fmt = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const delta = (n) => (n > 0.00001 ? '+' : '') + (Math.abs(n) < 0.00001 ? '0.00' : n.toFixed(2)) + '%';
  const mwDelta = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });
  const gain = (n) =>
    '<b class="' + (n < -0.00001 ? 'wpDown' : n > 0.00001 ? 'wpUp' : '') + '">' + delta(n) + '</b>';
  const pct = (n) => fmt(n) + '%';
  const get = (o, k) => k.split('.').reduce((a, b) => a[b], o);
  function set(o, k, v) {
    const keys = k.split('.'),
      last = keys.pop();
    keys.reduce((a, b) => a[b], o)[last] = v;
  }
  const select = (label, k, html) =>
    '<label>' +
    label +
    '<select aria-label="' +
    label +
    '" data-wp="' +
    k +
    '">' +
    html +
    '</select></label>';
  const field = (label, k, min = 0, max = 9999, step = 'any') =>
    '<label>' +
    label +
    '<input type="number" required min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" inputmode="' +
    (step === 1 ? 'numeric' : 'decimal') +
    '" data-wp="' +
    k +
    '" value="' +
    h(get(s, k)) +
    '"></label>';
  const check = (name, k, disabled = false) =>
    '<label class="wpToggle"><input type="checkbox" data-wp="' +
    k +
    '" ' +
    (get(s, k) ? 'checked' : '') +
    (disabled ? ' disabled' : '') +
    '><span>' +
    name +
    '</span></label>';
  const grid = (...items) => '<div class="wpFields">' + items.join('') + '</div>';
  const link = (url, name) =>
    '<a target="_blank" rel="noopener noreferrer" href="' + h(url) + '">' + name + '</a>';
  const patch = (num, name) => link('https://mapleplanet.io/news/updates/' + num, name);
  const perPage = 7;
  let saved = {},
    s,
    t,
    groups,
    rows,
    filtered,
    page = 0,
    gradeCount = '',
    term = '',
    boss = targets[0],
    arms = false,
    phase2 = false,
    holy = true,
    customDef = null,
    loaded = false,
    blocked = false,
    undo = null;
  function profile(job, data = saved, requireSaved = false) {
    const initial = P.sample(job);
    const fallback = requireSaved ? null : initial;
    if (!data?.[job]) return fallback;
    try {
      const p = P.restoreEquipment(structuredClone(data[job]));
      SkillCycle.upgrade(job, p.rotation);
      if (
        p.ammo >= p.weapon ||
        (!P.ammoName(job) && p.ammo > 0) ||
        !Object.hasOwn(P.victory, p.buffs.victory) ||
        p.job !== job ||
        !['R', 'E', 'U'].includes(p.grade) ||
        !['one', 'two'].includes(p.outfit) ||
        !['off', 'full', 'small'].includes(p.buffs.sharp)
      )
        return fallback;
      for (const [k, v] of Object.entries(initial)) {
        if (typeof v === 'number' && (!Number.isFinite(p[k]) || p[k] < 0 || p[k] > 99999)) return fallback;
      }
      for (const k in initial.effects) if (!Number.isFinite(p.effects[k])) return fallback;
      if (
        !Array.isArray(p.current) ||
        !Array.isArray(p.target) ||
        !p.main ||
        !p.rotation ||
        p.rotation.book.length !== initial.rotation.book.length ||
        !(p.rotation.reuse >= 1) ||
        !p.rotation.book.every(
          (x) =>
            [x.skill, x.hits, x.delay].every((n) => Number.isFinite(n) && n >= 1) &&
            Number.isFinite(x.cool) &&
            x.cool >= 0,
        ) ||
        !(
          (p.job === '바이퍼' && p.rotation.primary === 'auto') ||
          initial.rotation.book.some((_, i) => String(i) === p.rotation.primary)
        ) ||
        !initial.rotation.book.some((_, i) => String(i) === p.rotation.secondary) ||
        !p.weapon ||
        !p.factor ||
        !Number.isInteger(p.level) ||
        p.level < 1 ||
        p.level > 300
      )
        return fallback;
      if (
        !p.periodic ||
        !Number.isFinite(p.periodic.interval) ||
        p.periodic.interval < 1 ||
        !['power', 'duration', 'boss', 'bossDuration'].every(
          (k) => Number.isFinite(p.periodic[k]) && p.periodic[k] >= 0,
        )
      )
        return fallback;
      const copy = p;
      copy.guild = { boss: copy.guild?.boss !== false, ignore: copy.guild?.ignore !== false };
      copy.ability = Abilities.normalize(p.ability);
      return copy;
    } catch {
      return fallback;
    }
  }
  function save() {
    saved[s.job] = structuredClone(s);
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ saved, job: s.job, boss, arms, ...(dps ? { phase2, holy } : {}) }),
      );
      blocked = false;
    } catch {
      blocked = true;
    }
    $('wpStorage').textContent = blocked
      ? '브라우저 저장이 제한되어 이 창에서만 유지돼요.'
      : '이 브라우저에 탭별·직업별로 자동 저장';
  }
  const isMage = () => P.jobs[s.job][0] === 'INT';
  const baseDef = () => (arms ? BOSSES[boss].arms : BOSSES[boss].defense || 0);
  const defense = () => customDef ?? baseDef();
  let candidateTable, groupKey;
  const swapping = () => !dps && !!s.swap?.enabled;
  const tableFor = (k) => (k === 'target' && swapping() ? candidateTable : t);
  const linesFor = (k) => (k === 'target' && swapping() ? s.swap.lines : s[k]);
  const lineList = (k) => linesFor(k).map((id) => tableFor(k).byId.get(id));
  const code = (lines) => {
    const shorts = lines.map((o) => o?.short || '–');
    if (shorts.includes('–')) return shorts.join('');
    const weight = (ch) => ({ 보: 0, 방: 1, 총: 2 })[ch] ?? 3;
    return shorts.sort((a, b) => weight(a) - weight(b)).join('');
  };
  const tags = (lines) =>
    lines
      .map((o) =>
        o
          ? '<span class="wpTag wp' + o.grade + '" title="' + P.names[o.grade] + '">' + o.text + '</span>'
          : '<span class="wpTag">없음</span>',
      )
      .join('');
  function drawAbility() {
    const a = Abilities,
      lines = s.ability;
    const extras = new Set(),
      notes = new Set();
    const html = lines
      .map(({ grade, id, value }, i) => {
        const grades = i ? a.following[lines[0].grade] : Object.keys(a.grades);
        const fields = Object.values(a.map).filter(
          (x) => x.values[grade].length && !lines.some((o, j) => j !== i && x.id === o.id),
        );
        const name = '어빌리티 ' + (i + 1) + '줄 ';
        const item = a.map[id],
          vs = item?.values[grade] || [];
        if (item?.mode === 'none') notes.add('이동·생존 등 보스 피해와 무관한 옵션은 수치만 저장합니다.');
        if (item?.mode === 'level' && !(dps && s.job === '아란')) extras.add('characterLevel');
        if (item?.mode === 'extra') {
          extras.add(id.slice(0, -5));
          notes.add('비례 피해는 해당 최종 수치에 비례한 타격당 고정 피해로 추정합니다.');
        }
        if (item?.mode === 'ratio') {
          const src = id.split('_')[0];
          if (!P.jobs[s.job].slice(0, 2).includes(src) && !(s.job === '섀도어' && src === 'STR'))
            extras.add('conversion');
          notes.add('전환은 입력한 스탯 기준의 추가분으로 추정합니다.');
        }
        const sub = (k, lab, opts) =>
          '<select aria-label="' +
          name +
          lab +
          '" data-wp="ability.' +
          i +
          '.' +
          k +
          '" ' +
          (k === 'value' && !id ? 'disabled' : '') +
          '>' +
          opts +
          '</select>';
        return (
          '<div class="wpAbilityLine">' +
          sub(
            'grade',
            '등급',
            options(
              grades,
              grades.map((g) => a.grades[g]),
            ),
          ) +
          sub(
            'id',
            '옵션',
            options(['', ...fields.map((o) => o.id)], [i + 1 + '줄 없음', ...fields.map((o) => o.name)]),
          ) +
          sub(
            'value',
            '수치',
            id
              ? options(
                  vs,
                  vs.map((v) => (item.mode === 'pair' ? v + ' / ' + Math.ceil(v / 2) : v + item.unit)),
                )
              : '<option value="0">–</option>',
          ) +
          '</div>'
        );
      })
      .join('');
    const extraTitles = {
      characterLevel: '캐릭터 레벨',
      aim: '높은 명중치',
      armor: '물리 방어력',
      resist: '마법 방어력',
      conversion: '전환 기준값',
    };
    $('wpAbilities').innerHTML =
      html +
      (extras.size
        ? grid(
            ...[...extras].map((k) =>
              field(
                extraTitles[k],
                k,
                k === 'characterLevel' ? 1 : 0,
                k === 'characterLevel' ? 300 : 999999,
                1,
              ),
            ),
          )
        : '') +
      '<p class="wpNote">어빌리티 효과를 뺀 스펙을 입력하세요. ' +
      [...notes].join(' ') +
      '</p>';
    for (const el of $('wpAbilities').querySelectorAll('select')) el.value = get(s, el.dataset.wp);
  }
  function chooseAbility(k, v) {
    const i = Number(k.split('.')[1]),
      prop = k.split('.')[2];
    set(s, k, prop === 'value' ? Number(v) : v);
    if (prop !== 'value') s.ability[i].value = 0;
    if (i === 0 && prop === 'grade') {
      const allowed = Abilities.following[v];
      for (const o of s.ability.slice(1)) if (!allowed.includes(o.grade)) o.grade = allowed[0];
    }
    s.ability = Abilities.normalize(s.ability);
    drawAbility();
  }
  const periodTitle = () => P.periodNames[s.job] || '사용자 주기 버프';
  function describePeriod(a, b) {
    const tm = P.timing(s),
      x = s.periodic;
    $('wpTimerText').textContent = x.on
      ? '한 시간에 ' +
        fmt(tm.uses) +
        '회 · ' +
        [x.power ? '공·마 적용 ' + pct(tm.power * 100) : '', x.boss ? '보공 적용 ' + pct(tm.boss * 100) : '']
          .filter(Boolean)
          .join(' · ')
      : '';
    $('wpTimerDelta').innerHTML =
      x.on && (x.power || x.boss)
        ? dps
          ? '버프 적용 중 ' +
            fmt(Math.round(a.burst)) +
            ' DPS · 미적용 시 ' +
            fmt(Math.round(a.normal)) +
            ' DPS'
          : '교체 효율　버프 적용 중 ' +
            gain(100 * (b.burst / a.burst - 1)) +
            ' · 미적용 시 ' +
            gain(100 * (b.normal / a.normal - 1))
        : '';
  }

  const transformTime = () =>
    grid(
      field('변신 지속 (초)', 'rotation.duration', 0, 3600),
      field('변신 쿨 (초)', 'rotation.reuse', 1, 3600),
    );
  const transformCrit = () =>
    grid(field('변신 추가 크확 (%p)', 'rotation.crit', 0, 100), field('변신 추가 크뎀 (%p)', 'rotation.cd'));
  function chargeFields() {
    return '<div class="wpChecks">' +
      Object.entries(SkillDPS.swordCharges).map(([key, [label, , factor]]) =>
        check(label + ' 차지 ×' + factor, 'rotation.' + key)).join('') +
      check('선더 차지 ×1.25', 'rotation.thunderCharge') +
      '</div><p id="wpChargeText" class="wpNote"></p>';
  }
  function drawSkills() {
    SkillDPS.prepare(s);
    const r = s.rotation,
      names = SkillCycle.labels(s.job),
      v = s.job === '바이퍼',
      p = SkillCycle.plan(s),
      { auto } = p;
    const pair = SkillCycle.snipePair(s.job, r);
    const swings = s.job === '아란' ? SkillDPS.swingOrder(r.primary) : [];
    const ids = names
      .map((_, i) => String(i))
      .filter(i => s.job !== '아란' || !['2', '3'].includes(i))
      .filter((i) => names[i] !== '어드밴스드 차지' || SkillDPS.chargeInfo(r).types.length);
    const choices = options(
      ids,
      ids.map((i) => (v && Number(i) < 2 ? names[i] + (i === '1' ? ' (비변신)' : ' (변신)') : names[i])),
    );
    const main = (v ? '<option value="auto">변신 자동 전환</option>' : '') + choices;
    const fill = ids.filter((id) => id !== r.primary && !(v && id === '0'));
    const counts = Array.from({ length: 15 }, (_, i) => i + 1);
    const defaults = SkillCycle.initial(s.job);
    r.optimize ??= r.primary === defaults.primary && r.secondary === defaults.secondary;
    $('wpPicker').innerHTML =
      '<div class="wpChecks">' +
      check('타깃별 최고 DPS 자동 선택', 'rotation.optimize') +
      '</div>' +
      '<div class="wpPair">' +
      select('주력기', 'rotation.primary', main) +
      select(
        '타깃 수',
        'rotation.targetCount',
        options(
          counts,
          counts.map((n) => n + '타깃'),
        ),
      ) +
      '</div>' +
      (s.job === '아란'
        ? field('캐릭터 레벨', 'characterLevel', 1, 300, 1) +
          field('시작 콤보', 'rotation.comboStart', 0, 30000, 1) +
          (swings.length ? select('콤보 누적 가정', 'rotation.comboUnit', options(['hit', 'cast'],
            ['적중 대상 × 타수', '적중 대상 × 동작당 1회'])) +
            '<div class="wpChecks">' + check('콤보 배리어 · 5분마다 사용', 'rotation.barrier') + '</div>' +
            '<div class="wpPair">' + select('첫 배리어', 'rotation.barrierStart',
              options(['ready', 'later'], ['200콤보 도달 후', '5분 경과 후'])) +
            field('배리어 시전 (ms)', 'rotation.barrierMs', 0, 120000, 1) + '</div>' +
            '<p class="wpNote">연계가 끝나고 200콤보 이상일 때 사용해요. 사용 직후 0콤보로 돌아가요.</p>' :
            '<p class="wpNote">직접 입력 스킬은 시작 콤보를 유지해요.</p>')
        : '') +
      (swings.length ? '' : auto
        ? transformTime()
        : '<div class="wpPair">' +
          select(
            pair ? '보조기 (쿨마다 사용)' : '대기 중 보조기',
            'rotation.secondary',
            options(
              fill,
              fill.map((i) => names[i]),
            ),
          ) +
          field(
            pair ? '스나이핑 쿨 (초)' : '주력기 쿨 (초)',
            'rotation.book.' + (pair ? p.q : p.p) + '.cool',
            0,
            3600,
          ) +
          '</div>' +
          (pair
            ? '<div class="wpChecks">' + check('스나이핑을 쿨마다 사용', 'rotation.useSnipe') + '</div>'
            : ''));
    for (const el of $('wpPicker').querySelectorAll('select')) el.value = get(s, el.dataset.wp);
    const elementSelect = (i, role) =>
      select(
        role + ' 속성',
        'rotation.book.' + i + '.element',
        options(SkillDPS.elements, SkillDPS.elements),
      );
    const pal = s.job === '팔라딘';
    $('wpElements').innerHTML =
      s.job === '아란'
        ? '<p class="wpNote">스킬 속성은 직업 버프의 스노우 차지 설정을 따릅니다.</p>'
        : pal
          ? chargeFields()
          : '<div class="wpPair">' +
            elementSelect(p.p, auto ? '변신 중' : '주력기') +
            elementSelect(p.q, auto ? '비변신' : '보조기') +
            '</div>' +
            (SkillDPS.isMage(s.job)
              ? '<div class="wpChecks">' + check('반감 시 속성 자동 해제', 'rotation.resetElement') + '</div>'
              : '');
    if (s.job === '다크나이트')
      $('wpElements').insertAdjacentHTML(
        'beforeend',
        '<div class="wpChecks">' +
          check('아킬레스 모드', 'rotation.achilles') +
          check('버서크 ×2 (HP 20% 이상)', 'rotation.berserk') +
          '</div><p id="wpKnightText" class="wpNote"></p><p class="wpNote">아킬레스 모드를 켜면 버스터는 보스 우선 1타깃, 계수 +10%p예요. 쓰레셔는 계수 +50%p, 크확은 +10%p예요. 아래 수치는 모드 적용 전 기준입니다.</p>',
      );
    for (const el of $('wpElements').querySelectorAll('select')) el.value = get(s, el.dataset.wp);
    $('wpManual').hidden = auto;
    $('wpManual').innerHTML =
      check(pair ? '주력기 횟수 제한' : '보조기 횟수 지정', 'rotation.manual') +
      field('사이클당 횟수', 'rotation.casts', 0, 999, 1);
    const block = (i, title, showCool) => {
      const k = 'rotation.book.' + i + '.';
      return (
        '<div class="wpSkillName">' +
        title +
        ' · ' +
        names[i] +
        '</div>' +
        grid(
          field(isMage() ? '기본 공격력' : '계수 (%)', k + 'skill', 1, 99999),
          field('타수', k + 'hits', 1, 999, 1),
          field('기본 동작 (ms)', k + 'delay', 1, 99999, 1),
          field('충전·선딜 (ms)', k + 'chargeMs', 0, 120000, 1),
          field('후딜 (ms)', k + 'recoveryMs', 0, 120000, 1),
          showCool ? field('쿨 (초)', k + 'cool', 0, 3600) : '',
          field('최대 타깃 수', k + 'limit', 1, 15, 1),
          SkillDPS.distributed(names[i])
            ? ''
            : field(
                names[i] === '체인 라이트닝' ? '전이 유지율 (%)' : '추가 대상 피해 (%)',
                k + 'retain',
                0,
                200,
              ),
        ) +
        check('공속 고정', k + 'fixed') +
        '<p class="wpNote" id="wpTime' + i + '"></p>'
      );
    };
    $('wpTune').innerHTML = swings.length ? swings.map(i => block(i, '연계', false)).join('') :
      block(p.p, auto ? '변신 중' : '주력기', auto || pair) +
      block(p.q, auto ? '비변신' : '보조기', !pair) +
      (v && (p.p === 0 || p.q === 0) ? transformCrit() : '');
  }
  function timeText(t) {
    const steps = [
      t.setup ? '은신 ' + fmt(t.setup) : '',
      t.charge ? '충전·선딜 ' + fmt(t.charge) : '',
      '동작 ' + fmt(t.motion),
      t.recovery ? '후딜 ' + fmt(t.recovery) : '',
    ].filter(Boolean);
    return steps.join(' + ') + (steps.length > 1 ? ' = ' + fmt(t.total) : '') + 'ms';
  }
  function describeSkill() {
    const r = s.rotation,
      a = SkillCycle.plan(s),
      names = SkillCycle.labels(s.job);
    for (const [i, time] of [[a.p, a.mainTime], [a.q, a.subTime]]) {
      if ($('wpTime' + i)) $('wpTime' + i).textContent = timeText(time);
    }
    const swings = s.job === '아란' ? SkillDPS.swingOrder(r.primary) : [];
    for (const i of swings) $('wpTime' + i).textContent = timeText(SkillCycle.actionTime(s, i, a.speed));
    if (s.job === '신궁') {
      const pierce = SkillCycle.actionTime(s, 2, a.speed);
      $('wpPierceTime').textContent = '피어싱 예시 · ' + timeText(pierce);
    }
    const manual = $('wpManual');
    const disabledPair = SkillCycle.snipePair(s.job, r) && !a.snipe;
    manual.hidden = !!swings.length || a.auto || disabledPair || !(a.snipe || a.main.cool);
    manual.querySelector('input[type=number]').disabled = !r.manual;
    let note = '';
    if (swings.length) note = swings.map(i => names[i]).join(' → ') + ' 반복';
    else if (a.auto) {
      note = '변신 중 데몰리션 ' + pct(a.ratio * 100) + ' · 비변신 중 피스트 ' + pct(100 - a.ratio * 100);
      if (r.duration > r.reuse) note += ' · 변신 비중은 최대 100%예요.';
    } else if (a.snipe) {
      note = fmt(a.cycle / 1000) + '초마다 ' + names[a.p] + ' ' + fmt(a.count) + '회 + 스나이핑 1회';
      if (r.manual && a.count < r.casts) note += ' · 쿨 안에 가능한 횟수로 제한했어요.';
    } else if (disabledPair) note = names[a.p] + ' 단독 사용 · 스나이핑 미사용';
    else if (a.main.cool) {
      note =
        fmt(a.cycle / 1000) + '초마다 ' + names[a.p] + ' 1회 + ' + names[a.q] + ' ' + fmt(a.count) + '회';
      if (r.manual && a.count < r.casts) note += ' · 쿨 안에 가능한 횟수로 제한했어요.';
      if (a.subRate < (a.count * 1000) / a.cycle) note += ' · 보조기 쿨에 따라 사용 빈도가 줄어요.';
    } else note = names[a.p] + ' 연속 사용 · 쿨타임을 넣으면 보조기를 사용해요.';
    $('wpCycle').textContent = (r.optimize ? '직접 설정 기준 · ' : '') + note;
    if (s.job !== '팔라딘' && s.job !== '아란')
      $('wpElements').querySelectorAll('select')[1].disabled =
        disabledPair || (!a.auto && !a.main.cool && !a.snipe);
  }
  function gearFields() {
    const manual = s.equip.mode === 'manual';
    for (const b of root.querySelectorAll('[data-gear-mode]'))
      b.setAttribute('aria-pressed', b.dataset.gearMode === s.equip.mode);
    const bless = field('정여축 레벨 합', 'bless', 0, 200, 1);
    $('wpGearFields').innerHTML = manual
      ? '<div class="wpPair">' + field('정여축 포함 합계', 'equip.total', 0, 99999) + bless + '</div>'
      : grid(
          field('장갑', 'equip.gloves'),
          field('뱃지', 'equip.badge'),
          bless,
          field('염주', 'equip.beads'),
          field('카혼목', 'equip.pendant'),
          field('얼굴장식', 'equip.face'),
          field('눈장식', 'equip.eye'),
          field('반지 합계', 'equip.rings'),
          field('기타 장비', 'equip.other'),
        );
    $('wpGearDesc').textContent =
      (manual ? '정여축을 포함하세요. ' : '') +
      (isMage() ? 'INT로 오르는 마력은 자동 계산해요. ' : '') +
      '무기·버프·어빌리티는 제외하세요.';
  }
  function summonControls() {
    if (!dps || !s.rotation.summons.length) return '';
    return '<div class="wpRule"></div><h3>소환수</h3>' + s.rotation.summons.map((p, i) => {
      const k = 'rotation.summons.' + i + '.';
      const duration = p.duration ? p.duration + '초 지속' : '1회 투하';
      return `<div class="wpGuild">
        <div class="wpRow">${check(p.name, k + 'enabled')}<small id="wpPet${i}"></small></div>
        <details class="wpDetails"><summary>공격 주기 · 타수 · 가동률</summary>
          ${grid(field('공격력', k + 'skill', 1, 99999, 1), field('타수', k + 'hits', 1, 99, 1),
            field('주기 (ms)', k + 'delay', p.duration ? 1 : 5000, 120000, 1), field('가동률 (%)', k + 'uptime', 0, 100, 1),
            field('최대 타깃 수', k + 'limit', 1, 15, 1), select('속성', k + 'element', options(SkillDPS.elements, SkillDPS.elements)))}
          ${field('보정 전 1타 피해 (0이면 자동 추정)', k + 'rawHit', 0, 999999999, 1)}
          <p class="wpNote">${duration} · 보공·총뎀·방어율·반감 적용 전 수치를 입력하세요.</p>
        </details></div>`;
    }).join('') + '<p class="wpNote">공격 주기와 1타 피해는 추정치예요.</p>';
  }
  function calculationGuide(magic) {
    const basis = dps
      ? '모든 타깃의 방어율과 반감이 같다고 가정해요. 자동 선택은 타깃 수마다 합계 DPS가 가장 높은 조합을 적용해요.'
      : '같은 스킬을 한 번 썼을 때의 평균 피해로 비교해요. 주력기 DPS 탭에서 바꾼 설정은 여기에 적용되지 않아요.';
    const power = magic
      ? '마력%는 INT와 장비 마력에 적용하고 정여축과 어빌리티 마력은 나중에 더해요.'
      : '공격력%는 착용한 장비에만 적용해요. 정여축·탄환·어빌리티 공격력은 나중에 더해요.';
    return `<details class="wpBox wpHelp">
      <summary>${dps ? 'DPS 계산 기준' : '잠재 비교 기준'}</summary>
      <p>${basis}</p>
      <p>보공과 총뎀은 더해서 적용해요. 방무는 보스 방어율을 초과해도 추가 피해를 주지 않아요.</p>
      <p>${power} 메이플 용사는 순수 AP에만 적용해요.</p>
      <p>파티 버프를 해제해도 길드 스킬과 직업 버프는 유지돼요. 주기 버프는 1시간 중 실제 적용 시간만 반영해요.</p>
      <p>${link('https://mapleplanet.io/guide/probability', '공식 잠재·어빌리티 표')} · ${patch(623, '길드 스킬과 방무 공식')}</p>
    </details>`;
  }
  function pageView() {
    SkillDPS.selectChargeBoss(s, boss, true);
    SkillDPS.prepare(s);
    const [stat, secondary] = P.jobs[s.job],
      magic = isMage(),
      pow = magic ? '마력' : '공격력';
    const wf = (label, k, max = 999) => field(label, 'effects.' + k, 0, max);
    const jobField = select('직업', 'job', jobOptions(true));
    const swordField = (swap = false) => s.hand
      ? select(swap ? '후보 무기 종류' : '무기 종류', swap ? 'swap.hand' : 'hand',
          options(Object.keys(P.swords), Object.values(P.swords).map((x) => x.label + ' · ' + x.name)))
      : '';
    const choices = SkillDPS.weaponChoices(s);
    if (!choices.some((o) => o.key === s.self.weaponSkill)) s.self.weaponSkill = 'default';
    const strafe = SkillCycle.labels(s.job).indexOf('스트레이프');
    const showStrafe = !dps && strafe >= 0 && (s.self.weaponSkill === String(strafe) ||
      (s.job === '신궁' && s.self.weaponSkill === 'default'));
    const comparisonSkill = !dps && choices.length > 1
      ? select('잠재 비교 기준 스킬', 'self.weaponSkill', options(choices.map((o) => o.key), choices.map((o) => o.name)))
      : '';
    const shield = P.shieldSlot(s) || (swapping() && P.shieldSlot(P.candidate(s)));
    const additions = [
      shield && s.shield.enabled ? '방패' : '',
      s.dragon?.enabled ? '드래곤 장비' : '',
    ].filter(Boolean);
    const shieldPanel = shield ? `<div class="wpGuild">
      ${check(s.hand ? '한손검 방패' : '방패', 'shield.enabled')}
      ${s.shield.enabled ? grid(field('윗작 ' + stat, 'shield.stat', 0, 9999, 1), field('밑작 ' + stat + ' (%)', 'shield.pct', 0, 100, 1)) : ''}
    </div>` : '';
    const dragonPanel = s.dragon ? `<div class="wpGuild">
      ${check('드래곤 장비', 'dragon.enabled')}
      ${s.dragon.enabled ? field('4부위 합산 INT', 'dragon.stat', 0, 9999, 1) : ''}
    </div>` : '';
    const reset = `<button type="button" id="wpReset">${undo ? '되돌리기' : '직업 예시 불러오기'}</button>`;
    const character = `     <section class="wpBox">
      <div class="wpRow"><h3>${Artwork.picture('operator')}캐릭터 스펙</h3>${dps ? '' : reset}</div>
      ${dps ? '' : '<div class="dpsJob">' + jobField + '</div>'}
      ${comparisonSkill}
      ${swordField()}<p class="wpNote" id="wpSword" ${s.hand ? '' : 'hidden'}></p>
      ${showStrafe ? grid(field(s.job + ' 스트레이프 (%)', 'rotation.book.' + strafe + '.skill', 1, 99999), field('타수', 'rotation.book.' + strafe + '.hits', 1, 999, 1)) : ''}
      <div class="wpPair">${select('방어구', 'outfit', options(['one', 'two'], ['전신 · 4,000', '상하의 · 4,500']))}${field('무기 제외 ' + stat, 'main', 1, 99999)}</div>
      <div class="wpPair">${field('기존 주스탯 (%)', 'mainPct')}${field('무기 ' + stat, 'weaponStat')}</div>
      <p class="wpNote">주스탯과 장비 %에서 무기·어빌·버프${additions.length ? '·' + additions.join('·') : ''}는 빼고 입력하세요.</p>
      ${shieldPanel}${dragonPanel}
      <p class="wpNote" id="wpStatBasis"></p>
      <div class="wpRule"></div>
      <div class="wpRow"><h3>${Artwork.gear(s.job, s.hand)}무기 설정</h3><span id="wpTotal"></span></div>
      <div class="wpPair">${field('무기 레벨', 'level', 1, 300, 1)}${field(P.ammoName(s.job) ? '무기 합공 (' + P.ammoName(s.job) + ' 포함)' : '무기 ' + pow, 'weapon', 1, 99999)}</div>
      <p class="wpNote">무기 잠재를 제외한 ${P.ammoName(s.job) ? '합공' : pow}만 입력하세요.</p>
      ${s.job === '아란' ? '<div class="wpShort"><button type="button" data-board>보핑 예시 적용 · 95제 / 114</button></div>' : ''}
      <div class="wpRule"></div>
      <section class="wpEquip" aria-label="무기 제외 ${pow}">
        <div class="wpRow"><h3>무기 제외 ${pow}</h3><strong id="wpGearSum"></strong></div>
        <div class="wpShort"><button data-gear-mode="parts">장비별 계산</button><button data-gear-mode="manual">합계 직접 입력</button></div>
        <div id="wpGearFields"></div><p class="wpNote" id="wpGearDesc"></p>
        <div class="wpGearBreak" id="wpGearBreak"></div>
      </section>
      <section class="wpGuild" aria-label="반레온 추가 장비"><div class="wpRow"><h3>반레온 추가 장비</h3>${check('반레온 6세트', 'vonLeon')}</div>
      <p class="wpNote" id="wpSetNote"></p>
      </section>
      <section class="wpGuild" aria-label="길드 스킬"><div class="wpRow"><h3>길드 스킬</h3><small>패시브</small></div>
      <div class="wpChecks">${check('길드 보공 +5%', 'guild.boss')}${check('길드 방무 +10%', 'guild.ignore')}</div>
      <p class="wpNote" id="wpGuildSummary"></p></section>
      <details class="wpDetails"><summary>세부 스탯</summary>
       ${grid(
         field(pow + ' (%)', 'powerPct'),
         field('기타 ' + pow, 'extra'),
         P.ammoName(s.job) ? field('합공 중 ' + P.ammoName(s.job), 'ammo', 0, 9999) : '',
         secondary ? field('부스탯 ' + secondary, 'sub', 0, 99999) : '',
         secondary ? field('부스탯 (%)', 'subPct') : '',
         s.job === '섀도어' ? field('부스탯 STR', 'third') : '',
         !magic ? field('무기 상수', 'factor', 0.01, 20) : '',
         field('기본 크확 (%)', 'crit', 0, 100),
         field('기본 크뎀 (%)', 'cd'),
       )}
       <p class="wpNote">크확·크뎀에는 상시 패시브만 포함하세요. 직업 버프는 기타 ${pow}에서 빼 주세요.</p>
      </details>
     </section>
     <section class="wpBox" aria-label="어빌리티 설정">
     <div class="wpRow"><h3>어빌리티</h3><button data-empty-ability>세 줄 비우기</button></div>
     <div id="wpAbilities"></div></section>`;
    const skills = dps
      ? `     <section class="wpBox" aria-label="스킬 설정">
  <div class="wpRow"><h3>${Artwork.gear(s.job, s.hand)}스킬 설정</h3>${reset}</div>
  <div class="dpsJob">${jobField}</div><div id="wpPicker"></div>
  <div id="wpManual"></div>
  <p id="wpCycle"></p><div id="wpElements"></div>
  ${s.job === '신궁' ? '<p class="wpNote" id="wpPierceTime"></p>' : ''}
  <details class="wpDetails"><summary>스킬 수치 · 충전 · 후딜</summary>
  <div id="wpTune"></div>
  <p class="wpNote">공속은 동작 시간에만 적용돼요. 충전이나 후딜이 동작 시간에 이미 포함됐다면 해당 칸은 0으로 두세요.</p></details>
 ${summonControls()}
 </section>`
      : '';
    const boost = SkillCycle.boostNames[s.job];
    const snow =
      s.job === '아란'
        ? `<div class="wpRule"></div>${select('스노우 차지', 'self.snow', options(['auto', 'on', 'off'], ['자동 · 반감 후 높은 쪽', '켜기 · 얼음 ×1.10', '끄기 · 물리']))}<p class="wpNote" id="wpSnow"></p>`
        : '';
    const bonus = P.bonuses[s.job];
    const extraOwn =
      (bonus ? '<div class="wpChecks">' + check(bonus[0], 'self.active') + '</div>' : '') +
      (dps && s.job === '캡틴'
        ? '<div class="wpChecks">' + check('어드밴스드 호밍 · 1타깃 피해 +20%', 'rotation.homing') + '</div>' +
          field('호밍 유지율 (%)', 'rotation.homingUptime', 0, 100) +
          '<p class="wpNote">본체 공격의 첫 대상에만 곱하는 추정치예요. 소환수는 제외합니다.</p>' : '') +
      (!dps && s.job === '아란' ? field('콤보 카운트', 'self.combo', 0, 30000, 1) : '') +
      (SkillCycle.evadeSkills[s.job]
        ? '<h3>' + SkillCycle.evadeSkills[s.job] + ' · 회피 후 확정 크리</h3>' +
          select('회피 효과 계산', 'self.evadeMode', options(['rate', 'share'], ['분당 회피 성공 횟수', '확정 크리 타격 비중 직접 입력'])) +
          (s.self.evadeMode === 'rate'
            ? field('분당 회피 성공 (회)', 'self.evadesPerMinute', 0, 600)
            : field('확정 크리 구간의 타격 비중 (%)', 'self.evadeShare', 0, 100)) +
          '<p class="wpNote">회피에 성공하면 30% 확률로 1초간 크리티컬이 확정돼요.</p>' +
          '<p class="wpNote" id="wpEvadeInfo"></p>' + (dps ? '<div class="wpShort" id="wpEvadeCases"></div>' : '')
        : '') +
      (!dps && s.job === '바이퍼'
        ? '<details class="wpDetails"><summary>슈퍼트랜스폼 · 보스 크리티컬</summary>' +
          transformTime() + transformCrit() +
          '<p class="wpNote">자동 전환은 변신 중 데몰리션, 평소 피스트를 사용해요.</p></details>'
        : '') +
      (s.job === '섀도어'
        ? '<div class="wpChecks">' + check('다크 사이트 · 암살 ×2.5', 'rotation.darkSight') + '</div>' +
          (dps ? field('암살 전 은신 준비 (ms)', 'rotation.sightMs', 0, 120000, 1) : '')
        : '') +
      (!dps && s.job === '팔라딘' ? chargeFields() : '') +
      (!dps && s.job === '다크나이트'
        ? '<div class="wpChecks">' +
          check('아킬레스 모드', 'rotation.achilles') +
          check('버서크 ×2', 'rotation.berserk') +
          '</div>'
        : '');
    const ownTitle = dps ? '직업 버프와 공속' : '직업 버프';
    const ownPanel = `<section class="wpBox" aria-label="${ownTitle}"><div class="wpRow"><h3>${ownTitle}</h3><button data-own-all>최대 적용</button></div>
    ${extraOwn}<p id="wpOwnInfo" class="wpNote"></p>
    ${bonus ? `<details class="wpDetails"><summary>직업 효과 수치 수정</summary>${field(['rate', 'shadow'].includes(bonus[2]) ? '추가 피해 (%)' : pow + ' 증가', 'self.value', 0, 999)}<p class="wpNote">직업 효과를 기타 공·마에 중복 입력하지 마세요. 발동 조건을 충족한 상태의 예시입니다.</p></details>` : ''}
    ${snow}<div class="wpRule"></div><h3>메이플 용사</h3>
    <div id="wpMW" class="wpMW" role="group" aria-label="메이플 용사 효과 비교"></div>
    <p class="wpNote" id="wpMWInfo"></p>
    <details class="wpDetails"><summary>순수 AP 수정</summary>
      ${grid(field('순수 ' + stat, 'self.mainAP', 0, 9999, 1), secondary ? field('순수 ' + secondary, 'self.subAP', 0, 9999, 1) : '', s.job === '섀도어' ? field('순수 STR', 'self.thirdAP', 0, 9999, 1) : '')}
      <p class="wpNote">장비·버프를 뺀 AP를 입력하세요. 주스탯에 메용을 이미 더했다면 ‘끔’을 선택하세요.</p>
    </details>
    ${dps ? `<div class="wpRule"></div>
    <div class="wpChecks">${boost ? check(boost, 'self.booster') : '<span class="wpNote">비숍은 자체 부스터 없음</span>'}</div>
    <p class="wpNote" id="wpSpeedInfo"></p>
    ${s.job === '신궁' ? '<p class="wpNote" id="wpWindCompare"></p>' : ''}
    <details class="wpDetails"><summary>기본 공속과 부스터 단계 수정</summary><div class="wpPair">${field(magic ? '기본 마법 공속' : '무기 기본 공속', 'speed', 2, 9, 1)}${boost ? field('부스터 단계', 'self.steps', 0, 3, 1) : ''}</div>
    <p class="wpNote">버프 전 공속을 입력하세요. 가장 빠른 공속은 2단계예요.</p></details>` : ''}
    </section>`;
    const buffs = `<section class="wpBox" aria-label="파티 버프">
      <div class="wpRow"><h3>${Artwork.picture('potion')}파티 버프</h3><div class="wpShort"><button data-buff="all">전체 적용</button><button data-buff="off">해제</button></div></div>
      <div class="wpWorld"><span>보스 버프</span><b id="wpWin"></b></div>
      <div class="wpWins" role="group" aria-label="보스 버프">${Object.entries(P.victory)
        .map(
          ([id, [title, atk, magic]]) =>
            '<button data-win="' +
            id +
            '" title="공격력 +' +
            atk +
            ' · 마력 +' +
            magic +
            '">' +
            Artwork.sprite(id === 'horn' ? 'crystal' : id) +
            title +
            '</button>',
        )
        .join('')}</div>
      <div class="wpSharp" role="group" aria-label="샤프 아이즈">
       ${['off', 'full', 'small'].map((v, i) => '<button data-sharp="' + v + '" aria-pressed="' + (s.buffs.sharp === v) + '">' + ['샾 없음', '샾', '쓸샾'][i] + '</button>').join('')}
      </div>
      <div class="wpChecks">${dps ? check(['바이퍼', '스트라이커'].includes(s.job) ? '윈부 (자체)' : '윈부', 'buffs.wind', magic) : ''}${check('분노', 'buffs.rage', magic)}${check('뿌리기', 'buffs.spray')}${check('영메', 'buffs.echo')}${check('기타 버프', 'buffs.other')}</div>
      <p class="wpNote" id="wpBuffText"></p>
<div class="wpRule"></div>
      <div class="wpRow"><h3>주기 버프</h3>${check(periodTitle(), 'periodic.on')}</div>
      <p class="wpNote" id="wpTimerText"></p>
      <p class="wpNote" id="wpTimerDelta"></p>
      <details class="wpDetails" id="wpPeriod"><summary>주기와 지속 시간 수정</summary>
       ${grid(field('사용 간격 (초)', 'periodic.interval', 1, 36000), field('공·마 증가', 'periodic.power'), field('공·마 지속 (초)', 'periodic.duration', 0, 3600), field('보공 (%)', 'periodic.boss'), field('보공 지속 (초)', 'periodic.bossDuration', 0, 3600))}
      <p class="wpNote">전투 시작과 동시에 사용하고 쿨타임마다 다시 사용해요.</p></details>
      <details id="wpEffects" class="wpDetails"><summary>버프 수치 수정</summary>
       ${grid(wf('샾 크확 (%)', 'fullCrit', 100), wf('샾 크뎀 (%)', 'fullCd'), wf('쓸샾 크확 (%)', 'smallCrit', 100), wf('쓸샾 크뎀 (%)', 'smallCd'), dps ? field('윈부 단계', 'effects.wind', 0, 2, 1) : '', wf('분노 공', 'rage'), wf('뿌리기 공', 'sprayAtk'), wf('뿌리기 마', 'sprayMagic'), wf('영메 (%)', 'echo'), wf('기타 공·마', 'otherAtk'))}
       <p class="wpNote">기타 공·마는 ‘기타 버프’를 켜야 적용돼요.</p>
      </details>
     </section>`;
    const swapPanel = dps
      ? ''
      : `<div class="wpSwap"><div class="wpShort"><button type="button" data-swap aria-pressed="${swapping()}">무기 두 개 비교</button></div>
       ${
         swapping()
           ? `${swordField(true)}<p id="wpSwapBase" class="wpNote"></p><div class="wpPair">${field('후보 무기 레벨', 'swap.level', 1, 300, 1)}${field(magic ? '후보 무기 마력' : '후보 무기 합공', 'swap.weapon', 1, 99999)}</div>
       <div class="wpPair">${select('후보 잠재 등급', 'swap.grade', options(['U', 'E', 'R'], ['유니크', '에픽', '레어']))}${field('후보 무기 ' + stat, 'swap.weaponStat')}</div>
       <p class="wpNote">${P.ammoName(s.job) ? '두 합공에 동일한 ' + P.ammoName(s.job) + '을 포함하세요. ' : ''}순위는 후보 무기의 조건을 사용합니다.</p><p id="wpSwapProof" class="wpNote"></p>`
           : '<p class="wpNote">합공이나 레벨이 다르면 두 무기를 따로 입력하세요.</p>'
       }
     </div>`;
    const current = `
      <div class="wpRow"><h3>${dps ? '현재 무기 잠재' : '세 줄 비교'}</h3>${select('잠재 등급', 'grade', options(['U', 'E', 'R'], ['유니크', '에픽', '레어']))}</div>
             ${swapPanel}<p id="wpLevel" class="wpNote"></p>
       <div id="wpLines"></div>
       <p id="wpNotice" role="status" class="wpNote"></p>`;
    const summary = `       <div id="wpTarget"></div>
       <div id="wpError" role="alert" hidden></div>
       <div id="wpSummary" aria-live="polite"></div>`;
    const layout = dps
      ? `
      <div class="dpsLayout">
        <div class="wpStack dpsColumn"><div class="dpsPicker">${skills}</div>
        <div class="dpsBuffs wpStack">${ownPanel}${buffs}</div></div>
        <div class="wpStack dpsColumn">
        <section class="wpBox wpCompare dpsResult" aria-label="주력기 DPS 결과">${summary}</section>
        <div class="wpStack dpsSpec">
          <section class="wpBox">
            <div class="wpRow"><h3>${Artwork.gear(s.job, s.hand)}DPS 계산 조건</h3><button id="dpsImport">무기 잠재 탭에서 불러오기</button></div>
            <p class="wpNote">같은 직업의 스펙과 버프를 가져와요. 스킬 설정은 유지돼요.</p>
            <div class="wpRule"></div>${current}
          </section>${character}
        </div></div>
      </div>`
      : `
      <div class="wpLayout">
       <div class="wpStack">${character}${ownPanel}${buffs}</div>
       <div class="wpStack wpRight">
            <section class="wpBox wpCompare" aria-label="현재 잠재와 후보 비교">${summary}<div class="wpRule"></div>${current}</section>
            <section class="wpBox" aria-label="잠재 조합 순위">
       <div class="wpRow"><h3>잠재 조합 순위</h3><span id="wpCount"></span></div>
       <div class="wpFilters">
        <input type="search" aria-label="잠재 조합 검색" id="wpSearch" placeholder="보방방, 방방총, 마력…" value="${h(term)}">
        <select aria-label="동일 등급 줄 수" id="wpGradeCount"></select>
       </div>
       <div class="wpQuick">${['', '보방방', '방방총', '보보방', magic ? '마마마' : '보방공'].map((w) => '<button data-term="' + w + '">' + (w || '전체') + '</button>').join('')}</div>
       <div id="wpRank"></div>
       <div id="wpPager"></div>
       <p class="wpNote" id="wpCounts"></p>
     </section>
    </div>
   </div>`;
    root.innerHTML = `
    <div class="wpHeader"><h2 class="mapleTitle">${Artwork.picture(dps ? 'pirate' : 'manji')}${dps ? '주력기 DPS 계산기' : '무기 잠재 효율 계산기'}</h2><span id="wpStorage"></span></div>
       <nav id="wpBosses" aria-label="대상 보스"></nav>
    ${dps ? '' : `<div id="wsApplied" class="wpRow" role="status" hidden>현재 설정에 반영했어요.<button type="button" data-ws-undo>반영 취소</button></div>`}
    ${layout}
    ${calculationGuide(magic)}`;
    for (const el of root.querySelectorAll('select[data-wp]')) el.value = get(s, el.dataset.wp);
    gearFields();
    if (dps) drawSkills();
    drawAbility();
    drawBoss();
    rebuild();
    buffState();
    refresh();
  }

  function drawBoss() {
    $('wpBosses').innerHTML = targets
      .map((id) => {
        const b = BOSSES[id];
        return (
          '<button aria-label="' +
          bossLabel(id) +
          '" title="' +
          bossLabel(id) +
          '" data-pick="' +
          id +
          '" aria-pressed="' +
          (id === boss) +
          '">' +
          Artwork.sprite(b.icon) +
          '<span>' +
          b.short +
          '<small>' +
          (b.arms ? '80·90' : b.defense || 0) +
          '%</small></span></button>'
        );
      })
      .join('');
    const b = BOSSES[boss];
    $('wpTarget').innerHTML =
      '<div class="wpRow"><h3>' +
      Artwork.sprite(b.icon) +
      (b.name || boss) +
      (boss === '카오스 핑크빈' ? ' 본체' : '') +
      '</h3><span class="wpDefense">방어율 ' +
      (b.defense
        ? '<input aria-label="보스 방어율" id="wpDef" type="number" min="0" max="99" required step="any" value="' +
          defense() +
          '">'
        : '0') +
      '%</span></div>' +
      (boss === '하드 반레온'
        ? '<p class="wpNote">권장 레이팅 250 기준이에요. 레이팅 미달로 인한 피해 감소는 제외했어요.</p>'
        : '') +
      (b.arms
        ? '<div class="wpShort"><button data-arm="body" aria-pressed="' +
          !arms +
          '">본체 80%</button><button data-arm="arms" aria-pressed="' +
          arms +
          '">팔 90%</button></div>'
        : '') +
      (dps && boss === '두꺼비'
        ? `<div class="wpShort"><button data-phase="one" aria-pressed="${!phase2}">1페이즈</button><button data-phase="two" aria-pressed="${phase2}">2페이즈 이후</button>${phase2 ? '<button data-phase="holy" aria-pressed="' + holy + '">성속성 반감 가정</button>' : ''}</div>`
        : '');
  }
  function rebuild() {
    t = P.table(s.level, s.grade);
    candidateTable = swapping() ? P.table(s.swap.level, s.swap.grade) : t;
    if (dps) SkillDPS.syncPotential(s, boss, defense(), t);
    else {
      const candidate = P.candidate(s);
      const key = candidate.grade + '/' + candidate.level;
      if (key !== groupKey) {
        groups = P.combinations(candidateTable);
        groupKey = key;
      }
    }
    let adjusted = false;
    for (const k of ['current', 'target']) {
      const values = linesFor(k);
      const valid = P.compatible(tableFor(k), values);
      if (valid.some((x, i) => x !== values[i])) adjusted = true;
      values.splice(0, values.length, ...valid);
    }
    $('wpNotice').textContent = adjusted
      ? '선택할 수 없는 옵션을 조정했습니다. 보공 30%는 가능하면 20%로 바꾸고 나머지는 비웠어요.'
      : '';
    if (dps) return drawLines();
    $('wpGradeCount').innerHTML = options(
      ['', '1', '2', '3'],
      ['모든 등급 조합', ...[1, 2, 3].map((n) => P.names[P.candidate(s).grade] + ' ' + n + '줄')],
    );
    $('wpGradeCount').value = gradeCount;
    drawLines();
  }
  function potentialLimit(level, table) {
    const boss = table.byId.has('U-boss30') ? '보공 20%·30%'
      : table.byId.has('U-boss20') ? '보공 20%' : '보공 없음';
    return level + '제 · ' + boss;
  }
  function drawLines() {
    $('wpLevel').textContent = (swapping() ? '현재 ' : '') + potentialLimit(s.level, t);
    if (swapping()) $('wpSwapProof').textContent = '후보 ' + potentialLimit(s.swap.level, candidateTable);
    $('wpLines').innerHTML = (dps ? ['current'] : ['current', 'target'])
      .map((k, j) => {
        const label = j ? '비교 후보' : '현재 잠재';
        return (
          '<div class="wpLine"><div class="wpLineTitle"><strong>' +
          (dps ? h(boss) : label) +
          '</strong>' +
          (dps ? '<div class="dpsPotentialMode" role="group" aria-label="잠재 적용 방식">' +
            '<button data-line-action="auto" aria-pressed="' + SkillDPS.autoPotential(s, boss) + '">보스별 자동</button>' +
            '<button data-line-action="manual" aria-pressed="' + !SkillDPS.autoPotential(s, boss) + '">직접 설정</button></div>' : '') +
          '<button data-line-action="' +
          k +
          '">' +
          (j ? '1위 적용' : '비우기') +
          '</button></div><div class="wpOptions">' +
          linesFor(k)
            .map((id, i) => {
              const opts = P.slots(tableFor(k), i),
                grades = [...new Set(opts.map((x) => x.grade))];
              return (
                '<select aria-label="' +
                label +
                ' ' +
                (i + 1) +
                '줄" data-line="' +
                k +
                '" data-i="' +
                i +
                '" class="wp' +
                (tableFor(k).byId.get(id)?.grade || 'N') +
                '"><option value="">' + (dps && i === 2 ? '잡옵션 (효과 없음)' : '없음') + '</option>' +
                grades
                  .map(
                    (g) =>
                      '<optgroup label="' +
                      P.names[g] +
                      '">' +
                      opts
                        .filter((o) => o.grade === g)
                        .map(
                          (o) =>
                            '<option value="' +
                            o.id +
                            '" ' +
                            (o.id === id ? 'selected' : '') +
                            '>' +
                            P.names[o.grade] +
                            ' · ' +
                            o.text +
                            '</option>',
                        )
                        .join('') +
                      '</optgroup>',
                  )
                  .join('') +
                '</select>'
              );
            })
            .join('') +
          '</div></div>'
        );
      })
      .join('');
  }
  const passiveNames = {
    아란: '콤보 크리티컬 기본',
    보우마스터: '크리티컬 샷 + 샾 패시브',
    신궁: '크리티컬 샷 + 샾 패시브',
    윈드브레이커: '크리티컬 샷',
    나이트로드: '크리티컬 스로우',
    나이트워커: '크리티컬 스로우',
    바이퍼: '스턴 마스터리 패시브',
    에반: '크리티컬 매직',
  };
  function criticalView(spec, a, result, parts) {
    const { job, crit, cd } = s;
    const { source, own } = a;
    const plan = SkillCycle.plan(spec);
    const names = SkillCycle.labels(job);
    const skills = parts || [
      { name: names[plan.p], rate: plan.mainRate, critical: a.critical.main },
      { name: names[plan.q], rate: plan.subRate, critical: a.critical.sub },
    ];
    const rows = skills.filter((p) => !p.summon && p.rate > 0).map(({ name, critical: c }) => {
      const sk = name === '스트레이프' ? spec.rotation.book[names.indexOf(name)] : null;
      const info = [h(name) + (sk ? ' ' + fmt(sk.skill) + '% × ' + fmt(sk.hits) + '타' : '') + ' · 평균 크확 ' + pct(c.average) + ' · 크뎀 ' + pct(c.cd)];
      if (c.finish) info.push('일반 ' + pct(c.chance) + ' / 마지막 ' + c.finish + '타 ' + pct(c.finishChance));
      if (c.evade) info.push('기본 ' + pct(c.chance) + ' / 확정 구간 ' + pct(c.evade));
      if (c.excess > 0) info.push('크확 ' + pct(c.excess) + 'p 초과');
      return '<span>' + info.join(' · ') + '</span>';
    });
    const defaultBase = crit === P.jobs[job][5] && cd === P.jobs[job][6];
    const label = defaultBase ? passiveNames[job] || '기본' : '직접 입력';
    const sources = [
      label + ' ' + pct(crit) + ' / ' + pct(cd),
      own.stacks ? '콤보 +' + pct(own.crit) + 'p / +' + pct(own.cd) + 'p' : '',
      job === '다크나이트' && s.rotation.achilles ? '아킬레스 크확 +10%p' : '',
      s.buffs.sharp !== 'off'
        ? (s.buffs.sharp === 'full' ? '샾' : '쓸샾') + ' +' + pct(source.sharp) + 'p / +' + pct(source.sharpCd) + 'p'
        : '',
      source.abilityCrit ? '어빌 크확 +' + pct(source.abilityCrit) + 'p' : '',
      source.weaponCrit ? '잠재 크확 +' + pct(source.weaponCrit) + 'p' : '',
      job === '바이퍼' && skills.some((p) => p.name === '데몰리션' && p.rate > 0)
        ? '변신 중 +' + pct(spec.rotation.crit) + 'p / +' + pct(spec.rotation.cd) + 'p'
        : '',
    ].filter(Boolean).join(' · ');
    return `<details class="wpTrace wpCritical"${root.querySelector('.wpCritical')?.open ? ' open' : ''}>
      <summary>크확 +${fmt(result.points)}%p 추가 시 ${dps ? 'DPS' : '피해'} ${gain(result.line)}</summary>
      <div>현재 무기에서 크확만 1%p 올리면 ${gain(result.one)}</div>
      ${rows.join('')}
      <p>크확 / 크뎀 · ${sources}</p>
      <p>확정 크리티컬과 크확 100%를 넘는 부분에는 추가 효과가 없어요.</p>
    </details>`;
  }
  function drawDps({
    a,
    off,
    parts,
    hits,
    unreduced,
    rule,
    count,
    comparisons,
    combo,
    knight,
    best,
    active,
    options,
    manual,
    optimize,
  }, critPanel) {
    const rounded = (n) => fmt(Math.round(n));
    const coeff = isMage() ? fmt(a.perSec * 100) : pct(a.perSec * 100);
    // 각 줄의 반올림값 합이 전체 DPS와 일치하도록 누적값을 기준으로 표시한다.
    let running = 0;
    const shown = parts.map((p) => {
      const before = Math.round(running);
      running += p.damage;
      return Math.round(running) - before;
    });
    const bodyDps = parts.reduce((sum, p, i) => sum + (p.summon ? 0 : shown[i]), 0);
    const petDps = Math.round(a.index) - bodyDps;
    for (const [i, p] of s.rotation.summons.entries()) {
      $('wpPet' + i).textContent = p.enabled
        ? fmt(p.delay / 1000) + '초 · ' + p.hits + '타 · ' + p.limit + '타깃' : '미사용';
    }
    const detail = parts
      .map(
        (p, i) => `
      <div class="dpsPart ${p.main ? '' : 'dpsSub'}">
        <div class="wpRow"><b>${h(p.name)}${p.summon ? ' · 소환수' : ''}</b><span>${fmt(shown[i])} DPS · ${pct(p.share)}</span></div>
        <div class="dpsTrack"><div style="width:${Math.min(100, p.share)}%"></div></div>
        <div class="dpsReason ${p.multiplier < 1 ? 'resisted' : ''}">${h(p.status)}</div>
        <p class="wpNote">초당 ${fmt(p.rate)}회 · ${p.n}타깃 × ${fmt(p.hits)}타 · ${p.summon ? '주기 ' + fmt(p.delay) + 'ms' : timeText(p.timing)}</p>
      </div>`,
      )
      .join('');
    const row = ({ count: n, total, average, ratio, best }) =>
      `<button type="button" data-target-count="${n}" aria-pressed="${count === n}" class="dpsTarget"><span>${n}타깃</span><b>${rounded(total)}</b><span>${rounded(average)}</span><span>×${fmt(ratio)}</span><small class="dpsTop">${optimize ? '적용' : '추천'} · ${h(best.name)}${!optimize && best.total > total ? '　' + rounded(best.total) + ' DPS' : ''}</small></button>`;
    if (knight)
      $('wpKnightText').textContent =
        '적용 중 · 버스터 ' +
        pct(knight.buster) +
        ' (최대 ' +
        knight.limit +
        '타깃) · 쓰레셔 ' +
        pct(knight.thresher) +
        ' · 크확 ' +
        pct(a.crit);
    const more = count > 6 || root.querySelector('.dpsMore')?.open;
    $('wpSummary').innerHTML = `
      <div class="wpChange">
        <div><small>${count}타깃 합계 DPS</small><strong>${rounded(a.index)}</strong></div>
        <div class="wpMini"><span>파티·주기 버프 효과 ${gain(P.change(a, off))}</span><span>해제 시 ${rounded(off.index)} DPS</span></div>
      </div>
      <p class="wpNote dpsCurrentLines">잠재 · ${SkillDPS.autoPotential(s, boss) ? '보스별 자동' : '직접 설정'} · ${lineList('current').map((o,i) => o ? h(o.text) : i === 2 ? '잡옵션' : '없음').join(' / ')}</p>
      ${parts.some((p) => p.summon) ? '<div class="wpRow"><b>본체 ' + fmt(bodyDps) + ' DPS</b><b>소환수 ' + fmt(petDps) + ' DPS</b></div>' : ''}
      ${combo ? `<div class="dpsResistance"><b>1시간 평균 · 연계 ${fmt(combo.cycleMs / 1000)}초당 +${combo.gain}콤보</b>
        <span>100콤보 ${combo.capMs == null ? '미도달' : fmt(combo.capMs / 1000) + '초'} · 첫 1분 ${rounded(combo.firstMinute)} DPS</span>
        <b>콤보 배리어 ${s.rotation.barrier ? '사용 중' : '미사용'} · 같은 연계로 비교</b>
        <span>미사용 ${rounded(combo.barrier.off)} → 5분마다 사용 ${rounded(combo.barrier.on)} DPS
          (${combo.barrier.off ? gain(100 * (combo.barrier.on / combo.barrier.off - 1)) : '차이 없음'})</span>
        <span>1시간 중 ${combo.barrier.times.length}회 사용${combo.barrier.times.length ? ' · 첫 사용 ' + fmt(combo.barrier.times[0] / 1000) + '초' : ''}</span>
      </div>` : ''}
      ${critPanel}
      <div class="dpsMatch">
       <div class="wpRow"><b>${optimize ? '자동 적용' : '직접 설정'} · ${h(active.name)}</b><span>${count}타깃</span></div>
       <div class="dpsChoices">${options.map((o) => `<button type="button" data-dps-primary="${h(o.primary)}" data-dps-secondary="${h(o.secondary)}" aria-pressed="${o.index === active.index}"><span>${h(o.name)}${o.index === best.index && options.length > 1 ? ' · 최고' : ''}</span><b>${rounded(o.total)} DPS</b></button>`).join('')}</div>
       ${best.index !== 0 ? '<p class="wpNote">' + h(best.name) + ' 선택 시 ' + h(manual.name) + ' 대비 ' + gain(100 * (best.total / manual.total - 1)) + '</p>' : ''}
       <p class="wpNote">스킬을 누르면 해당 조합으로 고정돼요.</p>
      </div>
      ${knight ? `<div class="dpsResistance"><b>아킬레스 모드 ${s.rotation.achilles ? '켜짐' : '꺼짐'} · ${count}타깃</b><span>끄기 ${rounded(knight.off)} → 켜기 ${rounded(knight.on)} DPS　${gain(100 * (knight.on / knight.off - 1))}</span></div>` : ''}
      <div class="dpsResistance ${parts.some((p) => p.multiplier < 1) ? 'resisted' : ''}">
        <b>${parts.some((p) => p.multiplier < 1) ? '반감 적용 · 피해 ' + pct(100 * (1 - a.index / unreduced)) + ' 감소' : parts.some((p) => p.status.includes('회피')) ? '속성 해제로 반감 회피' : '반감 미적용'}</b>
        <span>${h(rule.text)}</span>
        ${parts.some((p) => p.multiplier < 1) ? '<span>반감 전 ' + rounded(unreduced) + ' → 반감 후 ' + rounded(a.index) + ' DPS</span>' : ''}
      </div>
      <div class="wpNumbers">
        <div><span>본체 초당 계수</span><strong>${coeff}</strong><small>크리티컬 기댓값 포함</small></div>
        <div><span>초당 타수</span><strong>${fmt(hits)}타</strong><small>본체 잔여 방어율 ${pct(a.left)}</small></div>
      </div>
      <div class="wpRule"></div><h3>타깃 수별 DPS</h3>
      <div class="dpsTable" role="group" aria-label="타깃별 DPS 비교">
        <div class="dpsTarget dpsHead"><span>대상</span><span>합계 DPS</span><span>대상당 평균</span><span>1타깃 대비</span></div>
        ${comparisons.slice(0, 6).map(row).join('')}
        <details class="dpsMore" ${more ? 'open' : ''}><summary>7~15타깃</summary>${comparisons.slice(6).map(row).join('')}</details>
      </div>
      <p class="wpNote">행을 눌러 타깃 수를 바꾸세요. 평균에는 맞지 않은 대상도 포함돼요.</p>
      <div class="wpRule"></div><h3>스킬별 피해 비중</h3>${detail}
      <p class="wpNote dpsHint">최대 피해로 계속 공격할 때의 추정치예요. 이동·무적 시간은 제외하며 일부 스킬 수치는 예시예요.</p>`;
  }
  function refresh(keepRank = false) {
    const invalidAmmo = s.ammo >= s.weapon || (swapping() && s.ammo >= s.swap.weapon);
    const parts = P.gearAttack(s),
      bless = P.blessing(s),
      invalidGear = parts < 0;
    $('wpGearSum').textContent = invalidGear ? '합계 확인' : fmt(parts + bless);
    $('wpGearBreak').textContent = invalidGear
      ? '합계는 정여축 효과보다 작을 수 없어요.'
      : '장비 ' +
        fmt(parts) +
        ' + 정여축 ' +
        fmt(bless) +
        ' = ' +
        fmt(parts + bless) +
        ' · ' +
        (isMage() ? '마력%는 INT와 장비에 적용' : '공%는 착용 장비에만 적용');
    const bad = [...root.querySelectorAll('input[type=number]')].find((x) => !x.validity.valid);
    $('wpError').hidden = !bad && !invalidAmmo && !invalidGear;
    $('wpError').textContent = invalidGear
      ? '무기 제외 합계에 정여축 수치를 포함해 주세요.'
      : invalidAmmo
        ? '합공은 표창·불릿보다 커야 합니다. 세부 스탯에서 탄환 수치를 확인하세요.'
        : bad
          ? '입력 범위를 확인하세요. ' +
            (bad.getAttribute('aria-label') || bad.parentElement.textContent) +
            ' (' +
            bad.min +
            '~' +
            bad.max +
            ')'
          : '';
    for (const id of dps ? ['wpSummary'] : ['wpSummary', 'wpRank', 'wpPager', 'wpCounts', 'wpCount'])
      $(id).hidden = !!bad || invalidAmmo || invalidGear;
    if (bad || invalidAmmo || invalidGear) return;
    const magic = isMage(),
      a = lineList('current'),
      b = lineList('target'),
      d = defense();
    // 잠재 비교용 스킬은 DPS 탭의 연계 설정과 분리한다.
    const spec = dps ? s : SkillDPS.weaponSpec(s, { boss, phase2, holy });
    if (s.job === '팔라딘') {
      const { types, multiplier } = SkillDPS.chargeInfo(s.rotation);
      const rule = SkillDPS.resistance({ boss, phase2, holy });
      const blocked = types.length ? types.filter(t => rule.types.includes(t)) : rule.physical ? ['물리'] : [];
      $('wpChargeText').textContent = (types.length ? '마법 판정 · ' + types.join(' + ') : '물리 판정') +
        ' · ' + pct(multiplier * 100) +
        (blocked.length ? ' → ' + blocked.join('·') + ' 반감 후 ' + pct(multiplier * 50) : ' · 반감 없음');
    }
    const report = dps ? SkillDPS.report(s, d, a, { boss, phase2, holy }) : null;
    const A = report?.a ?? P.calculate(spec, d, a);
    const impact = SkillDPS.criticalGain(spec, d, a, { boss, phase2, holy }, A, dps);
    const critPanel = criticalView(spec, A, impact, report?.parts);
    const other = P.candidate(spec);
    const B = !dps && P.calculate(other, d, b);
    if (swapping())
      $('wpSwapBase').textContent =
        '현재 ' +
        s.level +
        '제 · ' +
        (magic ? '마력 ' : '합공 ') +
        fmt(s.weapon) +
        ' → 후보 ' +
        s.swap.level +
        '제 · ' +
        (magic ? '마력 ' : '합공 ') +
        fmt(s.swap.weapon) +
        (s.hand ? ' · ' + P.swords[other.hand].label + ' 상수 ' + fmt(other.factor) : '');
    const noBuff = report?.off ?? P.calculate(spec, d, a, false);
    describePeriod(A, B);
    const weapon = s.hand ? P.swords[s.hand].name : P.jobs[s.job][3];
    if (s.hand) $('wpSword').textContent = '상수 ' + fmt(s.factor) + (dps ? ' · 기본 공속 ' + s.speed + '단계' : '');
    const sample =
      s.level === P.exampleLevel(s.job) &&
      s.weapon === P.exampleWeapon(s.job, s.hand) &&
      s.ammo === P.ammoExample(s.job);
    $('wpTotal').textContent = sample ? (s.job === '아란' ? '' : '타임리스 ') + weapon : '직접 입력';
    const statLabel = P.jobs[s.job][0];
    if (SkillCycle.evadeSkills[s.job]) {
      const share = SkillCycle.guaranteedShare(s);
      const base = A.crit;
      $('wpEvadeInfo').textContent = '확정 구간 ' + pct(share) + ' · 본체 크확 ' + pct(base) +
        ' → ' + pct(base + (100 - base) * share / 100) + (share ? '' : ' · 회피 효과 미적용');
      if (dps) $('wpEvadeCases').innerHTML = report.evadeCases.map(v =>
        '<button type="button" data-evade-rate="' + v.rate + '" aria-pressed="' +
        (s.self.evadeMode === 'rate' && s.self.evadesPerMinute === v.rate) + '">분당 ' + v.rate + '회 · ' +
        fmt(Math.round(v.total)) + ' DPS</button>').join('');
    }
    const own = A.own;
    $('wpOwnInfo').textContent = [
      P.bonuses[s.job] || A.snow ? (magic ? '마력' : '공격력') + ' +' + fmt(own.power) : '',
      own.multiplier !== 1
        ? '피해 ×' + fmt(own.multiplier) + (s.job === '히어로' ? ' (10콤보 추정)' : '')
        : '',
      A.snow ? (report?.combo ? '평균 ' : '') + '콤보 중첩 ' + fmt(own.stacks) + '/10 · 크확 +' + fmt(own.crit) + '%p · 크뎀 +' + fmt(own.cd) + '%p' : '',
      P.bonuses[s.job]?.[2] === 'meditation' ? '보스 버프 마력과 큰 쪽 적용' : '',
      s.job === '캡틴' ? '배틀쉽 캐논·토르페도에만 적용' : '',
      !dps && spec.weaponFactor ? '직업 배율 (반감 포함) ×' + fmt(spec.weaponFactor) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (A.snow) {
      const x = A.snow;
      $('wpSnow').textContent =
        '켜기 ' +
        pct(100 * x.on) +
        ' · 끄기 ' +
        pct(100 * x.off) +
        ' → ' +
        (x.active ? '켜짐' : '꺼짐') +
        ' · ' +
        (x.physical ? '물리 반감' : x.ice ? '얼음 반감' : '반감 없음') +
        ' (중복 반감 없음)';
    }
    const mwInfo = P.warrior(s);
    $('wpMWInfo').textContent = statLabel + ' +' + fmt(mwInfo[statLabel]) +
      ' (장비 % 적용 전) · ' + (dps ? '레벨별 합계 DPS' : '현재 무기 대비 후보 피해 변화');
    $('wpMW').innerHTML = ['0', '20', '30']
      .map((mw, i) => {
        const alt = { ...spec, self: { ...spec.self, mw } };
        const value = dps
          ? fmt(
              Math.round((mw === s.self.mw ? A : SkillDPS.selectedDamage(alt, d, a, { boss, phase2, holy })).index),
            )
          : mwDelta.format(P.change(P.calculate(P.candidate(alt), d, b), P.calculate(alt, d, a))) + '%';
        return (
          '<button type="button" aria-pressed="' +
          (mw === s.self.mw) +
          '" data-mw="' +
          mw +
          '"><span>' +
          ['끔', 'Lv.20 · 10%', 'Lv.30 · 15%'][i] +
          '</span><b>' +
          value +
          '</b></button>'
        );
      })
      .join('');
    $('wpStatBasis').textContent =
      '최종 ' + statLabel + ' ' + fmt(A.primary) + (dps ? '' : ' → 후보 ' + fmt(B.primary));
    const setEffect = A.source.set;
    $('wpSetNote').textContent = s.vonLeon ? '보공 +15% · 방무 +15% 적용 중' : '착용 시 보공 +15% · 방무 +15%';
    $('wpGuildSummary').textContent =
      '장비 세트·길드 합계 · 보공 ' +
      pct(setEffect + (s.guild.boss ? 5 : 0)) +
      ' · 방무 ' +
      pct(setEffect + (s.guild.ignore ? 10 : 0));
    if (dps) {
      const sp = SkillCycle.speedModel(spec);
      $('wpSpeedInfo').textContent =
        '기본 ' + sp.base + ' − 자체 ' + sp.booster + ' − 윈부 ' + sp.wind + ' → ' + sp.stage + '단계 · ' +
        (report.fixed ? '적용 스킬 공속 고정 · ' : '') + fmt(A.delay) + 'ms';
    }
    if (report?.wind) {
      const { off, on } = report.wind;
      const summary = v => fmt(v.delay) + 'ms' + (v.snipe ? ' × ' + v.count + '회' : '') +
        ' · ' + fmt(Math.round(v.total)) + ' DPS';
      const reason = off.stage === on.stage ? '공속 단계 동일' :
        on.snipe && s.rotation.manual && on.count === s.rotation.casts ? '주력기 횟수 제한' :
        off.delay === on.delay ? '동작 시간 동일' : '쿨타임 안에 들어가는 횟수 동일';
      $('wpWindCompare').textContent = report.active.name + ' 기준 · 윈부 끔 ' + summary(off) +
        ' → 켬 ' + summary(on) + (off.total === on.total ? ' · ' + reason : '');
    }
    $('wpBuffText').textContent =
      '현재 잠재 기준  ' +
      (magic ? '마력 ' : '공격력 ') +
      fmt(A.power) +
      ' · 공통 크확 ' +
      pct(A.crit) +
      ' · 크뎀 ' +
      pct(A.cd) +
      (dps
        ? ' · ' +
          fmt(A.delay) +
          'ms' +
          (magic ? ' (분노·윈부 제외)' : report.fixed ? ' (공속 고정)' : A.speed === 2 ? ' (최대 공속)' : '')
        : '');
    if (dps) {
      describeSkill();
      drawDps(report, critPanel);
      save();
      return;
    }
    const zero = P.calculate(spec, d, []),
      diff = P.change(B, A);
    const side = (title, lines, o) =>
      '<div><span>' +
      title +
      (swapping() ? ' ' + (magic ? '마력 ' : '합공 ') + fmt(o === A ? s.weapon : other.weapon) : '') +
      ' · ' +
      code(lines) +
      '</span><strong>' +
      gain(P.change(o, zero)) +
      '</strong><small>보공+총뎀 ' +
      pct(o.boss + o.total) +
      ' · 방무 ' +
      pct(o.ignore) +
      '</small><small>' +
      statLabel +
      ' ' +
      fmt(o.primary) +
      ' · ' +
      (magic ? '마력 ' : '공격력 ') +
      fmt(o.power) +
      '</small><small>공통 크확 ' +
      pct(o.crit) +
      ' · 크뎀 ' +
      pct(o.cd) +
      '</small></div>';
    const src = zero.source;
    const sources = (guild, ability, periodic = 0) =>
      [
        ['반레온 6세트', src.set],
        ['길드', guild],
        ['어빌', ability],
        [periodTitle() + ' 평균', periodic],
      ]
        .filter(([, v]) => v)
        .map(([n, v]) => n + ' ' + pct(v))
        .join(' + ') || '없음';
    const pieces = sources(src.guild, src.ability);
    const bossPieces = sources(src.guildBoss, src.abilityBoss, src.periodicBoss);
    const trace = (name, v) =>
      name +
      ' · 무기 ' +
      pct(v.source.weapon) +
      ' → 합계 ' +
      pct(v.ignore) +
      (v.excess ? ' (초과 ' + pct(v.excess) + ')' : '');
    $('wpSummary').innerHTML = `
     <div class="wpChange"><div><small>${swapping() ? '현재 무기 대비 예상 피해 변화' : '현재 잠재 대비 예상 피해 변화'}</small><strong>${gain(diff)}</strong></div>
     <div class="wpMini"><span>파티·주기 버프 효과 ${gain(P.change(A, noBuff))}</span><span>남은 방어율　현재 ${pct(A.left)} · 후보 ${pct(B.left)}</span></div></div>
     <p class="wpNote">${d === 0 ? '방어율이 0%라 방무를 올려도 피해는 같아요.' : B.excess ? '후보의 방무 중 ' + pct(B.excess) + '는 보스 방어율을 초과해요.' : B.left ? '후보는 방무가 ' + pct(B.left) + ' 더 필요해요.' : '후보는 보스 방어율을 모두 무시해요.'}</p>
     <p class="wpNote">아래 두 값은 현재 무기에서 잠재를 뺐을 때와 비교했어요.</p>
     <div class="wpNumbers">${side('현재', a, A)}${side('후보', b, B)}</div>
     <details class="wpTrace wpSources"${root.querySelector('.wpSources')?.open ? ' open' : ''}>
       <summary>무기 외 방무 ${pct(zero.ignore)} · 보공 ${pct(zero.boss)} · 총뎀 ${pct(zero.total)}</summary>
       <div>방무 · ${pieces}</div><div>${trace('현재', A)}</div><div>${trace('후보', B)}</div>
       <div>보공 · ${bossPieces}</div>${zero.total ? '<div>총뎀 · 어빌 ' + pct(zero.total) + '</div>' : ''}
     </details>
     ${critPanel}`;

    if (keepRank) drawRank();
    else {
      rows = P.rank(other, d, groups, A);
      filter();
    }
    save();
  }
  function filter() {
    page = 0;
    const high = Number(gradeCount);
    filtered = !high && !term ? rows :
      rows.filter(g => (!high || g.high === high) && (!term || P.matches(g.lines, term)));
    for (const el of root.querySelectorAll('[data-term]'))
      el.setAttribute('aria-pressed', el.dataset.term === term);
    drawRank();
  }
  function drawRank() {
    const start = page * perPage,
      end = start + perPage;
    const selected = [...linesFor('target')].sort().join('|');
    $('wpCount').textContent = fmt(filtered.length) + '개 조합';
    $('wpCounts').textContent = '현재 무기 대비 예상 피해 순위예요. 피해가 같으면 공동 순위예요. 조합을 누르면 후보에 적용돼요.';
    $('wpRank').innerHTML = filtered.length
      ? filtered
          .slice(start, end)
          .map((r, i) => {
            const name = code(r.lines);
            return (
              '<button data-result="' +
              (start + i) +
              '" aria-pressed="' +
              (r.id === selected) +
              '" aria-label="' +
              r.position +
              '위 ' +
              name +
              ' ' +
              r.lines.map((o) => P.names[o.grade] + ' ' + o.text).join(' ') +
              ' 후보로 비교"><span class="wpNo">' +
              fmt(r.position) +
              '</span><span class="wpCode">' +
              name +
              '</span><span class="wpTags">' +
              tags(r.lines) +
              '</span>' +
              gain(r.gain) +
              '</button>'
            );
          })
          .join('')
      : '<p class="wpEmpty">조건에 맞는 조합이 없습니다. 레벨, 등급 또는 검색어를 바꿔 보세요.</p>';
    $('wpPager').innerHTML =
      filtered.length > perPage
        ? '<button data-turn="-1" ' +
          (!page ? 'disabled' : '') +
          '>이전</button><span>' +
          (page + 1) +
          ' / ' +
          fmt(Math.ceil(filtered.length / perPage)) +
          '</span><button data-turn="1" ' +
          (end >= filtered.length ? 'disabled' : '') +
          '>다음</button>'
        : '';
  }
  function target(r) {
    if (!r) return;
    linesFor('target').splice(0, 3, ...r.lines.map((o) => o.id));
    drawLines();
    refresh(true);
    $('wpNotice').textContent = code(r.lines) + ' 조합을 비교 후보에 적용했어요.';
    if ($('wpSummary').getBoundingClientRect().top < 0) $('wpTarget').scrollIntoView({ block: 'start' });
  }
  function resetFilters() {
    term = '';
    gradeCount = '';
    page = 0;
  }
  function buffState() {
    const v = P.victory[s.buffs.victory];
    $('wpWin').textContent = v[0] + (s.buffs.victory === 'none' ? '' : ' · 공 +' + v[1] + ' / 마 +' + v[2]);
    for (const b of root.querySelectorAll('[data-win]'))
      b.setAttribute('aria-pressed', b.dataset.win === s.buffs.victory);

    for (const b of root.querySelectorAll('[data-sharp]'))
      b.setAttribute('aria-pressed', b.dataset.sharp === s.buffs.sharp);
    for (const c of root.querySelectorAll('input[type=checkbox][data-wp]')) c.checked = get(s, c.dataset.wp);
    for (const k of dps ? ['wind', 'rage'] : ['rage']) {
      const el = root.querySelector('[data-wp="buffs.' + k + '"]');
      el.disabled = isMage();
      if (el.disabled) el.checked = false;
    }
  }
  function edit() {
    if (!dps) $('wsApplied').hidden = true;
    undo = null;
    $('wpReset').textContent = '직업 예시 불러오기';
  }
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest('button');
    if (!el) return;
    const c = el.dataset;
    if (c.phase) {
      if (c.phase === 'holy') holy = !holy;
      else phase2 = c.phase === 'two';
      drawBoss();
      refresh();
      return;
    }
    if (c.pick || c.arm) {
      if (c.pick) boss = c.pick;
      arms = c.arm === 'arms';
      customDef = null;
      if (s.job === '팔라딘' && c.pick) return pageView();
      if (dps) rebuild();
      drawBoss();
      refresh();
      return;
    }
    if (c.term !== undefined) {
      term = c.term;
      $('wpSearch').value = term;
      filter();
      return;
    }
    if (c.turn) {
      page += Number(c.turn);
      drawRank();
      return;
    }
    if (el.id === 'dpsImport') {
      let source;
      try {
        source = SkillDPS.read(localStorage, false)?.saved;
      } catch {}
      if (!source?.[s.job]) return notify(s.job + '의 무기 잠재 탭에 저장된 스펙이 없어요.');
      undo = structuredClone(s);
      s = profile(s.job, source);
      s.dpsPotentials = structuredClone(undo.dpsPotentials);
      SkillDPS.setPotentialMode(s, boss, false, s.current);
      s.rotation = undo.rotation;
      s.self.booster = undo.self.booster;
      s.self.steps = undo.self.steps;
      if (s.hand === undo.hand) s.speed = undo.speed;
      else s.speed = undo.otherSword?.speed ?? P.swords[s.hand].speed;
      if (s.hand && s.otherSword) s.otherSword.speed = s.hand === undo.hand
        ? undo.otherSword?.speed ?? P.swords[s.hand === 'one' ? 'two' : 'one'].speed
        : undo.speed;
      s.buffs.wind = undo.buffs.wind;
      s.effects.wind = undo.effects.wind;
      pageView();
      notify(s.job + ' 스펙을 불러왔어요. 스킬 설정은 유지했습니다.');
      return;
    }
    if (c.board !== undefined && s.job === '아란') {
      undo = structuredClone(s);
      P.applyBoard(s);
      resetFilters();
      pageView();
      return;
    }
    if (el.id === 'wpReset' || c.wsUndo !== undefined) {
      if (undo) {
        s = undo;
        undo = null;
      } else {
        undo = structuredClone(s);
        s = P.sample(s.job);
      }
      resetFilters();
      pageView();
      return;
    }
    edit();
    if (c.dpsPrimary !== undefined) {
      Object.assign(s.rotation, { primary: c.dpsPrimary, secondary: c.dpsSecondary, optimize: false });
      drawSkills();
      buffState();
      refresh();
      root.querySelector('[data-dps-primary][aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    if (c.targetCount) {
      s.rotation.targetCount = Number(c.targetCount);
      root.querySelector('[data-wp="rotation.targetCount"]').value = c.targetCount;
      refresh();
      root.querySelector('[data-target-count="' + c.targetCount + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (c.gearMode) {
      if (c.gearMode === 'manual' && s.equip.total == null) s.equip.total = P.gearAttack(s) + P.blessing(s);
      s.equip.mode = c.gearMode;
      gearFields();
      refresh();
      return;
    }
    if (c.emptyAbility !== undefined) {
      s.ability = Abilities.defaults();
      drawAbility();
    }
    if (c.win) {
      s.buffs.victory = c.win;
      buffState();
    }
    if (c.sharp) {
      s.buffs.sharp = c.sharp;
      buffState();
    }
    if (c.swap !== undefined) {
      P.toggleSwap(s);
      resetFilters();
      pageView();
      return;
    }
    if (c.mw !== undefined) {
      s.self.mw = c.mw;
      refresh();
      root.querySelector('[data-mw="' + c.mw + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (c.evadeRate !== undefined) {
      edit();
      s.self.evadeMode = 'rate';
      s.self.evadesPerMinute = Number(c.evadeRate);
      return pageView();
    }
    if (c.ownAll !== undefined) {
      const sample = P.sample(s.job);
      Object.assign(s.self, { mw: '30', snow: 'auto' });
      s.self.active = sample.self.active;
      if (dps) {
        s.self.booster = sample.self.booster;
        s.self.steps = sample.self.steps;
        if (s.job === '캡틴') Object.assign(s.rotation, { homing: true, homingUptime: 100 });
      }
      if (!dps) s.self.combo = 100;
      if (s.job === '다크나이트') s.rotation.berserk = true;
      if (s.job === '섀도어') s.rotation.darkSight = true;
      if (s.job === '팔라딘') {
        s.rotation.thunderCharge = true;
        const { types } = SkillDPS.resistance({ boss, phase2, holy });
        SkillDPS.chooseCharge(s.rotation, !types.includes('성') ? 'holyCharge' :
          !types.includes('불') ? 'flameCharge' : types.includes('전기') ? 'holyCharge' : '');
      }
      s.periodic = sample.periodic;
      if (dps && ['바이퍼', '스트라이커'].includes(s.job)) s.buffs.wind = true;
      pageView();
      return;
    }
    if (c.buff) {
      const yes = c.buff === 'all';
      s.periodic.on = yes && !!(s.periodic.power || s.periodic.boss);
      s.buffs = {
        victory: yes ? (s.buffs.victory === 'none' ? 'pink' : s.buffs.victory) : 'none',
        sharp: yes ? 'full' : 'off',
        wind: dps ? yes : s.buffs.wind,
        rage: yes,
        spray: yes,
        echo: yes,
        other: yes && s.buffs.other,
      };
      buffState();
    }
    if (c.result !== undefined) return target(filtered[+c.result]);
    if (c.lineAction === 'target') return target(rows[0]);
    if (dps && (c.lineAction === 'auto' || c.lineAction === 'manual')) {
      SkillDPS.setPotentialMode(s, boss, c.lineAction === 'auto');
      rebuild();
    }
    if (c.lineAction === 'current') {
      s.current = ['', '', ''];
      if (dps) SkillDPS.setPotentialMode(s, boss, false, s.current);
      drawLines();
    }
    refresh();
  });
  let previousLines;
  root.addEventListener('focusin', (ev) => {
    previousLines = ['level', 'swap.level'].includes(ev.target.dataset.wp)
      ? { current: s.current.slice(), target: linesFor('target').slice() }
      : null;
  });
  root.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.id === 'wpSearch') {
      term = el.value;
      filter();
      return;
    }
    if (el.type !== 'number') return;
    if (el.validity.valid) {
      if (el.id === 'wpDef') {
        customDef = el.valueAsNumber;
        if (dps && SkillDPS.autoPotential(s, boss)) rebuild();
      } else {
        edit();
        set(s, el.dataset.wp, el.valueAsNumber);
        if (el.dataset.wp.endsWith('.cool')) buffState();
        if (['level', 'swap.level'].includes(el.dataset.wp)) {
          if (previousLines) {
            s.current = previousLines.current.slice();
            linesFor('target').splice(0, 3, ...previousLines.target);
          }
          rebuild();
        }
      }
    }
    refresh();
  });
  root.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.id === 'wpGradeCount') {
      gradeCount = el.value;
      filter();
      return;
    }
    if (el.dataset.line) {
      edit();
      linesFor(el.dataset.line)[Number(el.dataset.i)] = el.value;
      if (dps) {
        SkillDPS.setPotentialMode(s, boss, false, s.current);
        root.querySelector('[data-line-action="auto"]').setAttribute('aria-pressed', 'false');
        root.querySelector('[data-line-action="manual"]').setAttribute('aria-pressed', 'true');
      }
      el.className = 'wp' + (tableFor(el.dataset.line).byId.get(el.value)?.grade || 'N');
      $('wpNotice').textContent = '';
      refresh(el.dataset.line === 'target');
      return;
    }
    const k = el.dataset.wp;
    if (!k || el.type === 'number') return;
    edit();
    if (k === 'job') {
      s = profile(el.value);
      resetFilters();
      pageView();
      return;
    }
    if (k === 'hand' || k === 'swap.hand') {
      P.switchSword(s, el.value, k === 'swap.hand');
      return pageView();
    }
    if (k.startsWith('ability.')) {
      chooseAbility(k, el.value);
      refresh();
      return;
    }
    set(
      s,
      k,
      el.type === 'checkbox' ? el.checked : k === 'rotation.targetCount' ? Number(el.value) : el.value,
    );
    if (k === 'self.evadeMode') return pageView();
    if (k === 'shield.enabled' || k === 'dragon.enabled') return pageView();
    if (k === 'self.weaponSkill' && SkillCycle.labels(s.job).includes('스트레이프')) return pageView();
    if (k === 'periodic.on' && el.checked && !s.periodic.boss && !s.periodic.power) $('wpPeriod').open = true;
    if (k === 'outfit') {
      s.main = P.outfitStat(s.outfit);
      root.querySelector('[data-wp="main"]').value = s.main;
    }
    if (k === 'grade' || k === 'swap.grade') {
      gradeCount = '';
      rebuild();
    }
    if (k === 'rotation.primary' || k === 'rotation.secondary') {
      const r = s.rotation;
      r.optimize = false;
      if (r.primary === r.secondary)
        r.secondary = String(
          r.book.findIndex((_, i) => String(i) !== r.primary && !(s.job === '바이퍼' && i === 0)),
        );
      drawSkills();
      buffState();
    }
    const chargeKey = k.split('.')[1];
    if (k === 'rotation.thunderCharge' || Object.hasOwn(SkillDPS.swordCharges, chargeKey)) {
      if (chargeKey !== 'thunderCharge') SkillDPS.chooseCharge(s.rotation, el.checked ? chargeKey : '');
      if (!dps) return pageView();
      drawSkills();
      buffState();
    }
    if (k.endsWith('.fixed') || k === 'rotation.optimize') buffState();
    if (k === 'buffs.other' && el.checked) $('wpEffects').open = true;
    refresh();
  });
  function loadProfile() {
    if (loaded) return;
    loaded = true;
    let job = preferredJob();
    try {
      const data = SkillDPS.read(localStorage, dps);
      if (data?.saved && JOBS.includes(data.job)) {
        saved = data.saved;
        job = data.job;
        if (targets.includes(data.boss)) boss = data.boss;
        arms = !!data.arms && !!BOSSES[boss].arms;
        phase2 = !!data.phase2;
        holy = data.holy !== false;
      }
    } catch {}
    s = profile(job);
  }
  return {
    // 시뮬에서는 장비 사본만 읽는다. 계산기 렌더링과 자동 저장은 반영할 때만 실행한다.
    workshopProfile(job) {
      loadProfile();
      const equipment = profile(job || s.job);
      return {
        equipment,
        comparison() {
          const spec = SkillDPS.weaponSpec(equipment, { boss, phase2, holy });
          return { boss, defense: defense(), compare: Workshop.compare(spec, defense()) };
        },
      };
    },
    getDps(job) {
      if (!dps) return null;
      try {
        const data = loaded ? saved : JSON.parse(localStorage.getItem(SkillDPS.key))?.saved;
        return data?.[job] ? profile(job, data, true) : null;
      } catch { return null; }
    },
    open({ job, patch } = {}) {
      loadProfile();
      if (!dps && job) {
        s = profile(job);
        undo = patch ? structuredClone(s) : null;
        if (patch) Object.assign(s, structuredClone(patch));
        resetFilters();
      }
      if (!root.firstChild || job) pageView();
      if (!dps && patch) {
        $('wsApplied').hidden = false;
        $('wsApplied').scrollIntoView({ block: 'nearest' });
      }
    },
  };
}
// 두 페이지의 폼은 같은 필드 ID를 사용하므로 활성 화면만 DOM에 둔다.
const CombatUI = (() => {
  const views = {
    weapon: createCombatPage($('weaponPage'), false),
    dps: createCombatPage($('dpsPage'), true),
  };
  return {
    getDps: job => views.dps.getDps(job),
    workshopProfile: job => views.weapon.workshopProfile(job),
    open(page, options) {
      const other = page === 'dps' ? 'weapon' : 'dps';
      $(other + 'Page').replaceChildren();
      views[page].open(options);
    },
  };
})();
