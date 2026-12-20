'use strict';
function createWorkshop(root, apply) {
  const P = Potential,
    A = Abilities,
    S = ScrollSim,
    h = escapeHtml;
  const tabs = { compare: '잠재 비교', cube: '큐브', ability: '어빌리티', scroll: '주문서 작' };
  const initial = new URLSearchParams(location.search).get('sim');
  let mode = Object.hasOwn(tabs, initial) ? initial : 'compare';
  let s, spec, defense, boss, panel, x, compare, signature;
  const sessions = new Map();
  const fmt = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 3 });
  const btn = (action, label, disabled = false, cls = '') =>
    `<button type="button" class="${cls}" data-do="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  const select = (key, label, values, current, disabled = false) =>
    `<label>${label}<select data-choose="${key}" ${disabled ? 'disabled' : ''}>${Object.entries(values)
      .map(([k, v]) => `<option value="${k}" ${current === k ? 'selected' : ''}>${h(v)}</option>`)
      .join('')}</select></label>`;
  const num = (key, label, min = 0, max = 10000000000, disabled = false, step = 1) =>
    `<label>${label}<input type="number" inputmode="${step === 1 ? 'numeric' : 'decimal'}" data-num="${key}" value="${x[key]}" required min="${min}" max="${max}" step="${step}" ${disabled ? 'disabled' : ''}></label>`;
  const check = (key, label, on, disabled = false) =>
    `<label class="wsCheck"><input type="checkbox" data-tick="${key}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}>${label}</label>`;
  const gain = (n) =>
    n === null
      ? '비교 불가'
      : `<strong class="${n >= 0 ? 'wpUp' : 'wpDown'}">${n > 0 ? '+' : ''}${n.toFixed(2)}%</strong>`;
  const metric = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const rowText = (o) => {
    if (!o?.id) return o?.text || '빈 줄';
    if (o.text) return o.text;
    const m = A.map[o.id];
    if (m.mode === 'pair')
      return m.name
        .split(' + ')
        .map((k, i) => k + ' +' + (i ? Math.ceil(o.value / 2) : o.value))
        .join(' · ');
    if (m.mode === 'level') return o.value + '레벨마다 ' + (o.id === 'atkLevel' ? '공격력 +1' : '마력 +2');
    return m.name + ' +' + o.value + m.unit;
  };
  const line = (o, tail = '') =>
    `<div class="wsLine wp${o?.grade || 'N'}"><small>${o ? A.grades[o.grade] || P.names[o.grade] : '—'}</small><b>${rowText(o)}</b>${tail}</div>`;
  const baseRows = () => {
    if (mode === 'ability') return s.ability.map((o) => (o.id ? o : null));
    const t = P.table(s.level, s.grade);
    return s.current.map((id) => t.byId.get(id));
  };
  const traits = () =>
    `${s.level}제${s.hand ? ' · ' + P.swords[s.hand].label : ''} · ${powerName()} ${fmt(s.weapon)} · ${P.jobs[s.job][0]} +${fmt(s.weaponStat)}`;
  const powerName = () => (P.jobs[s.job][0] === 'INT' ? '마력' : '합공');
  function syncAddress() {
    if (location.protocol !== 'file:')
      history.replaceState(
        null,
        '',
        location.pathname + '?weapon=1' + (mode === 'compare' ? '' : '&sim=' + mode),
      );
  }
  function changeMode(next) {
    mode = next;
    syncAddress();
    render();
  }
  function update(ctx) {
    panel = root.querySelector('#wsPanel');
    ({ s, spec, defense, boss } = ctx);
    if (spec) {
      const next = {
        gear: JSON.stringify([s.job, s.level, s.hand, s.ammo]),
        cube: JSON.stringify([s.grade, s.current]),
        ability: JSON.stringify(s.ability),
        scroll: JSON.stringify([s.weapon, s.weaponStat]),
      };
      for (const key of sessions.keys()) {
        if (signature?.gear !== next.gear || signature?.[key] !== next[key]) sessions.delete(key);
      }
      signature = next;
      compare = Workshop.compare(spec, defense);
      for (const session of sessions.values()) session.best = null;
    }
    render();
  }
  function render() {
    const open = mode !== 'compare';
    root.querySelector('#wpStorage').hidden = open;
    root.querySelector('#wpComparison').hidden = open;
    panel.hidden = !open;
    const nav = root.querySelector('#wsNav');
    nav.innerHTML = Object.entries(tabs)
      .map(
        ([key, label]) =>
          `<button type="button" data-mode="${key}" aria-pressed="${mode === key}">${label}</button>`,
      )
      .join('');
    if (!open) {
      panel.replaceChildren();
      return;
    }
    if (!spec) {
      panel.innerHTML = `<p class="wpNote">잠재 비교에서 입력값을 확인하세요.</p>`;
      return;
    }
    if (!sessions.has(mode)) sessions.set(mode, Workshop.start(mode, s));
    x = sessions.get(mode);
    const title = mode === 'cube' ? '무기 큐브' : mode === 'ability' ? '어빌리티 재설정' : '무기 주문서 작';
    panel.innerHTML = `<div class="wsHead">
   <select data-wp="job" aria-label="시뮬레이션 직업">${jobOptions(true)}</select>
   <span>${traits()}</span>
   ${btn('reset', '다시 시작', false, 'wsLink')}</div>
   <div class="wsGrid">
   <section class="wpBox wsControls"><h3>${title}</h3>${mode === 'scroll' ? scrollOptions() : rollOptions()}</section>
   <section class="wpBox wsResults"><div class="wpRow"><h3>시뮬레이션 결과</h3><span class="wpNote">${h(boss)} · 방어율 ${fmt(defense)}%</span></div>
   <div id="wsResult" aria-live="polite"></div>
   </section></div>
   <p class="wpNote wsFoot">선택한 결과만 현재 설정에 저장합니다. 새로고침하면 연습 기록이 사라져요. ${mode === 'scroll' ? '' : `<a href="https://mapleplanet.io/guide/probability" target="_blank" rel="noopener">공식 확률표 ↗</a>`}</p>`;
    panel.querySelector('[data-wp="job"]').value = s.job;
    result();
  }
  function rollOptions() {
    const ab = mode === 'ability',
      locked = x.locks?.filter(Boolean).length || 0;
    const grade = select(
      'grade',
      x.count ? '현재 등급' : '시작 등급',
      ab ? A.grades : { U: '유니크', E: '에픽', R: '레어' },
      x.grade,
      !!x.count,
    );
    const eligible = ['U', 'L'].includes(x.grade);
    const up = ab ? !(x.circle || x.fixed || x.grade === 'L') : x.grade !== 'U';
    const goals = {
      '': '중단 없이 진행',
      ...(up ? { up: '등급 상승' } : {}),
      ...(ab
        ? { boss: '보공', ignore: '방무', crit: '크리티컬 확률', atk: '공격력', magic: '마력', total: '총뎀' }
        : {
            two: '보공·방무 합계 두 줄 이상',
            boss: '보공',
            ignore: '방무',
            atkPct: '공격력 %',
            magicPct: '마력 %',
          }),
    };
    if (ab && (x.fixed || x.circle)) {
      for (const key of Object.keys(goals).filter(Boolean)) {
        const possible = x.locks.some(
          (locked, i) =>
            !locked && (i ? A.following[x.grade] : [x.grade]).some((g) => A.map[key].values[g].length),
        );
        if (!possible || x.ability.some((o, i) => x.locks[i] && o.id === key)) delete goals[key];
      }
    }
    if (!Object.hasOwn(goals, x.goal)) x.goal = '';
    let settings;
    if (ab) {
      const cost = AbilitySim.cost(x.grade, x);
      settings = `${grade}<div class="wsChecks">${check('fixed', '등급 고정', x.fixed || x.circle, !eligible || x.circle || locked > 0)}${check('circle', '미라클 서큘레이터', x.circle, x.grade !== 'L')}</div>
      <div class="wsLines">${x.ability.map((o, i) => line(o, check(String(i), '잠금', x.locks[i], !o.id || !(x.fixed || x.circle) || (!x.locks[i] && locked >= 2)))).join('')}</div>
      <p class="wpNote">${!eligible ? '유니크부터 등급과 옵션을 잠글 수 있어요.' : !x.fixed && !x.circle ? '등급 고정을 풀면 등급이 하락할 수 있어요.' : '등급 고정 중 · 최대 두 줄 잠금'}</p>
      <div class="wsCost">1회당 명성치 ${fmt(cost.honor)} · ${fmt(cost.meso)} 메소${x.circle ? ' · 서큘레이터 1개' : ''}</div>`;
    } else {
      settings = `<div class="wsTwo">${grade}${select('cube', '큐브 종류', { miracle: '미라클 큐브', ...(s.level >= 85 ? { odd: '수상한 큐브' } : {}) }, x.suspicious ? 'odd' : 'miracle')}</div>
      <div class="wsLines">${baseRows()
        .map((o) => line(o))
        .join('')}</div>
      <p class="wpNote">현재 무기 · ${P.names[s.grade]}${s.level < 85 ? ' · 수상한 큐브는 85제부터 지원해요.' : ''}</p>
      ${num('price', '큐브 1개 가격 (메소)')}
      <div class="wsCost">${up ? '다음 등급 확률 ' + fmt(CubeSim.promotion[x.grade] * 100) + '%' : '유니크 유지'} · 같은 등급이 나올 확률은 둘째 줄 10%, 셋째 줄 1%</div>`;
    }
    return `<div class="wsForm">${settings}
   ${select('goal', '자동 중단 조건', goals, x.goal)}
   <div class="wsActions">${btn('1', '1회', false, 'wsPrimary')}${btn(ab ? '10' : '3', ab ? '10회' : '3회')}${btn('100', '100회')}${btn('1000', '1,000회')}</div>
   <span class="wpNote" id="wsWarn" role="alert"></span></div>`;
  }
  function rollResult() {
    const ab = mode === 'ability';
    const summary = `<div class="wsMetrics">${metric('사용 횟수', fmt(x.count) + '회')}${metric('사용 메소', fmt(x.meso))}${ab ? metric('명성치', fmt(x.honor)) + metric('서큘레이터', fmt(x.circles) + '개') : ''}</div>`;
    if (!x.pick)
      return `${summary}<div class="wsEmpty"><h4>현재 ${ab ? '어빌리티' : '잠재'} 기준</h4>
   ${
     ab
       ? `<div class="wsLines">${baseRows()
           .map((o) => line(o))
           .join('')}</div>`
       : `<b>${P.names[s.grade]} · ${baseRows().map(rowText).join(' / ')}</b>`
   }
   <p class="wpNote">횟수를 선택하면 현재 설정 대비 예상 피해 변화를 보여줘요.</p></div>`;
    const record = x.pick;
    const delta = compare(record.patch);
    const last = x.records.at(-1);
    const picks = x.records.slice(-3).reverse();
    if (!x.best) {
      let max = -Infinity;
      for (const r of x.records) {
        const n = compare(r.patch) ?? 0;
        if (n >= max) {
          max = n;
          x.best = r;
        }
      }
    }
    const best = x.best;
    if (best && !picks.includes(best)) picks.push(best);
    const options = picks
      .map(
        (r) =>
          `<button data-do="pick${r.no}" aria-pressed="${record === r}"><span>${r.no}회차${r === best ? ' · 최고' : ''}${r === last ? ' · 최근' : ''}</span><span>${r.rows.map(rowText).join(' / ')}</span>${gain(compare(r.patch))}</button>`,
      )
      .join('');
    return `${summary}
    <div class="wsDelta"><span>${record.no}회차 · 현재 대비 피해</span>${gain(delta)}</div>
    <div class="wsLines">${record.rows.map((o) => line(o)).join('')}</div>
    ${!ab && record.rows.some((o) => !o.id) ? '<p class="wpNote">수상한 큐브 전용 비전투 옵션은 잠재 비교에서 빈 줄로 옮겨요.</p>' : ''}
    ${x.stopped ? '<p class="wsHit">목표에 도달해 멈췄어요.</p>' : ''}
    ${btn('apply', '선택한 결과를 현재 ' + (ab ? '어빌리티' : '잠재') + '에 반영', false, 'wsApply')}
    <div class="wsRecent"><h4>최근 3회와 최근 ${fmt(x.records.length)}회 중 최고 피해</h4>${options}</div>
    <p class="wpNote">과거 결과는 비교용이에요. 다음 추첨은 마지막 결과에서 이어집니다.</p>`;
  }
  function scrollOptions() {
    const stat = P.jobs[s.job][0],
      p = powerName(),
      used = !!x.history.length;
    const ammo = P.ammoName(s.job);
    return `<div class="wsForm">
    <div class="wsTwo">${num('base', '노작 ' + p, s.ammo + 1, 99999, used, 'any')}${num('baseStat', '노작 ' + stat, 0, 9999, used, 'any')}</div>
    <p class="wpNote">직업별 노작 예시입니다. 실제 무기에 맞춰 수정하세요.${ammo ? ' ' + ammo + ' 포함.' : ''}</p>
    <div class="wsTwo">${num('slots', '강화 가능 횟수', 1, 30, used)}${num('target', '목표 ' + p, 1, 99999, false, 'any')}</div>
    ${select('preset', '주문서 예시', Object.fromEntries([...S.presets.map((v) => [v + '%', v + '%' + ([30, 70].includes(v) ? ' · 저주' : '')]), ['custom', '직접 설정']]), x.custom ? 'custom' : x.chance + '%')}
    <div class="wsTwo">${num('chance', '성공률 (%)', 0, 100, false, 'any')}${num('breakRate', '실패 시 파괴율 (%)', 0, 100, false, 'any')}
    ${num('power', (stat === 'INT' ? '마력' : '공격력') + ' 증가', 0, 999)}${num('stat', stat + ' 증가', 0, 999)}</div>
    ${num('price', '주문서 1장 가격 (메소)')}
    <div class="wsActions">${btn('once', '1장 사용', false, 'wsPrimary')}${btn('all', '남은 횟수 모두 사용')}</div>
    <span class="wpNote" id="wsWarn" role="alert"></span></div>`;
  }
  function scrollResult() {
    const r = S.summary(x),
      stat = P.jobs[s.job][0],
      p = powerName();
    const patch = { weapon: r.weapon, weaponStat: r.weaponStat };
    const prob = S.odds(x, x.target) * 100;
    const full = r.weapon > 99999 || r.weaponStat > 9999;
    return `<div class="wsMetrics">${metric('성공', r.successes + ' / ' + x.history.length + '회')}${metric('남은 횟수', r.left + '회')}${metric('사용 메소', fmt(r.spent))}</div>
   <div class="wsSlots">${Array.from({ length: x.slots }, (_, i) => {
     const t = x.history[i];
     return `<span class="${!t ? '' : t.success ? 'wsWin' : 'wsLoss'}">${!t ? (x.destroyed ? '—' : i + 1) : t.destroyed ? '파괴' : t.success ? '+' + t.power : '실패'}</span>`;
   }).join('')}</div>
   ${
     x.destroyed
       ? `<div class="wsEmpty"><h4 class="wpDown">무기 파괴</h4><p>현재 장비에는 변화가 없어요.</p>${btn('retry', '같은 조건으로 다시 시작')}</div>`
       : `
    <div class="wsDelta"><span>현재 대비 피해</span>${gain(compare(patch))}</div>
    <div class="wsStats">${metric(p, fmt(r.weapon) + ' (+' + fmt(r.weapon - x.base) + ')')}${metric(stat, fmt(r.weaponStat) + ' (+' + fmt(r.weaponStat - x.baseStat) + ')')}</div>
    <p class="wsCost">${r.left ? `남은 횟수에 이 주문서를 쓰고 ${p} ${fmt(x.target)} 이상으로 완성할 확률 <b>${prob > 0 && prob < 0.001 ? '0.001% 미만' : fmt(prob) + '%'}</b>` : r.weapon >= x.target ? '목표 달성' : '목표 미달'}</p>
    ${!r.left ? btn('retry', '같은 조건으로 다시 시작') : ''}
    ${btn('apply', full ? '장비 입력 범위를 초과했어요' : '작 결과를 현재 무기에 반영', full || !x.history.length, 'wsApply')}`
   }
    ${
      x.history.length
        ? `<div class="wsRecent"><h4>사용 내역</h4>${x.history
            .map(
              (o, i) =>
                `<div><span>${i + 1}회 · ${o.chance}%</span><b class="${o.success ? 'wpUp' : 'wpDown'}">${o.destroyed ? '파괴' : o.success ? p + ' +' + o.power + ' · ' + stat + ' +' + o.stat : '실패'}</b><small>${fmt(o.price)} 메소</small></div>`,
            )
            .reverse()
            .join('')}</div>`
        : ''
    }`;
  }
  function result() {
    const bad = panel.querySelector('input:invalid');
    const scroll = mode === 'scroll';
    panel.querySelector('#wsWarn').textContent = bad
      ? '입력 범위를 확인하세요. ' + bad.min + ' ~ ' + bad.max
      : '';
    for (const b of panel.querySelectorAll('.wsActions button'))
      b.disabled = !!bad || (scroll && !S.summary(x).left);
    panel.querySelector('#wsResult').innerHTML = bad ? '' : scroll ? scrollResult() : rollResult();
  }
  function updateSession(next) {
    sessions.set(mode, next);
    render();
  }
  function click(button) {
    const { mode: tab, do: action } = button.dataset;
    if (tab) return changeMode(tab);
    if (action === 'retry') return updateSession({ ...x, history: [], destroyed: false });
    if (action === 'reset') return updateSession(Workshop.start(mode, s));
    if (action === 'apply') {
      let patch;
      if (mode === 'scroll') {
        if (x.destroyed || !x.history.length) return;
        const { weapon, weaponStat } = S.summary(x);
        patch = { weapon, weaponStat };
      } else patch = x.pick.patch;
      changeMode('compare');
      apply(structuredClone(patch));
      root.querySelector('#wsApplied').scrollIntoView({ block: 'nearest' });
      return;
    }
    if (action.startsWith('pick')) {
      x.pick = x.records.find((r) => r.no === Number(action.slice(4)));
      result();
      return;
    }
    if (mode === 'scroll') return updateSession(S.apply(x, action === 'all'));
    Workshop.run(x, Number(action));
    x.best = null;
    render();
  }
  function input(el) {
    const { num: key, choose, tick } = el.dataset;
    const v = el.value;
    if (key) {
      if (el.validity.valid) {
        x[key] = el.valueAsNumber;
        if (['chance', 'power', 'stat', 'breakRate'].includes(key)) {
          x.custom = true;
          panel.querySelector('[data-choose="preset"]').value = 'custom';
        }
      }
      result();
      return;
    }
    if (choose === 'grade') {
      const next = Workshop.start(mode, s, v);
      if (mode === 'cube') Object.assign(next, { price: x.price, suspicious: x.suspicious });
      return updateSession(next);
    }
    if (choose === 'cube') x.suspicious = v === 'odd';
    if (choose === 'preset') {
      x.custom = v === 'custom';
      if (!x.custom) Object.assign(x, S.preset(s.job, parseInt(v, 10)));
    }
    if (choose === 'goal') {
      x.goal = v;
      x.stopped = false;
    }
    if (tick === 'circle' || tick === 'fixed') {
      x[tick] = el.checked;
      if (x.locks.some(Boolean)) x.fixed = true;
    } else if (tick) x.locks[Number(tick)] = el.checked;
    render();
  }
  return { update, click, input, syncAddress };
}
