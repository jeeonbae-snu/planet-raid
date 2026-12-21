'use strict';
function createWorkshop(root, readProfile, openWeapon) {
  const P = Potential,
    A = Abilities,
    S = ScrollSim,
    h = escapeHtml;
  const items = {
    miracle: { id: 5062000, name: '미라클 큐브' },
    odd: { id: 2711000, name: '수상한 큐브' },
    circulator: { id: 5062800, name: '미라클 서큘레이터' },
    medal: { url: 'https://mapleplanet.io/uploads/cs/content-68038329-5e63-4cfc-b483-5f2a9838febf.png', name: '모험가의 명예의 훈장' },
  };
  const tools = {
    cube: ['큐브', '15부위 잠재 재설정과 기댓값', items.miracle],
    scroll: ['주문서', '무기 강화와 혼돈의 주문서', S.scrollInfo('니플하임', 60)],
    ability: ['어빌리티', '등업 비용과 서큘레이터', items.circulator],
  };
  const panel = root.querySelector('#wsPanel');
  const nav = root.querySelector('#wsNav');
  const sessions = new Map();
  let mode, s, x, profile, comparison, sessionKey, beforeLevel;
  // 아이템 도감의 정적 썸네일만 연결한다. 그림을 불러올 수 없어도 이름과 조작은 유지한다.
  const thumbnail = item => item === items.medal
    ? `<span class="wsMedal" aria-hidden="true"><img class="wsIcon" src="${item.url}" referrerpolicy="no-referrer" alt="" title="${item.name}"></span>`
    : item.id
    ? `<img class="wsIcon" referrerpolicy="no-referrer" src="${S.icon(item.id)}" width="32" height="32" alt="" aria-hidden="true" title="${h(item.name)}">`
    : '<svg class="wsEditIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 15 17 3 21 7 9 19 3 21Z M14 6 18 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  root.addEventListener('error', ({ target }) => {
    if (target.matches?.('img.wsIcon')) target.hidden = true;
  }, true);
  nav.innerHTML = Workshop.modes.map((key) => {
    const [name, description, item] = tools[key];
    return `<button type="button" data-mode="${key}" aria-label="${name}" aria-controls="wsPanel">
      ${thumbnail(item)}<span><b>${name}</b><small>${description}</small></span>
      <svg aria-hidden="true"><use href="#i-right"/></svg></button>`;
  }).join('');
  nav.addEventListener('click', (ev) => {
    const key = ev.target.closest('button')?.dataset.mode;
    if (key && key !== mode) open(key);
  });
  panel.addEventListener('click', (ev) => {
    const button = ev.target.closest('button[data-do]');
    if (button) click(button);
  });
  panel.addEventListener('focusin', ({ target }) => {
    if (target.dataset.num === 'level') beforeLevel = { suspicious: x.suspicious, goal: x.goal };
  });
  panel.addEventListener('input', (ev) => {
    if (ev.target.dataset.num) input(ev.target, ev);
  });
  panel.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.tick || el.dataset.choose) input(el);
  });
  const fmt = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 3 });
  const btn = (action, label, disabled = false, cls = '') =>
    `<button type="button" class="${cls}" data-do="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  const select = (key, label, values, current, disabled = false) =>
    `<label>${label}<select data-choose="${key}" ${disabled ? 'disabled' : ''}>${Object.entries(values)
      .map(([k, v]) => `<option value="${k}" ${current === k ? 'selected' : ''}>${h(v)}</option>`)
      .join('')}</select></label>`;
  const num = (key, label, min = 0, max = 10000000000, disabled = false, step = 1) =>
    `<label>${label}<input type="number" inputmode="${step === 1 ? 'numeric' : 'decimal'}" data-num="${key}" value="${x[key]}" required min="${min}" max="${max}" step="${step}" ${disabled ? 'disabled' : ''}></label>`;
  const priceField = (label, key = 'price') => {
    const fee = key === 'appraisal';
    const value = fee ? x.appraisal ?? Workshop.appraisal(x.level) : x[key];
    const item = mode === 'ability' ? (key === 'honorPrice' ? items.medal : items.circulator)
      : mode === 'cube' && !fee ? (x.suspicious ? items.odd : items.miracle) : null;
    const caption = item ? `<span class="wsPriceLabel">${thumbnail(item)}<span>${label}</span></span>` : label;
    return `<label>${caption}<input type="text" data-num="${key}" inputmode="numeric" autocomplete="off"
      placeholder="${fee ? '레벨별 자동' : '단가 입력'}" value="${value || fee || (mode === 'ability' && value === 0) ? fmt(value) : ''}"></label>`;
  };
  function costLine() {
    const c = Workshop.turnCost(x);
    if (mode !== 'ability') return `1회 <b>${fmt(c.total)} 메소</b>${c.missing ? ' · 큐브값 제외' : ''}`;
    const missing = [c.missingPacks && '명성치', c.missingCircles && '서큘'].filter(Boolean);
    return `다음 1회 <b>${fmt(c.total)} 메소</b>${missing.length ? ' · ' + missing.join('·') + '값 제외' : ''}
      <p>재설정비 ${fmt(c.fee)} · 명성치 ${fmt(c.honor)}${c.packs ? ' (훈장 ' + c.packs + '개 구매)' : ''}${c.circles ? ' · 서큘 1개' : ''}</p>`;
  }
  function editPrice(el, ev) {
    const edit = Workshop.priceEdit(el.value, el.selectionStart, ev);
    el.setCustomValidity(edit ? '' : '0~10,000,000,000 사이의 메소를 입력하세요.');
    if (!edit) return;
    x[el.dataset.num] = (el.dataset.num === 'appraisal' || mode === 'ability') && !el.value.trim() ? null : edit.value;
    el.value = edit.formatted;
    el.setSelectionRange(edit.pos, edit.pos);
  }
  const check = (key, label, on, disabled = false) =>
    `<label class="wsCheck"><input type="checkbox" data-tick="${key}" ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}>${label}</label>`;
  const gain = (n) =>
    n === null
      ? '기준 피해 0'
      : `<strong class="${n >= 0 ? 'wpUp' : 'wpDown'}">${n > 0 ? '+' : ''}${n.toFixed(2)}%</strong>`;
  const metric = (label, value) => `<div><span>${label}</span><b>${value}</b></div>`;
  const costMetric = (total, missing = 0) =>
    metric('사용 메소', fmt(total) + (missing ? `<small>${fmt(missing)}회 단가 미입력</small>` : ''));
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
  const powerName = () => x.attackName || (x.statName === 'INT' ? '마력' : '합공');
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const changeTone = n => n > 0 ? 'wpUp' : n < 0 ? 'wpDown' : '';
  const lastItem = new Map();
  function selectItem(item) {
    clearTimeout(playback);
    comparison = null;
    lastItem.set(mode, item);
    sessionKey = mode + '/' + item;
    if (!sessions.has(sessionKey)) {
      const state = Workshop.start(mode, s, undefined, item);
      if (mode === 'cube' && x?.slot) {
        Object.assign(state, { level: x.level, grade: x.grade, suspicious: x.suspicious,
          price: x.price, prices: { ...x.prices }, appraisal: x.appraisal });
        if (item !== '무기') state.criteria.rows[0].min = x.level >= 75 ? 21 : x.level >= 35 ? 14 : 7;
      }
      sessions.set(sessionKey, state);
    }
    x = sessions.get(sessionKey);
    render();
  }
  function open(next) {
    clearTimeout(playback);
    mode = Workshop.modes.includes(next) ? next : '';
    if (location.protocol !== 'file:')
      history.replaceState(null, '', location.pathname + '?sim=' + (mode || '1'));
    root.classList.toggle('wsHome', !mode);
    for (const button of nav.querySelectorAll('button'))
      button.setAttribute('aria-pressed', button.dataset.mode === mode);
    panel.hidden = !mode;
    if (!mode) {
      panel.replaceChildren();
      return;
    }
    profile = readProfile();
    s = profile.equipment;
    selectItem(lastItem.get(mode) ?? (mode === 'cube' ? '무기' : mode === 'scroll' ? S.nameOf(s) : 'ability'));
  }
  function render() {
    const title = mode === 'cube' ? '장비 큐브' : mode === 'ability' ? '어빌리티 재설정' : '주문서 강화';
    panel.innerHTML = `<div class="wsHead">
   ${btn('reset', '다시 시작', false, 'wsLink')}</div>
   <div class="wsGrid">
   <section class="wpBox wsControls"><h3>${title}</h3>${mode === 'scroll' ? scrollOptions() : rollOptions()}</section>
   <section class="wpBox wsResults"><h3>${mode === 'scroll' ? '강화 결과' : x.pick ? '재설정 결과' : '현재 설정'}</h3>
   <div id="wsResult" aria-live="polite"></div>
   </section></div>
   <p class="wpNote wsFoot">새로고침하면 연습 기록이 사라져요. <a href="https://maplestory.io/" target="_blank" rel="noopener noreferrer">아이템 이미지 · MapleStory.io</a>
     ${mode === 'ability' ? '<a href="https://mapleplanet.io/news/updates/779" target="_blank" rel="noopener noreferrer">명성치·서큘 비용표</a>' : ''}
     ${mode === 'scroll' ? '' : '<a href="https://mapleplanet.io/guide/probability" target="_blank" rel="noopener">공식 확률표</a>'}</p>`;
    result();
  }
  function probability(p) {
    if (p === 0 || p >= 1 - 1e-14) return p === 0 ? '0%' : '100%';
    if (p < 0.00001) return '0.001% 미만';
    if (p > 0.999995) return '99.999% 초과';
    return fmt(p * 100) + '%';
  }
  function drawRates() {
    if (mode === 'ability') {
      const [up, down] = x.fixed || x.circle ? [0, 0] : AbilitySim.change[x.grade];
      return `<div class="wsChances">${metric('상승', probability(up))}${metric('유지', probability(1 - up - down))}${metric('하락', probability(down))}</div>`;
    }
    const rows = Object.entries(quickGoals())
      .filter(([key]) => Workshop.supportsGoal(x, key))
      .map(([key, label]) => {
        const p = CubeSim.odds(x, key);
        return `<button type="button" class="wsRate" data-do="goal-${key}" aria-pressed="${key === x.goal}"><span>${label}</span><span class="wsTrack"><i style="width:${Math.min(100, 100 * p)}%"></i></span><b>${probability(p)}</b></button>`;
      })
      .join('');
    return `<div class="wsOdds"><h4>다음 1회 등장 확률</h4>${rows}
    <p class="wpNote">항목을 누르면 자동 중단 조건으로 설정돼요.${x.slot === '무기' && x.grade === 'R' && x.level >= 50 ? ' 보공은 유니크부터 나와요.' : ''}</p></div>`;
  }
  function baseline() {
    const ab = mode === 'ability',
      rows = baseRows().filter(Boolean);
    return `<div class="wsBase"><b>${h(s.job)} · ${ab ? '현재 어빌리티' : '현재 잠재'}</b><span>${rows.length ? rows.map(rowText).join(' / ') : '옵션 없음'}</span>
      <button type="button" class="wsEdit" data-do="edit">무기 잠재로 이동</button></div>`;
  }
  function scrollChance(r, p) {
    if (!r.left)
      return `<p class="wsCost">${p} ${fmt(x.target)} ${r.weapon >= x.target ? '목표 달성' : '목표 미달'}</p>`;
    const { max, need, probability: chance } = S.outlook(x);
    const reason = x.chaos
      ? r.weapon <= x.ammo ? '0이 된 능력치는 혼줌으로 다시 오르지 않아요.'
        : `남은 ${r.left}장을 모두 사용한 뒤의 확률이에요. 최대 ${p} ${fmt(max)}`
      : need === null
        ? `남은 ${r.left}장을 모두 써도 ${p} 최대 ${fmt(max)}입니다.`
        : need
          ? `남은 ${r.left}장 중 ${need}장 이상 성공해야 해요. 최대 ${p} ${fmt(max)}`
          : '이미 목표에 도달했어요.' +
            (x.breakRate && x.chance < 100 ? ' 계속 시도하면 무기가 파괴될 수 있어요.' : '');
    return `<div class="wsChance"><div class="wpRow"><b>${p} ${fmt(x.target)} 이상 완성 확률</b><strong>${probability(chance)}</strong></div><div class="wsTrack"><i style="width:${chance * 100}%"></i></div>
     <p>${reason}</p>${x.breakRate && x.chance < 100 ? '<p>남은 횟수에 같은 주문서를 써서 파괴되지 않을 조건을 포함해요.</p>' : ''}</div>`;
  }
  function quickGoals() {
    if (x.slot === '무기') return {
      two: '보공·방무 두 줄 이상', boss: '보공', ignore: '방무', atkPct: '공격력 %', magicPct: '마력 %',
    };
    const labels = CubeSim.available(x);
    const unique = CubeSim.skills[x.slot]?.[1];
    const keys = [unique, 'invincible', 'skillLevel', 'steal', 'STRPct', 'DEXPct', 'INTPct', 'LUKPct', 'allPct', 'hp'];
    return Object.fromEntries(keys.filter(key => labels[key]).map(key => [key, labels[key]]));
  }
  function examples() {
    const labels = CubeSim.available(x);
    if (x.slot === '무기') {
      const goals = {};
      if (labels.boss) {
        goals.mix = ['보30 방45', ['boss', 30], ['ignore', 45]];
        goals.boss = ['보60', ['boss', 60]];
      }
      if (labels.ignore && x.level >= 50) {
        goals.power = ['방60 공6', ['ignore', 60], ['atkPct', 6]];
        goals.magic = ['방60 마6', ['ignore', 60], ['magicPct', 6]];
      }
      if (labels.boss) return goals;
      return { atk: ['공격력 6%', ['atkPct', 6]], magic: ['마력 6%', ['magicPct', 6]] };
    }
    const value = x.level >= 75 ? 21 : x.level >= 35 ? 14 : 7;
    const goals = Object.fromEntries(['STR', 'DEX', 'INT', 'LUK'].map(stat =>
      [stat, [stat + ' ' + value + '%', [stat + 'Pct', value]]]));
    const skill = CubeSim.skills[x.slot]?.[1];
    if (labels[skill]) goals.skill = [labels[skill], [skill, 1]];
    if (labels.invincible) goals.invincible = ['피격 후 무적 2초', ['invincible', 2]];
    if (labels.steal) goals.steal = ['오토스틸 2%', ['steal', 2]];
    return goals;
  }
  function targetEditor() {
    const { kind, rows } = x.criteria;
    const labels = CubeSim.available(x);
    return `<section class="wsTarget" aria-label="큐브 기댓값">
      <div class="wpRow"><h4>목표 옵션</h4><select data-choose="kind" aria-label="목표 판정 방식">
        <option value="sum" ${kind === 'sum' ? 'selected' : ''}>옵션별 합계</option>
        <option value="lines" ${kind === 'lines' ? 'selected' : ''}>줄별 최소</option></select></div>
      <div class="wsExamples">${Object.entries(examples()).map(([key,[label]]) => btn('example-' + key,label)).join('')}</div>
      ${rows.map(({key,min}, i) => {
        const choices = { ...labels };
        if (!choices[key]) choices[key] = (CubeSim.options[key] || CubeSim.extras[key]) + ' (등장 불가)';
        return `<div class="wsGoalRow">
          <select data-choose="option-${i}" aria-label="목표 옵션 ${i+1}">${Object.entries(choices).map(([id, label]) => `<option value="${id}" ${id === key ? 'selected' : ''}>${label}</option>`).join('')}</select>
          <input type="number" inputmode="numeric" required min="1" max="99999" step="1" data-num="min-${i}" aria-label="최소 수치 ${i+1}" value="${min}">
          <span>이상</span><button type="button" data-do="remove-${i}" aria-label="조건 ${i+1} 삭제" ${rows.length === 1 ? 'disabled' : ''}>×</button>
        </div>`;
      }).join('')}
      ${rows.length < 3 ? btn('add-condition','+ 조건 추가',false,'wsAdd') : ''}
      <p>${kind === 'sum' ? '세 줄에서 옵션별로 합산해 모든 조건을 충족해야 해요.' : '순서와 관계없이 조건마다 서로 다른 한 줄이 필요해요.'}</p>
      <div id="wsForecast" role="status"></div>
    </section>`;
  }
  function forecast(bad) {
    const box = panel.querySelector('#wsForecast');
    if (bad) {
      box.textContent = '입력값을 확인해 주세요.';
      return false;
    }
    const { mean, possible, next, by100, by1000 } = CubeSim.estimate(x);
    if (!possible) {
      box.innerHTML = `<b class="wpDown">달성 불가</b><p>${x.level < 100 && x.criteria.rows.some(o => o.key === 'boss')
        ? x.level < 50 ? '50제부터 보공이 나와요.' : '100제 미만은 보공 한 줄이 최대 20%예요.'
        : '이 장비와 큐브로는 세 줄 안에 조건을 모두 채울 수 없어요.'}</p>`;
      return false;
    }
    const cost = Workshop.turnCost(x);
    const chance = p => p > 0 && p < .001
      ? (p * 100).toLocaleString('ko-KR', { maximumSignificantDigits: 4 }) + '%'
      : probability(p);
    const amount = n => Math.round(n).toLocaleString('ko-KR');
    box.innerHTML = `${Number.isFinite(mean) ? `<div class="wpRow"><span>평균 필요 큐브</span><strong>${mean.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}개</strong></div>
      <div class="wpRow"><span>${cost.missing ? '예상 감정비' : '예상 총비용'}</span><b>${amount(mean * cost.total)} 메소</b></div>
      <p>${cost.missing ? '큐브 단가를 입력하면 총비용을 보여드려요.' : '감정비 ' + amount(mean * cost.fee) + ' 메소 포함'}</p>` :
      '<b>승급 후 달성할 수 없는 목표예요.</b><p>끝까지 나오지 않을 수 있어 평균을 계산할 수 없어요.</p>'}
      <div class="wsChances">${metric('다음 1개',chance(next))}${metric('100개 이내',chance(by100))}${metric('1,000개 이내',chance(by1000))}</div>
      <p>${P.names[x.grade]}에서 시작해 ${x.grade === 'U' ? '' : '승급을 포함하고 '}같은 큐브를 계속 사용할 때의 확률이에요.</p>`;
    return true;
  }
  function cubeOptions() {
    return select('cube', '큐브 종류', { miracle: '미라클 큐브', odd: '수상한 큐브' }, x.suspicious ? 'odd' : 'miracle');
  }
  function goalOptions() {
    const ab = mode === 'ability';
    const goals = {
      '': '중단 없이 진행',
      up: '등급 상승',
      ...(ab
        ? { boss: '보공', ignore: '방무', crit: '크리티컬 확률', atk: '공격력', magic: '마력', total: '총뎀' }
        : { target: '입력한 목표 옵션 달성', ...quickGoals() }),
    };
    for (const key of Object.keys(goals)) if (key !== 'target' && !Workshop.supportsGoal(x, key)) delete goals[key];
    if (!Object.hasOwn(goals, x.goal)) x.goal = '';
    return select('goal', '자동 중단 조건', goals, x.goal);
  }
  function promotionSettings() {
    if (x.circle) return '<div class="wsHit">레전드리 고정 · 매회 미라클 서큘레이터 1개 사용</div>';
    if (x.fixed) return '<p class="wpNote">등급 고정을 풀면 등업을 시도할 수 있어요.</p>';
    const higher = AbilitySim.order.slice(AbilitySim.order.indexOf(x.grade) + 1);
    if (!higher.includes(x.targetGrade)) x.targetGrade = 'L';
    return `<section class="wsTarget" aria-label="어빌리티 등업">
      <div class="wpRow"><h4>등업</h4>
      <select data-choose="targetGrade" aria-label="목표 등급">${higher.map(g =>
        `<option value="${g}" ${g === x.targetGrade ? 'selected' : ''}>${A.grades[g]}</option>`).join('')}</select></div>
      <div id="wsForecast" role="status"></div>
      ${btn('promote', A.grades[x.targetGrade] + '까지 돌리기', false, 'wsPrimary')}
      <p>목표 등급에서 멈춰요. 레전드리 도달 후 재설정부터 서큘을 사용해요.</p>
    </section>`;
  }
  function promotionForecast(bad) {
    const box = panel.querySelector('#wsForecast');
    if (!box) return;
    panel.querySelector('[data-do="promote"]').disabled = !!bad;
    if (bad) { box.textContent = '단가를 확인하세요.'; return; }
    const { count, fees, packs, honor } = AbilitySim.estimate(x.grade, x.targetGrade, x.honorLeft);
    const amount = Math.round(fees + packs * (x.honorPrice ?? 0));
    box.innerHTML = `<div class="wpRow"><span>${x.honorPrice == null ? '평균 재설정비' : '평균 등업 비용'}</span>
      <strong>${fmt(amount)} 메소</strong></div>
      <div class="wpRow"><span>예상 횟수</span><b>${fmt(count)}회</b></div>
      <div class="wpRow"><span>평균 명성치 소모</span><b>${fmt(honor)}</b></div>
      <p>등급 하락 포함 · ${x.honorPrice == null ? '명성치 구매가를 넣으면 총비용이 나와요.' :
        '훈장 평균 ' + fmt(Math.round(packs * 100) / 100) + '개 + 재설정비 ' + fmt(Math.round(fees)) + ' 메소'}</p>`;
  }
  function abilitySummary() {
    const p = x.promotion;
    const skipped = [x.missingPacks && `훈장 ${fmt(x.missingPacks)}개`, x.missingCircles && `서큘 ${fmt(x.missingCircles)}개`].filter(Boolean);
    return `${p ? `<div class="wsCost"><b>${A.grades[p.grade]} → ${A.grades[x.grade]} · ${fmt(p.count)}회</b>
      <p>이번 등업 시도 ${fmt(p.meso)} 메소${p.missingPacks ? ' (훈장값 제외)' : ''} · 명성치 ${fmt(p.honor)} 사용</p>
      ${x.grade !== p.targetGrade ? '<p>5만 회에서 멈췄어요. 같은 조건으로 이어서 돌릴 수 있어요.</p>' : ''}</div>` : ''}
      <div class="wsMetrics">
      ${metric('누적 사용',fmt(x.count) + '회')}${metric('누적 메소',fmt(x.meso))}
      ${metric('재설정비',fmt(x.fees))}${metric('훈장 ' + fmt(x.packs) + '개 구매',fmt(x.honorCost))}
      ${metric('사용 명성치',fmt(x.honor))}${metric('남은 명성치',fmt(x.honorLeft))}
      ${x.circles ? metric('서큘 ' + fmt(x.circles) + '개',fmt(x.itemCost)) : ''}</div>
      ${skipped.length ? `<p class="wpNote">단가를 입력하지 않은 ${skipped.join(', ')} 비용은 제외했어요.</p>` : ''}`;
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
    const up = x.grade !== 'U';
    let settings;
    if (ab) {
      settings = `${grade}
      <div class="wsTwo">${priceField('명성치 5,000당 (메소)', 'honorPrice')}${priceField('서큘 1개 (메소)')}</div>
      <p class="wpNote">명성치가 부족하면 5,000씩 구매하고 남은 양은 다음 회차에 써요.</p>
      ${x.grade === 'U' ? `<div class="wsChecks">${check('fixed', '유니크 등급 고정', x.fixed, locked > 0)}</div>` : ''}
      ${promotionSettings()}
      ${x.ability.some((o) => o.id) ? `<h4>마지막 결과 · 잠금 선택</h4><div class="wsLines">${x.ability.map((o, i) => line(o, check(String(i), '잠금', x.locks[i], !o.id || !(x.fixed || x.circle) || (!x.locks[i] && locked >= 2)))).join('')}</div>` : ''}
      ${eligible && x.fixed ? '<p class="wpNote">옵션을 최대 두 줄까지 잠글 수 있어요.</p>' : ''}
      <div class="wsCost" id="wsTurnCost"></div>`;
    } else {
      settings = `<div class="wsTwo">${select('slot', '장비 부위', Object.fromEntries(CubeSim.slots.map(slot => [slot, slot])), x.slot)}${num('level', '장비 레벨', 1, 300, !!x.count)}</div>
      <div class="wsTwo">${cubeOptions()}${grade}</div>
      <div class="wsTwo">${priceField('큐브 1개 (메소)')}${priceField('감정비 1회 (메소)', 'appraisal')}</div>
      <div class="wsCost" id="wsTurnCost"></div>
      <p class="wpNote wsFeeNote" ${x.level > 70 && x.level <= 120 ? 'hidden' : ''}>감정비는 예시예요. 실제 돋보기 가격에 맞게 수정하세요.</p>
      ${targetEditor()}
      <details class="wsMore"><summary>등급별 확률</summary><div class="wsCost"><b>${up ? P.names[x.grade] + ' 등급 상승 확률 ' + probability(CubeSim.promotion[x.grade]) : '유니크 유지'}</b>
      <p>재설정 후 잠재와 같은 등급이 나올 확률</p>
      <div class="wsChances">${CubeSim.same.map((rate, i) => metric(i + 1 + '번째 줄', probability(rate))).join('')}</div></div></details>`;
    }
    return `<div class="wsForm">${settings}
   ${goalOptions()}
   <div class="wsActions">${btn('1', '1회', false, 'wsPrimary')}${btn(ab ? '10' : '3', ab ? '10회' : '3회')}${btn('100', '100회')}${btn('1000', '1,000회')}</div>
   <span class="wpNote" id="wsWarn" role="alert"></span></div>`;
  }
  function damage(patch, best) {
    const toggle = `<button type="button" class="wsCompare" data-do="compare" aria-expanded="${!!comparison}">무기 잠재 기준 피해 비교 <span aria-hidden="true">${comparison ? '−' : '+'}</span></button>`;
    if (!comparison) return toggle;
    const { boss, defense, compare } = comparison;
    return `${toggle}<div class="wsDelta"><span>${h(boss)} · 방어율 ${fmt(defense)}%</span>${gain(compare(patch))}</div>
      ${best && x.pick !== best ? `<button class="wsBest" data-do="pick${best.no}"><span>최고 피해 보기 · ${fmt(best.no)}회차</span>${gain(compare(best.patch))}</button>` : ''}`;
  }
  function rollResult() {
    const ab = mode === 'ability';
    const summary = ab ? abilitySummary() : `<div class="wsMetrics">
      ${metric('사용 횟수',fmt(x.count) + '회')}${costMetric(x.meso, x.unpriced)}
      ${metric('감정비',fmt(x.fees))}${metric('큐브값',fmt(x.itemCost))}</div>`;
    const compatible = ab || (x.slot === '무기' && x.level === s.level);
    if (!x.pick)
      return `${compatible ? baseline() : ''}${drawRates()}${ab ? '<p class="wpNote">다음 1회 등급 확률 · 비용은 재설정 전 등급 기준</p>' : ''}`;
    const record = x.pick;
    const last = x.records.at(-1);
    const usedItem = ab ? (record.cost.circles ? items.circulator : items.medal)
      : items[record.item];
    const picks = x.records.slice(-3).reverse();
    const best = comparison?.compare.best(x.records);
    if (best && !picks.includes(best)) picks.unshift(best);
    const options = picks
      .map(
        (r) =>
          `<button data-do="pick${r.no}" aria-pressed="${record === r}"><span>${fmt(r.no)}회차${r === best ? ' · 최고' : ''}${r === last ? ' · 최근' : ''}</span><span>${r.rows.map(rowText).join(' / ')}</span>${comparison ? gain(comparison.compare(r.patch)) : ''}</button>`,
      )
      .join('');
    return `<div class="wsRoll">${thumbnail(usedItem)}<span>${fmt(record.no)}회차 · ${ab ? (record.cost.circles ? usedItem.name : '명성치 재설정') : x.slot + ' · ' + usedItem.name}</span></div>
    <div class="wsLines">${record.rows.map((o) => line(o)).join('')}</div>
    ${x.unavailable ? '<p class="wpNote">승급으로 목표 옵션이 나오지 않아 중단했어요.</p>' : ''}
    ${x.stopped && !x.promotion && record === last ? '<p class="wsHit">목표에 도달해 멈췄어요.</p>' : ''}
    ${summary}
    ${compatible ? `${baseline()}
    ${!ab && record.rows.some((o) => !o.id) ? '<p class="wpNote">비전투 옵션은 무기 잠재에서 빈 줄로 옮겨요.</p>' : ''}
    ${btn('apply', '선택한 결과를 현재 ' + (ab ? '어빌리티' : '잠재') + '에 반영', false, 'wsApply')}
    ${damage(record.patch, best)}` : x.slot === '무기' ? `<p class="wpNote">현재 무기(${s.level}제)와 레벨이 같을 때만 반영할 수 있어요.</p>` : ''}
    ${x.count > 1 ? `<div class="wsRecent"><h4>최근 ${Math.min(3, x.count)}회${best && x.records.length > 3 ? ' · ' + fmt(x.records.length) + '회 중 최고 포함' : ''}</h4>${options}</div>` : ''}
    ${record !== last ? '<p class="wpNote">다음 재설정은 마지막 결과에서 이어집니다.</p>' : ''}
    <details class="wsMore"><summary>다음 1회 ${ab ? '등급' : '옵션'} 확률</summary>${drawRates()}</details>`;
  }
  function forgeScene() {
    const id = S.product(x), item = S.scrollInfo(x.name, id);
    return `<div class="wsForge" data-scroll="${id}">
      <button type="button" class="wsCast" data-do="once" aria-label="${h(item.name)} 1장 사용" title="${h(item.name)} 1장 사용">
        ${thumbnail(item)}<span>1장 사용</span>
      </button>
      <svg aria-hidden="true"><use href="#i-right"/></svg>
      <div class="wsOutcome"><div class="wsReference">${thumbnail(S.equipmentInfo(x.name))}</div><div class="wsStage" role="status"></div></div>
    </div>`;
  }
  let playback;
  // 사용 내역을 재생한다. 연출 중 탭을 바꿔도 추첨 결과나 비용은 변하지 않는다.
  function showScroll(start = x.history.length) {
    clearTimeout(playback);
    const stage = panel.querySelector('.wsStage');
    const moving = start < x.history.length && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const index = moving ? start : x.history.length - 1;
    const event = x.history[index];
    const kind = S.outcome(event);
    const label = !event ? '강화 대기' : kind === 'break' ? '장비 파괴' : kind === 'miss' ?
      '강화 실패' : '성공 · ' + powerName() + ' ' + signed(event.power);
    const trail = Array.from({length: 12}, (_, i) => {
      const angle = Math.PI * i / 6, radius = i % 2 ? 40 : 53;
      const dx = Math.round(Math.cos(angle) * radius), dy = Math.round(Math.sin(angle) * radius);
      return `<i style="--dx:${dx}px;--dy:${dy}px;--lag:${i % 4 * 27}ms"></i>`;
    }).join('');
    const more = index + 1 < x.history.length;
    stage.dataset.effect = kind;
    stage.innerHTML = `<div class="wsImpact${moving ? ' isPlaying' : ''}" aria-hidden="true">
      <div class="wsAura"></div>
      ${moving ? `<div class="wsDust">${trail}</div>` : ''}
      </div><b>${label}</b><small>${index + 1} / ${x.slots}장</small>`;
    if (more) playback = setTimeout(() => {
      if (stage.isConnected && !root.hidden) showScroll(index + 1);
      else if (stage.isConnected) showScroll();
    }, 660);
  }
  function castScroll(all) {
    const from = x.history.length;
    const next = S.apply(x, all);
    if (from === next.history.length) return;
    updateSession(next);
    showScroll(from);
    const trigger = panel.querySelector('[data-do="' + (all ? 'all' : 'once') + '"]');
    if (!trigger.disabled) trigger.focus({ preventScroll: true });
    else panel.querySelector('[data-do="retry"]')?.focus({ preventScroll: true });
  }
  function scrollOptions() {
    const stat = x.statName,
      p = powerName(),
      used = !!x.history.length;
    const ammo = x.ammoName, accessory = x.name === 'accessory';
    return `<div class="wsForm">
    <div class="wsEquipment"><div class="wsItemImage">${thumbnail(S.equipmentInfo(x.name))}</div>${select('weapon', '강화 장비', S.names, x.name)}</div>
    ${accessory ? `<div class="wsTwo">${select('attackName','공격 옵션',{공격력:'공격력',마력:'마력'},x.attackName,used)}
      ${select('statName','스탯',{STR:'STR',DEX:'DEX',INT:'INT',LUK:'LUK'},x.statName,used)}</div>
      <p class="wpNote">카혼목 예시예요. 비교할 두 옵션만 입력하세요.</p>` : ''}
    <div class="wsTwo">${num('base', '노작 ' + p, accessory ? 0 : x.ammo + 1, 99999, used, 'any')}${num('baseStat', '노작 ' + stat, 0, 9999, used, 'any')}</div>
    ${ammo ? `<p class="wpNote">합공은 ${ammo} +${x.ammo} 포함</p>` : ''}
    <div class="wsTwo">${num('slots', '강화 가능 횟수', 1, 30, used)}${num('target', '목표 ' + p, 1, 99999, false, 'any')}</div>
    ${!accessory ? `<div class="wsPresets" role="group" aria-label="주문서 선택">
      ${[...S.presets, 'chaos', 'custom'].map((v) => {
        const id = String(v), item = S.scrollInfo(x.name, id);
        return `<button type="button" data-do="preset-${id}" aria-pressed="${id === S.product(x)}" title="${h(item.name)}">${thumbnail(item)}<span>${id === 'chaos' ? '혼줌 60%' : S.label(id)}</span></button>`;
      }).join('')}
    </div>` : ''}
    ${x.chaos ? `<div class="wsCost wsChaos"><b>혼돈의 주문서 60%</b><p>성공하면 각 수치가 −5~+5만큼 바뀌어요. 0인 옵션은 그대로예요.</p></div>`
      : x.custom ? `<div class="wsTwo">${num('chance', '성공률 (%)', 0, 100, false, 'any')}${num('breakRate', '실패 시 파괴율 (%)', 0, 100, false, 'any')}
    ${num('power', (stat === 'INT' ? '마력' : '공격력') + ' 증가', 0, 999)}${num('stat', stat + ' 증가', 0, 999)}</div>`
      : `<div class="wsCost"><b>${h(S.scrollInfo(x.name, S.product(x)).name)}</b><p>${stat === 'INT' ? '마력' : '공격력'} +${x.power}${x.stat ? ' · ' + stat + ' +' + x.stat : ''}${x.breakRate ? ' · 실패 시 파괴율 ' + x.breakRate + '%' : ''}</p></div>`}
    ${priceField('주문서 1장 가격 (메소)')}
    <div class="wsActions wsCasting">${forgeScene()}${btn('all', '남은 횟수 모두 사용')}</div>
    <span class="wpNote" id="wsWarn" role="alert"></span></div>`;
  }
  function scrollResult() {
    const r = S.summary(x),
      stat = x.statName,
      p = powerName();
    const patch = { weapon: r.weapon, weaponStat: r.weaponStat };
    const full = r.weapon < x.ammo + 1 || r.weapon > 99999 || r.weaponStat > 9999;
    return `<div class="wsMetrics">${metric('성공', r.successes + ' / ' + x.history.length + '회')}${metric('남은 횟수', r.left + '회')}${costMetric(r.spent, x.history.filter((o) => !o.price).length)}</div>
   <div class="wsSlots">${Array.from({ length: x.slots }, (_, i) => {
     const t = x.history[i];
     return `<span class="${!t ? '' : t.success ? (t.power < 0 ? 'wsLoss' : 'wsWin') : 'wsLoss'}">${!t ? (x.destroyed ? '—' : i + 1) : t.destroyed ? '파괴' : t.success ? signed(t.power) : '실패'}</span>`;
   }).join('')}</div>
   ${
     x.destroyed
       ? `<div class="wsEmpty"><h4 class="wpDown">무기 파괴</h4><p>현재 장비에는 변화가 없어요.</p>${btn('retry', '같은 조건으로 다시 시작')}</div>`
       : `
    <div class="wsStats">${metric(p, fmt(r.weapon) + ' (' + signed(r.weapon - x.base) + ')')}${metric(stat, fmt(r.weaponStat) + ' (' + signed(r.weaponStat - x.baseStat) + ')')}</div>
    ${scrollChance(r, p)}
    ${!r.left ? btn('retry', '같은 조건으로 다시 시작') : ''}
    ${S.compatible(x, s) ? btn('apply', full ? '장비 입력 범위를 초과했어요' : h(s.job) + ' 무기에 반영', full || !x.history.length, 'wsApply') : ''}
    ${S.compatible(x, s) && !full && x.history.length ? damage(patch) : ''}`
   }
    ${
      x.history.length
        ? `<div class="wsRecent"><h4>사용 내역</h4>${x.history
            .map(
              (o, i) =>
                `<div><span>${i + 1}회 · ${o.item === 'chaos' ? '혼줌 60%' : S.label(o.item) + (o.item === 'custom' ? ' ' + o.chance + '%' : '')}</span>
                  ${o.success ? `<b><span class="${changeTone(o.power)}">${p} ${signed(o.power)}</span> · <span class="${changeTone(o.stat)}">${stat} ${signed(o.stat)}</span></b>` : `<b class="wpDown">${o.destroyed ? '파괴' : '실패'}</b>`}
                  <small>${o.price ? fmt(o.price) + ' 메소' : '단가 미입력'}</small></div>`,
            )
            .reverse()
            .join('')}</div>`
        : ''
    }`;
  }
  function result() {
    const bad = panel.querySelector('input:invalid');
    const scroll = mode === 'scroll';
    if (scroll) showScroll();
    else panel.querySelector('#wsTurnCost').innerHTML = bad ? '' : costLine();
    if (mode === 'ability') promotionForecast(bad);
    panel.querySelector('#wsWarn').textContent = bad
      ? ['price', 'appraisal', 'honorPrice'].includes(bad.dataset.num)
        ? bad.validationMessage
        : '입력 범위를 확인하세요. ' + bad.min + ' ~ ' + bad.max
      : '';
    const reachable = mode !== 'cube' || forecast(bad);
    const blocked = x.goal === 'target' && !reachable;
    if (!bad && blocked) panel.querySelector('#wsWarn').textContent = '목표를 바꾸거나 자동 중단 조건을 해제하세요.';
    for (const b of panel.querySelectorAll('.wsActions button'))
      b.disabled = !!bad || blocked || (scroll && !S.summary(x).left);
    panel.querySelector('#wsResult').innerHTML = bad ? '' : scroll ? scrollResult() : rollResult();
  }
  function updateSession(next) {
    x = next;
    sessions.set(sessionKey, x);
    render();
  }
  function click(button) {
    const action = button.dataset.do;
    if (action.startsWith('example-')) {
      const [, ...goal] = examples()[action.slice(8)];
      x.criteria = { kind: 'sum', rows: goal.map(([key, min]) => ({ key, min })) };
      x.stopped = x.unavailable = false;
      return render();
    }
    if (action === 'add-condition' || action.startsWith('remove-')) {
      const rows = x.criteria.rows;
      if (action === 'add-condition' && rows.length < 3) {
        const labels = CubeSim.available(x);
        const keys = x.slot === '무기' ? ['ignore','boss','atkPct','magicPct'] : ['allPct','STRPct','hp'];
        const key = keys.find(k => labels[k] && !rows.some(r => r.key === k)) || rows[0].key;
        rows.push({ key, min: key === 'ignore' ? 15 : key === 'boss' ? 20 : 6 });
      } else if (rows.length > 1) rows.splice(Number(action.slice(7)), 1);
      x.stopped = x.unavailable = false;
      return render();
    }
    if (action === 'edit') return openWeapon(s.job);
    if (action === 'compare') {
      comparison = comparison ? null : profile.comparison();
      result();
      panel.querySelector('[data-do="compare"]').focus({ preventScroll: true });
      return;
    }
    if (action.startsWith('preset-')) {
      Workshop.switchItem(x, action.slice(7));
      render();
      panel.querySelector('[data-do="' + action + '"]').focus({ preventScroll: true });
      return;
    }
    if (action.startsWith('goal-')) {
      const key = action.slice(5);
      x.goal = x.goal === key ? '' : key;
      x.stopped = false;
      render();
      panel.querySelector('[data-choose="goal"]').focus();
      return;
    }
    if (action === 'retry') return updateSession({ ...x, history: [], destroyed: false });
    if (action === 'reset') {
      comparison = null;
      const next = Workshop.start(mode, s, x.startGrade, lastItem.get(mode));
      if (mode === 'ability') Object.assign(next, { price: x.price, honorPrice: x.honorPrice, targetGrade: x.targetGrade });
      return updateSession(next);
    }
    if (action === 'apply') {
      if (mode === 'cube' && (x.slot !== '무기' || x.level !== s.level)) return;
      let patch;
      if (mode === 'scroll') {
        if (!S.compatible(x, s) || x.destroyed || !x.history.length) return;
        const { weapon, weaponStat } = S.summary(x);
        patch = { weapon, weaponStat };
      } else patch = x.pick.patch;
      return openWeapon(s.job, patch);
    }
    if (action.startsWith('pick')) {
      x.pick = x.records.find((r) => r.no === Number(action.slice(4)));
      result();
      panel.querySelector('.wsRoll').scrollIntoView({ block: 'nearest' });
      return;
    }
    if (mode === 'scroll') return castScroll(action === 'all');
    if (action === 'promote') {
      Workshop.promote(x);
      render();
      panel.querySelector('.wsRoll').scrollIntoView({ block: 'nearest' });
      return;
    }
    Workshop.run(x, Number(action));
    render();
    panel.querySelector('[data-do="' + action + '"]')?.focus({ preventScroll: true });
  }
  function input(el, ev) {
    const { num: key, choose, tick } = el.dataset;
    const v = el.value;
    if (key) {
      if (key.startsWith('min-')) {
        if (el.validity.valid) x.criteria.rows[Number(key.slice(4))].min = el.valueAsNumber;
        x.stopped = x.unavailable = false;
        result();
        return;
      }
      if (key === 'price' || key === 'appraisal' || key === 'honorPrice') {
        editPrice(el, ev);
        result();
        return;
      }
      if (el.validity.valid) {
        if (key === 'level') {
          Workshop.setLevel(x, el.valueAsNumber, beforeLevel);
          const form = panel.querySelector('.wsForm');
          form.querySelector('[data-choose="cube"]').parentElement.outerHTML = cubeOptions();
          form.querySelector('[data-choose="goal"]').parentElement.outerHTML = goalOptions();
          form.querySelector('[data-num="price"]').value = x.price ? fmt(x.price) : '';
          form.querySelector('.wsFeeNote').hidden = x.level > 70 && x.level <= 120;
          form.querySelector('.wsTarget').outerHTML = targetEditor();
          if (x.appraisal === null) form.querySelector('[data-num="appraisal"]').value = fmt(Workshop.appraisal(x.level));
        } else x[key] = el.valueAsNumber;
      }
      result();
      return;
    }
    if (choose === 'attackName' || choose === 'statName') {
      if (!x.history.length) x[choose] = v;
      return render();
    }
    if (choose === 'slot' || choose === 'weapon') {
      selectItem(v);
      panel.querySelector('[data-choose="' + choose + '"]').focus({ preventScroll: true });
      return;
    }
    if (choose === 'grade') {
      const next = Workshop.start(mode, s, v, x.slot);
      next.goal = x.goal;
      next.price = x.price;
      if (mode === 'ability') Object.assign(next, { honorPrice: x.honorPrice, targetGrade: x.targetGrade });
      if (mode === 'cube') Object.assign(next, { criteria: x.criteria, level: x.level, appraisal: x.appraisal, prices: x.prices, suspicious: x.suspicious });
      return updateSession(next);
    }
    if (choose === 'kind' || choose?.startsWith('option-')) {
      if (choose === 'kind') x.criteria.kind = v;
      else {
        const row = x.criteria.rows[Number(choose.slice(7))];
        row.key = v;
        const max = Math.max(...['N','R','E','U'].flatMap(g =>
          CubeSim.pool(x.level, g, x.suspicious, x.slot).filter(o => o.key === v).map(o => o.value)));
        if (max > 0) row.min = max;
      }
      x.stopped = x.unavailable = false;
    }
    if (choose === 'cube') Workshop.switchItem(x, v);
    if (choose === 'goal') {
      x.goal = v;
      x.stopped = false;
      x.unavailable = false;
    }
    if (choose === 'targetGrade') x.targetGrade = v;
    if (tick === 'fixed') {
      x[tick] = el.checked;
      if (x.locks.some(Boolean)) x.fixed = true;
    } else if (tick) x.locks[Number(tick)] = el.checked;
    render();
    if (choose || tick)
      panel
        .querySelector(choose ? '[data-choose="' + choose + '"]' : '[data-tick="' + tick + '"]')
        ?.focus({ preventScroll: true });
  }
  return { open };
}
