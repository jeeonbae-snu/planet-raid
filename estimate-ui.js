'use strict';
const EstimateUI = (() => {
  const E = RaidEstimate,
    h = escapeHtml,
    root = $('estimatePage');
  const key = 'planet-raid.estimate.v1';
  const modes = {
    stat: '스공',
    profile: '내 DPS 세팅',
    sample: '직업 예시',
    manual: '직접 DPS',
    support: '지원 전담',
  };
  const sides = ['a', 'b'];
  const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
  const hp = (n) => (n / 1e8).toLocaleString('ko-KR', { maximumFractionDigits: 4 }) + '억';
  const percent = (x) => Number(x.toFixed(1)) + '%';
  const time = (seconds) => {
    if (!Number.isFinite(seconds)) return '피해 없음';
    const n = Math.max(0, Math.ceil(seconds - 1e-8));
    return (n >= 60 ? fmt(Math.floor(n / 60)) + '분 ' : '') + String(n % 60).padStart(2, '0') + '초';
  };
  const value = (n, suffix = '') => (n == null ? '' : h(n) + suffix);
  const select = (obj, active) =>
    Object.entries(obj)
      .map(
        ([v, name]) =>
          '<option value="' + h(v) + '"' + (v === active ? ' selected' : '') + '>' + h(name) + '</option>',
      )
      .join('');
  const button = (act, label, cls = '') =>
    '<button type="button" class="' + cls + '" data-est="' + act + '">' + label + '</button>';
  const numeric = (name, val, min, max, extra = '') =>
    `<input required aria-label="${h(name)}" type="number" step="any" inputmode="decimal" min="${min}" max="${max}" value="${value(val)}" ${extra}>`;
  const gallery = 'https://gall.dcinside.com/mgallery/board/view/?id=planetmaple&no=229406';
  const memory = {};
  let people,
    boss,
    c,
    teamTitle = '',
    example = true,
    loaded = false,
    blocked = false;
  let modesAB,
    modal,
    expanded = false,
    buffsOpen = false,
    last;
  function start() {
    for (const id of Object.keys(memory)) delete memory[id];
    example = true;
    people = E.example();
    boss = '반레온';
    modesAB = { a: E.defaults(), b: E.defaults() };
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (!data) return;
      for (const id of Object.keys(E.book)) {
        const config = data.settings?.[id];
        if (!config) continue;
        const saved = E.conditions(id);
        for (const k of ['minutes', 'uptime', 'downtime', 'holy']) saved[k] = config[k];
        saved.phases.forEach((p, i) => {
          for (const k of ['hp', 'defense', 'targets']) p[k] = config.phases[i][k];
        });
        const validBase = saved.phases.every((p) => p.hp == null || Number.isFinite(p.hp));
        if (validBase && (!E.validate(saved) || E.validate(saved).endsWith('체력 입력'))) memory[id] = saved;
      }
      if (Object.hasOwn(E.book, data.boss)) boss = data.boss;
      if (Array.isArray(data.people) && data.people.every((m) => E.sources.includes(m.mode) && m.manual)) {
        people = data.people;
        example = data.example === true;
        if (data.modesAB?.a && data.modesAB.b) modesAB = data.modesAB;
      }
    } catch {
      blocked = true;
    }
  }
  function save() {
    // 공대장 권한으로 가져온 명단·스펙은 이 창의 메모리에만 둔다.
    if (teamTitle || blocked) return;
    try {
      localStorage.setItem(key, JSON.stringify({ boss, settings: memory, people, modesAB, example }));
    } catch {
      blocked = true;
    }
  }
  function open() {
    if (!loaded) {
      start();
      loaded = true;
    }
    draw();
  }
  function conditions() {
    const info = E.book[boss];
    const link = info.patch
      ? 'https://mapleplanet.io/news/updates/' + info.patch
      : 'https://gongnote.com/planet/boss/boss-list/';
    const level = info.level ? 'Lv.' + info.level + ' 이상' : '';
    const size =
      info.min && info.max ? info.min + '~' + info.max + '인' : info.max ? '최대 ' + info.max + '인' : '';
    return `<section class="esBox esConditions">
      <div class="esFields">
        <div class="esBoss">${Artwork.sprite(BOSSES[boss].icon)}
          <div><select aria-label="견적 보스" id="esBoss">${select(Object.fromEntries(Object.keys(E.book).map((id) => [id, BOSSES[id].name || id])), boss)}</select>
          <span class="esMuted">${h([level, size].filter(Boolean).join(' · '))}</span></div></div>
        <div class="esHP"><span>총 체력</span><button type="button" id="esSum" data-est="health"></button></div>
        ${[
          ['minutes', '제한 시간', '분', 1, 1440],
          ['uptime', '딜 가동률', '%', 1, 100],
          ['downtime', '고정 지연', '초', 0, 86400],
        ]
          .map(
            ([k, name, unit, min, max]) =>
              `<label>${name}<span class="esUnit">${numeric(name, c[k], min, max, 'data-setting="' + k + '"')}<span>${unit}</span></span></label>`,
          )
          .join('')}
      </div>
      <details id="esPhases" ${expanded || E.validate(c) ? 'open' : ''}>
        <summary>구간별 체력 · 방어율 <span id="esWarning"></span></summary>
        <div class="esPhaseGrid">
        ${c.phases
          .map(
            (p, i) => `<div class="esPhase"><b>${p.name}</b>
          <label>체력 (억)${numeric(p.name + ' 체력 (억)', p.hp, p.optional ? 0 : 0.00000001, 1000000, 'placeholder="입력" data-hp="' + i + '"')}</label>
          <label>방어율 (%)${numeric(p.name + ' 방어율', p.defense, 0, 100, 'data-def="' + i + '"')}</label>
          <label>동시 타깃<select aria-label="${p.name} 타깃 수" data-targets="${i}" ${p.max === 1 ? 'disabled' : ''}>
          ${select(Object.fromEntries(Array.from({ length: p.max }, (_, k) => [k + 1, k + 1 + '타깃'])), String(p.targets))}</select></label></div>`,
          )
          .join('')}
        </div>
        ${boss === '두꺼비' ? '<label class="esCheck"><input id="esHoly" type="checkbox" ' + (c.holy ? 'checked' : '') + '>2·3페이즈 성속성 반감 가정</label>' : ''}
        ${info.note ? '<p class="esMuted">' + info.note + '</p>' : ''}
        <div class="esFlex esSources"><span>체력 추정치 · <a href="${gallery}" target="_blank" rel="noopener noreferrer">페리온 갤러리</a>
        ${boss === '카오스 자쿰' ? ' · <a href="https://maplelandhub.com/planet/item/1003112" target="_blank" rel="noopener noreferrer">본체 2·3단계</a>' : ''} · <a href="${link}" target="_blank" rel="noopener noreferrer">입장 조건</a></span>
        ${button('reset', '보스 기본값 복원')}</div>
      </details></section>`;
  }
  function card(x, i) {
    const tag = i ? 'B' : 'A';
    const status = x.entry || (x.error ? '계산 대기' : x.clear ? '시간 내 가능' : '시간 초과');
    const over = !x.error && !x.clear;
    const full = x.time < Infinity;
    const remaining = over
      ? (x.remaining < 1e6 ? fmt(x.remaining) : Number((x.remaining / 1e8).toFixed(2)) + '억') + ' 남음'
      : '';
    return `<article class="esBox esCard es${tag}">
      <div class="esFlex"><h3><span class="esBadge">${tag}</span> ${x.count}인 조합</h3>
      <span class="esStatus ${x.entry || over ? 'esRed' : x.error ? 'esMuted' : 'esGreen'}">${status}</span></div>
      ${
        x.error
          ? '<p class="esError">' + h(x.error) + '</p>'
          : `<div class="esFlex esTime"><strong>${time(x.time)}</strong>
         <span class="${over ? 'esRed' : ''}">${full ? time(Math.abs(Math.round(c.minutes * 60) - Math.ceil(x.time - 1e-8))) + (over ? ' 초과' : ' 여유') : ''}</span></div>
         <div class="esTrack" aria-hidden="true"><div class="${over ? 'esOverflow' : ''}" style="width:${Math.min(100, (x.time / (c.minutes * 60)) * 100)}%"></div></div>
         <div class="esFlex esMetrics"><span>합계 DPS <b>${fmt(x.effective)}</b></span>
           <span>${over ? remaining : '최소 가동률 <b>' + percent(x.minUptime) + '</b>'}</span></div>`
      }
    </article>`;
  }
  function description([a, b]) {
    if (a.error || b.error)
      return E.validate(c)
        ? '체력과 전투 조건을 확인하세요.'
        : a.count && b.count
          ? '명단에서 표시된 수치를 입력하거나 참여 조합을 변경하세요.'
          : 'A와 B에 참여할 공대원을 선택하세요.';
    if (a.entry || b.entry) return '입장 조건을 확인하세요. 예상 시간은 딜만 기준으로 계산했어요.';
    const diff = Math.ceil(a.time) - Math.ceil(b.time);
    const text = Number.isFinite(diff)
      ? diff
        ? (diff > 0 ? 'B' : 'A') + ' 조합이 ' + time(Math.abs(diff)) + ' 빨라요'
        : '두 조합의 예상 시간이 같아요'
      : '공격 가능한 인원을 확인하세요';
    return `<strong>${text}</strong><span>필요 DPS ${fmt(Math.ceil(a.required))} · 가동률 반영 후</span>`;
  }
  function buffSection(side) {
    const b = modesAB[side];
    return `<div class="esBuffRow es${side.toUpperCase()}" data-side="${side}">
      <b class="esBadge">${side.toUpperCase()}</b>
      <label>샾<select data-buff="sharp" aria-label="${side.toUpperCase()} 샾">${select({ auto: '편성 기준', full: '샾', small: '쓸샾', off: '없음' }, b.sharp)}</select></label>
      <label>윈부<select data-buff="wind" aria-label="${side.toUpperCase()} 윈부">${select({ auto: '편성 기준', on: '사용', off: '없음' }, b.wind)}</select></label>
      ${[
        ['rage', '분노'],
        ['spray', '뿌리기'],
        ['echo', '영메'],
      ]
        .map(
          ([k, name]) =>
            `<label class="esCheck"><input type="checkbox" data-buff="${k}" ${b[k] ? 'checked' : ''}>${name}</label>`,
        )
        .join('')}
      </div>`;
  }
  function buffs() {
    return `<details class="esBox esBuffs" id="esBuffs" ${buffsOpen ? 'open' : ''}>
      <summary>조합별 파티 버프 <span id="esBuffSummary"></span></summary>
      ${sides.map(buffSection).join('')}
      <p class="esMuted">‘편성 기준’은 명단 위에서부터 6명씩 묶어요. 보마·신궁은 샾, 바이퍼·스트라이커는 윈부를 제공합니다. 스공에 이미 포함된 버프는 중복 선택하지 마세요.</p>
      <div id="esParties" class="esMuted"></div>
    </details>`;
  }
  const nameOf = (m, i) => m.nick || jobName(m.job) || '공대원 ' + (i + 1);
  function row(m, i) {
    const name = h(nameOf(m, i));
    const magic = Potential.jobs[m.job]?.[0] === 'INT';
    const unit = magic ? '마력' : '스공';
    const data = (k, label, v) => `<label>${label}<input type="text" inputmode="decimal" maxlength="24"
      aria-label="${name} ${label}" data-amount="${k}" value="${h(v)}" placeholder="입력"></label>`;
    const toggles = sides
      .map(
        (side, j) => `<button type="button" data-pick="${side}" class="esPick es${j ? 'B' : 'A'}"
      aria-label="${name} ${j ? 'B' : 'A'} 조합" aria-pressed="${m[side]}">${j ? 'B' : 'A'} ${m[side] ? icon('check') : ''}</button>`,
      )
      .join('');
    const status =
      m.mode === 'stat'
        ? data('bossAtk', '보공' + unit, m.bossAtk) + data('ignoreAtk', '방무' + unit, m.ignoreAtk)
        : m.mode === 'manual'
          ? data('manual', BOSSES[boss].short + ' DPS', m.manual[boss] || '')
          : '<span class="esMuted">' + modes[m.mode] + (m.mode === 'support' ? ' · 0 DPS' : '') + '</span>';
    return `<div class="esMember" data-index="${i}">
        <div class="esName"><b>${name}</b><small>${h([m.nick ? jobName(m.job) : '', m.level ? 'Lv.' + m.level : '', m.efficiency === 100 ? '' : '효율 ' + m.efficiency + '%'].filter(Boolean).join(' · ') || '직업 미등록')}</small></div>
        <div class="esStats">${status}</div>
        <div class="esPicks">${toggles}</div>
        <div class="esDps" id="esDps${i}"></div>
        ${button('edit', '설정', 'esEdit')}
      </div>`;
  }
  function draw() {
    c = memory[boss] ??= E.conditions(boss);
    root.innerHTML = `<div class="esFlex esTitle"><h2>${icon('estimate')}공대 클리어 견적</h2>
      <div class="esButtons">${button('example', '7인 예시')}${button('blank', '빈 명단')}${button('import', icon('party') + '공대 불러오기')}</div>
    </div>
    ${conditions()}
    <div id="esCards" aria-live="polite"></div>
    <div class="esCompare esFlex" id="esDiff"></div>
    <details class="esBox esBreak" id="esBreak" hidden><summary>구간별 예상 시간</summary><div id="esIntervals"></div></details>
    ${buffs()}
    <section class="esBox esRoster">
      <div class="esFlex"><h3>${h(teamTitle || (example ? '예시 명단' : '직접 편성'))} <span class="esMuted">${people.length}명</span></h3>
      <div class="esButtons">${button('copy', 'A를 B에 복사')}${button('add', icon('add') + '공대원 추가', 'primary')}</div></div>
      <p class="esMuted">자버프 + 핑벞 기준 최대 스공 · 법사는 마력 · 파티 버프와 영메 제외</p>
      <div class="esMember esTableHead"><span>공대원</span><span>입력 기준</span><span>참여 조합</span>
        <label>개인 DPS <select id="esStage" aria-label="개인 DPS 구간" ${c.phases.length === 1 ? 'hidden' : ''}>${options(
          c.phases.map((_, i) => i),
          c.phases.map((p) => p.name),
        )}</select></label><span></span></div>
      <div id="esRows">${people.map(row).join('') || '<p class="esBlank">공대 명단을 불러오거나 공대원을 추가하세요.</p>'}</div>
      <div class="esFlex esBottom"><span id="esSave"></span>${teamTitle ? button('local', '내 명단으로 돌아가기') : ''}</div>
    </section>
    <details class="esGuide"><summary>계산 기준과 오차</summary>
      <p>가동률은 보스 패턴과 이동을 고려해 공격할 수 있는 시간의 비율입니다. 고정 지연은 연출·맵 이동 등으로 소모되는 초를 한 번 더합니다. 두 곳에 같은 시간을 넣지 마세요.</p>
      <p>구간별 체력을 해당 조합의 가동률 반영 DPS로 나눈 뒤 시간을 합산합니다. 입장 인원과 등록된 레벨은 알려진 조건만 확인합니다. 레이팅·명중률·보스 회복·숙련도는 자동 반영되지 않아요.</p>
      <p>스공 입력은 직업 예시 또는 불러온 세팅으로 공격력을 역산합니다. 항상 켜는 자버프와 핑벞을 포함하고, 잠재·반감·크리티컬·연계·소환수는 주력기 DPS와 같은 방식으로 계산해요. 일부 타격 주기와 소환수 피해는 추정치입니다.</p>
      <p>직접 DPS는 현재 보스의 모든 구간에 같은 합계값을 사용합니다. 버프·방어율·타깃 수는 추가로 곱하지 않아요. 이미 실전 평균값이라면 가동률과 개인 효율을 100%로 두세요.</p>
    </details>
    <dialog id="esDialog" aria-labelledby="esDialogTitle"></dialog>`;
    modal = $('esDialog');
    $('esPhases').ontoggle = (e) => {
      expanded = e.target.open;
    };
    $('esBuffs').ontoggle = (e) => {
      buffsOpen = e.target.open;
    };
    refresh();
  }
  function contributions() {
    const idx = Number($('esStage').value);
    people.forEach((m, i) => {
      const scores = last.map((x) => x.results.get(m));
      const error = scores.find((x) => x?.error);
      const node = $('esDps' + i);
      const show = (x) => (x ? fmt(x.rates[idx]) : '–');
      node.classList.toggle('esRed', !!error);
      node.textContent = error
        ? error.error
        : scores[0] && scores[1] && show(scores[0]) !== show(scores[1])
          ? 'A ' + show(scores[0]) + ' · B ' + show(scores[1])
          : show(scores[0] || scores[1]);
    });
  }
  function refresh() {
    const reason = E.validate(c);
    const total = c.phases.reduce((n, p) => n + Number(p.hp), 0);
    $('esSum').textContent = c.phases.some((p) => p.hp == null || p.hp < 0) ? '체력 입력' : hp(total * 1e8);
    $('esWarning').textContent = reason;
    last = E.compare(c, people, modesAB);
    $('esCards').innerHTML = last.map(card).join('');
    $('esDiff').innerHTML = description(last);
    const detailed = c.phases.length > 1 && last.some((x) => !x.error);
    $('esBreak').hidden = !detailed;
    if (detailed)
      $('esIntervals').innerHTML =
        c.phases
          .map((p, i) =>
            p.hp > 0
              ? `<div><b>${p.name}</b>${last.map((x, k) => `<span class="es${k ? 'B' : 'A'}">${k ? 'B' : 'A'} · ${x.error ? '–' : time(x.stages[i].time)}</span>`).join('')}</div>`
              : '',
          )
          .join('') + (c.downtime ? '<p class="esMuted">별도 고정 지연 ' + time(c.downtime) + '</p>' : '');
    const labels = (b) =>
      [
        { full: '샾', small: '쓸샾', auto: '샾 자동' }[b.sharp],
        b.wind === 'auto' ? '윈부 자동' : (b.wind === true || b.wind === 'on') && '윈부',
        b.rage && '분노',
        b.spray && '뿌리기',
        b.echo && '영메',
      ]
        .filter(Boolean)
        .join(' · ') || '없음';
    const a = labels(modesAB.a),
      b = labels(modesAB.b);
    $('esBuffSummary').textContent = a === b ? a : 'A와 B 다르게 적용';
    $('esParties').textContent = last
      .map(
        (x, i) =>
          sides[i].toUpperCase() + '조합 ' + x.groups.map((g, j) => j + 1 + '팟 ' + labels(g)).join(' / '),
      )
      .join('　');
    contributions();
    save();
    $('esSave').textContent = teamTitle
      ? '공대 명단은 이 창에서만 사용해요. 변경해도 원본은 유지됩니다.'
      : blocked
        ? '이 창에서만 유지됩니다.'
        : '이 브라우저에 자동 저장';
  }
  function dialog(title, body, submit, fn, more = '') {
    modal.innerHTML = `<form><div class="dialogHead"><h2 id="esDialogTitle">${h(title)}</h2>${button('cancel', icon('close'))}</div>
      ${body}<p role="alert" class="esRed" id="esError"></p>
      <div class="actions">${more}${button('cancel', '취소')}<button type="submit" class="primary">${submit}</button></div></form>`;
    const form = modal.querySelector('form');
    form.querySelector('.dialogHead button').ariaLabel = '닫기';
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        await fn(form);
      } catch (err) {
        form.querySelector('#esError').textContent = err.message;
      } finally {
        submit.disabled = false;
      }
    };
    if (!modal.open) modal.showModal();
    return form;
  }
  function apply() {
    modal.close();
    if (!teamTitle) example = false;
    draw();
  }
  function edit(index) {
    const m = people[index] || E.member({ job: preferredJob() });
    const adding = index < 0;
    const field = (k, title, v) =>
      `<label>${title}<input name="${k}" maxlength="24" inputmode="decimal" value="${h(v)}" placeholder="예) 6.5만"></label>`;
    const form = dialog(
      adding ? '공대원 추가' : '공대원 설정',
      `
      <div class="pair"><label>닉네임<input name="nick" maxlength="24" placeholder="직업명으로 표시" value="${h(m.nick)}"></label>
      <label>직업<select name="job"><option value="">미등록</option>${jobOptions(true)}</select></label></div>
      <div class="pair"><label>레벨<input type="number" name="level" min="1" max="999" inputmode="numeric" value="${value(m.level)}" placeholder="선택"></label>
      <label>개인 딜 효율 (%)${numeric('개인 딜 효율', m.efficiency, 0, 100, 'name="efficiency"')}</label></div>
      <label>계산 기준<select name="mode">${select(modes, m.mode)}</select></label>
      <div id="esStat" class="pair">${field('bossAtk', '보공스공', m.bossAtk)}${field('ignoreAtk', '방무스공', m.ignoreAtk)}</div>
      <div id="esManual">${field('direct', BOSSES[boss].short + ' 합계 DPS', m.manual[boss] || '')}</div>
      <label id="esProfile">스킬·잠재 세팅<select name="source"></select></label>
      <p id="esHint"></p>
      <label>명단 순서<select name="order">${select(Object.fromEntries(Array.from({ length: people.length + Number(adding) }, (_, j) => [j, j + 1 + '번째'])), String(adding ? people.length : index))}</select></label>
      <div class="esJoin">${sides.map((k) => `<label class="esCheck"><input type="checkbox" name="${k}" ${m[k] ? 'checked' : ''}>${k.toUpperCase()} 조합 참여</label>`).join('')}</div>`,
      adding ? '추가' : '적용',
      (f) => {
        const fields = f.elements,
          v = Object.fromEntries(new FormData(f));
        if (!v.job && !['manual', 'support'].includes(v.mode)) throw Error('직업을 선택하세요.');
        const profile = ['profile', 'stat'].includes(v.mode)
          ? v.source === 'keep'
            ? m.profile
            : v.source === 'mine'
              ? CombatUI.getDps(v.job)
              : null
          : null;
        if (v.mode === 'profile' && !profile)
          throw Error('주력기 DPS 탭에서 이 직업의 세팅을 먼저 저장하세요.');
        if (v.mode === 'manual' && !E.amount(v.direct)) throw Error('현재 보스의 DPS를 입력하세요.');
        const next = {
          ...m,
          job: v.job,
          nick: v.nick.trim(),
          level: Number(v.level) || null,
          mode: v.mode,
          profile,
          efficiency: Number(v.efficiency),
          bossAtk: v.bossAtk,
          ignoreAtk: v.ignoreAtk,
          a: fields.a.checked,
          b: fields.b.checked,
          manual: { ...m.manual, [boss]: v.direct },
        };
        if (!adding) people.splice(index, 1);
        people.splice(Number(v.order), 0, next);
        apply();
      },
      adding ? '' : button('remove', '명단에서 삭제', 'danger'),
    );
    const fields = form.elements;
    fields.job.value = m.job;
    function update() {
      const mode = fields.mode.value,
        job = fields.job.value;
      $('esStat').hidden = mode !== 'stat';
      $('esManual').hidden = mode !== 'manual';
      $('esProfile').hidden = !['stat', 'profile'].includes(mode);
      const saved = job && CombatUI.getDps(job);
      const choices = {};
      if (m.profile?.job === job) choices.keep = '이전에 불러온 세팅';
      if (mode === 'stat') choices.sample = '직업 예시';
      if (saved) choices.mine = '주력기 DPS에서 새로 불러오기';
      fields.source.innerHTML =
        select(choices, Object.keys(choices)[0]) || '<option value="">저장된 세팅 없음</option>';
      $('esHint').textContent = {
        stat:
          '자버프 + 핑벞 기준 최대 ' +
          (Potential.jobs[job]?.[0] === 'INT' ? '마력' : '스공') +
          '을 입력하세요. 파티 버프와 영메는 제외하세요.',
        profile: '내 장비·스킬·잠재를 복사합니다. 파티 버프와 타깃 수는 견적 설정을 사용해요.',
        manual: '현재 보스에만 적용됩니다. 방어율과 버프가 반영된 초당 피해를 입력하세요.',
        support: '피해량은 0으로 두고 인원과 버프 편성에 포함합니다.',
        sample: '이 직업의 예시 장비와 스킬을 사용해요.',
      }[mode];
    }
    fields.job.onchange = fields.mode.onchange = update;
    update();
    const remove = form.querySelector('[data-est="remove"]');
    if (remove)
      remove.onclick = () => {
        people.splice(index, 1);
        apply();
      };
  }
  function replace(list, title = '', target, demo = false) {
    modal.close();
    people = list;
    teamTitle = title;
    example = demo;
    if (target && Object.hasOwn(E.book, target)) boss = target;
    modesAB = { a: E.defaults(), b: E.defaults() };
    expanded = false;
    draw();
  }
  function confirmReplace(label, fn) {
    if ((!people.length || example) && !teamTitle) return fn();
    dialog(label, '<p>현재 견적의 명단과 버프 설정을 교체합니다. 공대 원본은 그대로 유지돼요.</p>', label, fn);
  }
  function importTeam(id) {
    const form = dialog(
      '공대 불러오기',
      '<label>내가 만든 공대<select name="team" required><option value="">불러오는 중…</option></select></label>' +
        '<p>현재 견적을 선택한 공대 명단으로 교체합니다. 스펙은 이 창에서만 사용해요.</p>',
      '불러오기',
      async (f) => {
        const current = await RaidTeams.post({ action: 'view', team: f.elements.team.value });
        if (!modal.open || !f.isConnected) return;
        replace(E.roster(current), current.group.title, current.group.plan?.boss);
      },
    );
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    RaidTeams.post({ action: 'list', forSchedule: true })
      .then(({ teams }) => {
        if (!modal.open || !form.isConnected) return;
        form.elements.team.innerHTML = teams.length
          ? options(
              teams.map((t) => t.id),
              teams.map((t) => t.title),
            )
          : '<option value="">공대장인 공대가 없어요</option>';
        if (teams.some((t) => t.id === id)) form.elements.team.value = id;
        submit.disabled = !teams.length;
      })
      .catch(() => {
        form.querySelector('#esError').textContent = '공대 탭에서 연결 상태를 확인하세요.';
      });
  }
  root.addEventListener('input', (e) => {
    const el = e.target,
      d = el.dataset;
    if (modal.contains(el) || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    if (d.amount) {
      const m = people[el.closest('[data-index]').dataset.index];
      if (d.amount === 'manual') m.manual[boss] = el.value;
      else m[d.amount] = el.value;
      example = false;
    } else {
      const n = el.value === '' ? null : Number(el.value);
      if (d.setting) c[d.setting] = n;
      else if (d.hp != null) c.phases[d.hp].hp = n;
      else if (d.def != null) c.phases[d.def].defense = n;
      else return;
    }
    refresh();
  });
  root.addEventListener('change', (e) => {
    const el = e.target,
      d = el.dataset;
    if (modal.contains(el)) return;
    if (el.id === 'esBoss') {
      boss = el.value;
      expanded = false;
      draw();
      return;
    }
    if (el.id === 'esStage') {
      contributions();
      return;
    }
    if (el.id === 'esHoly') c.holy = el.checked;
    else if (d.targets != null) c.phases[d.targets].targets = Number(el.value);
    else if (d.buff)
      modesAB[el.closest('[data-side]').dataset.side][d.buff] = el.type === 'checkbox' ? el.checked : el.value;
    else return;
    refresh();
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = Number(b.closest('[data-index]')?.dataset.index);
    const side = b.dataset.pick;
    if (side) {
      const m = people[i];
      m[side] = !m[side];
      b.setAttribute('aria-pressed', String(m[side]));
      b.innerHTML = side.toUpperCase() + (m[side] ? icon('check') : '');
      refresh();
      return;
    }
    switch (b.dataset.est) {
      case 'edit':
        edit(i);
        break;
      case 'add':
        edit(-1);
        break;
      case 'copy':
        for (const m of people) m.b = m.a;
        modesAB.b = { ...modesAB.a };
        draw();
        break;
      case 'blank':
        confirmReplace('빈 명단으로 시작', () => replace([]));
        break;
      case 'example':
        confirmReplace('7인 예시 보기', () => replace(E.example(), '', '반레온', true));
        break;
      case 'local':
        confirmReplace('내 명단으로 돌아가기', () => {
          modal.close();
          teamTitle = '';
          start();
          draw();
        });
        break;
      case 'import':
        importTeam();
        break;
      case 'cancel':
        modal.close();
        break;
      case 'health':
        $('esPhases').open = true;
        ($('esPhases').querySelector('[data-hp]:invalid') || $('esPhases').querySelector('[data-hp]')).focus();
        break;
      case 'reset':
        memory[boss] = E.conditions(boss);
        draw();
        break;
    }
  });
  function forgetTeam() {
    if (!teamTitle) return;
    teamTitle = '';
    loaded = false;
    people = [];
    last = null;
    root.replaceChildren();
  }
  return { open, importTeam, forgetTeam };
})();
