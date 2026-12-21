// 공대 데이터는 서버에서, 개인 일정과 메소 기록은 기존 브라우저에서 관리합니다.
const RaidTeams = (() => {
  const main = $('partyPage'),
    body = $('partyBody'),
    modal = $('partyModal'),
    h = escapeHtml;
  const act = (id, text, cls = '', extra = '') =>
    `<button type="button" class="${cls}" data-party="${id}" ${extra}>${text}</button>`;
  const chip = (text, cls = '') => `<span class="gTag ${cls}">${h(text)}</span>`;
  const input = (label, key, value = '', placeholder = '', extra = '') =>
    `<label>${label}<input name="${key}" value="${h(value ?? '')}" placeholder="${h(placeholder)}" ${extra}></label>`;
  const sprite = (b) => Artwork.sprite(BOSSES[b].icon);
  const mine = () => state.members.find((m) => m.id === state.mine);
  const message = (msg) => {
    const el = modal.open ? $('gError') : $('partyError');
    el.textContent = msg;
    el.hidden = !msg;
  };
  let state = null,
    busy = false,
    team = '';
  const pages = ['personal', 'party', 'split', 'weapon', 'sim', 'dps'];
  const workshop = createWorkshop($('simPage'), CombatUI.workshopProfile, (job, patch) =>
    selectPage('weapon', { job, patch }),
  );
  function selectPage(page, options = {}) {
    for (const id of pages) {
      $(id + 'Tab').setAttribute('aria-pressed', id === page);
      $(id + 'Page').hidden = id !== page;
    }
    $('personalTools').hidden = page !== 'personal';
    const show = page === 'party';
    document.body.classList.toggle('inParty', show);
    if (page === 'sim') workshop.open(options.mode);
    else if (location.protocol !== 'file:')
      history.replaceState(null, '', location.pathname + (page === 'personal' ? '' : '?' + page + '=1'));
    if (page === 'split') Calculator.open();
    if (page === 'weapon' || page === 'dps') CombatUI.open(page, options);
    if (show) {
      if (!state) {
        body.innerHTML = '<p class="gLoading">공대 정보를 불러오는 중…</p>';
      }
      load(team ? 'view' : 'list');
    }
  }
  for (const page of pages) $(page + 'Tab').onclick = () => selectPage(page);
  const post = RaidAccess.party;
  async function load(action, payload = {}, success = '', quiet = false, registerAfter = false) {
    if (busy) return;
    busy = true;
    const args = { team, action, ...payload };
    const sending = modal.querySelector('button[type=submit]');
    if (sending) sending.disabled = true;
    const oldFocus = document.activeElement;
    const focusKey = oldFocus?.dataset.party;
    const focusId = oldFocus?.id;
    try {
      let next = await post(args);
      if (next.teams?.length && !next.team) next = await post({ action: 'view', team: next.teams[0].id });
      if (quiet && modal.open) return;
      const unchanged = JSON.stringify(state) === JSON.stringify(next);
      if (modal.open) modal.close();
      state = next;
      team = next.team || '';
      message('');
      if (!quiet || !unchanged) {
        draw();
        if (oldFocus && !oldFocus.isConnected) {
          const fresh = focusId
            ? $(focusId)
            : focusKey
              ? body.querySelector('[data-party="' + focusKey + '"]')
              : null;
          fresh?.focus({ preventScroll: true });
        }
      }
      if (success) notify(success);
      if (next.team && next.isLeader && ['create','setup'].includes(action)) {
        rememberCharacter();
        store();
        if (registerAfter) register();
      }
    } catch (e) {
      if (e.status === 403 || !state) {
        state = null;
        team = '';
        modal.close();
        body.innerHTML =
          '<section class="gPanel gFallback"><h2>공대를 열 수 없어요</h2><p>연결 상태와 공대 참여 여부를 확인해 주세요.</p>' +
          act('retry', '다시 불러오기') +
          '</section>';
      }
      message(
        e.status
          ? e.message
          : location.protocol === 'file:'
            ? '공대 기능은 사이트 또는 로컬 서버에서 이용하세요.'
            : '연결이 원활하지 않아요. 다시 시도해 주세요.',
      );
    } finally {
      if (sending) sending.disabled = false;
      busy = false;
    }
  }
  const stats = ['job', 'level', 'bossAtk', 'ignoreAtk'];
  const statNames = ['직업', '레벨', '보공스공', '방무스공'];
  const hasStats = (m) => !!m.note || stats.some((key) => m[key] != null);
  function statCard(m) {
    return `<div class="gMe">${stats.map((key, i) => `<div>${statNames[i]}<b>${h(m[key] || '미등록')}</b></div>`).join('')}${m.note ? '<div class="gNote">특이사항<b>' + h(m.note) + '</b></div>' : ''}</div>`;
  }
  function accessNote() {
    const change = state.signedIn
      ? act('mode', state.guest ? '계정 공대 보기' : '비회원 공대 보기')
      : '';
    const tip = state.guest
      ? '비회원 공대는 이 브라우저에서만 열려요. 사이트 데이터를 지우면 다시 열 수 없어요.'
      : '로그인한 계정의 공대입니다.';
    return '<div class="gRow gAccess"><span>' + tip + '</span>' + change + '</div>';
  }
  function landing() {
    return `<div class="gLanding">
      <div class="gWelcome">
        <div class="gPartyLine" aria-hidden="true">${['mage', 'warrior', 'archer', 'thief', 'pirate'].map(Artwork.picture).join('')}</div>
        <h2>공대원 스펙 관리</h2>
        <p>공대장이 스펙을 관리하고 공대원은 본인 스펙만 확인해요.</p>
        <div class="gButtons">${act('create', icon('add') + '공대 만들기', 'primary')}${act('join', '코드로 참여')}</div>
        ${accessNote()}
      </div>
      <aside class="gPanel gExample" aria-label="공대원 스펙 예시">
        <div class="gRow"><h3>${Artwork.gear('팔라딘')}별빛기사</h3>${chip('스펙 예시')}</div>
        ${statCard({ job: '팔라딘', level: 185, bossAtk: '135,000', ignoreAtk: '112,000' })}
      </aside>
    </div>`;
  }
  function leaderTable(members) {
    return `<div class="gTable">
      <div class="gTR gTH"><span>닉네임</span>${statNames.map((s) => '<span>' + s + '</span>').join('')}<span>참여 상태</span><span>관리</span></div>
      ${members
        .map(
          (m) => `<div class="gTR">
        <b>${h(m.nick)}${m.id === state.mine ? ' · 나' : ''}${m.note ? '<small class="gNote">' + h(m.note) + '</small>' : ''}</b>
        ${stats.map((key, i) => `<span data-label="${statNames[i]}">${h(m[key] || '–')}</span>`).join('')}
        <div>${m.ticket ? chip('초대 대기') : chip('연결됨', 'good')}</div>
        <div class="gButtons">
          ${m.ticket ? act('ticket:' + m.id, '코드', '', 'aria-label="' + h(m.nick) + ' 전용 코드"') : ''}
          ${act('edit:' + m.id, '수정', '', 'aria-label="' + h(m.nick) + ' 스펙 수정"')}
          ${
            m.id !== state.mine
              ? act('remove:' + m.id, '삭제', 'gDanger', 'aria-label="' + h(m.nick) + ' 공대원 삭제"')
              : hasStats(m)
                ? act('clearStats:' + m.id, '스펙 삭제', 'gDanger')
                : ''
          }
        </div>
      </div>`,
        )
        .join('')}
    </div>`;
  }
  function draw() {
    if (!state.team) {
      body.innerHTML = landing();
      return;
    }
    const { teams, members, isLeader: lead } = state;
    body.innerHTML = `<div class="gRow gHead">
      <div class="gButtons">${Artwork.picture('yeti')}<select id="gChoose" aria-label="공대 선택">${options(
        teams.map((t) => t.id),
        teams.map((t) => t.title),
      )}</select>${chip(lead ? '공대장' : '공대원', lead ? 'gold' : '')}</div>
      <div class="gButtons">${act('join', '코드로 참여')}${act('create', icon('add') + '공대 만들기')}${lead ? act('setup', '공대 설정') : act('leave', '공대 탈퇴')}</div>
    </div>
    <div class="gSchedule gRow">
      <div><strong>${state.group.plan ? sprite(state.group.plan.boss) + h(bossLabel(state.group.plan.boss)) : '보스 미지정'}</strong>
      <span>${state.group.plan?.slot ? '매주 ' + DAYS[state.group.plan.slot.day] + '요일 · ' + Presets.title(state.group.plan.slot) : '비고정 일정'}</span>
      <small>${h([mine().characterType, mine().nick, mine().job].filter(Boolean).join(' · '))}</small></div>
      ${act('register', icon('add') + '내 시간표에 등록')}
    </div>
    <section class="gPanel gRoster">
      ${
        lead
          ? `<div class="gRow"><h2>공대원 스펙 <span>${members.length}명</span></h2><div class="gButtons">${act('invite', '공대원 초대')}${act('add', icon('add') + '공대원 추가', 'primary')}</div></div>
      ${leaderTable(members)}`
          : `<div class="gRow"><h2>내 스펙</h2>${chip(mine().nick, 'good')}</div>${statCard(mine())}`
      }
    </section>
    <div class="gFooter gRow"><span>${lead ? '스펙 수정은 공대장만 가능해요.' : '스펙 수정은 공대장에게 요청하세요.'}</span>${act('refresh', '새로고침')}</div>${accessNote()}`;
    $('gChoose').value = team;
    $('gChoose').onchange = (e) => load('view', { team: e.target.value });
  }

  function show(title, markup, submit, onSave, extra = '', danger = false) {
    modal.innerHTML = `<div class="dialogHead"><h2 id="partyModalTitle">${h(title)}</h2>${act('close', icon('close'), 'close', 'aria-label="닫기"')}</div>
 <form id="gForm">${markup}<p id="gError" role="alert" hidden></p><div class="gSubmit">${extra}${submit ? '<button type="submit" class="' + (danger ? 'gDanger' : 'primary') + '">' + submit + '</button>' : ''}</div></form>`;
    $('gForm').onsubmit = (ev) => {
      ev.preventDefault();
      if (onSave && !busy) onSave(Object.fromEntries(new FormData(ev.target)));
    };
    if (!modal.open) modal.showModal();
  }
  const nickField = (nick = '', required = true) =>
    input('닉네임', 'nick', nick, '게임 내 캐릭터 이름', 'maxlength="20" ' + (required ? 'required' : ''));
  function groupForm(edit) {
    const profile = edit ? mine() : null;
    const plan = edit ? state.group.plan : null;
    const fixed = plan?.slot;
    const hours = Array.from({length:24}, (_,i) => S.pad(i+1));
    const minutes = Array.from({length:60}, (_,i) => S.pad(i));
    const clock = (key, label) => `<div role="group" aria-label="${label}"><span>${label}</span>
      <div class="timeParts"><select id="${key}H" aria-label="공대 ${label} 시">${options(hours)}</select>
      <span>:</span><select id="${key}M" aria-label="공대 ${label} 분">${options(minutes)}</select></div></div>`;
    const characters = db.raidCharacters || [];
    show(
      edit ? '공대 설정' : '공대 만들기',
      input('공대 이름', 'title', edit ? state.group.title : '', '예) 파라다이스 2공대', 'maxlength="32" required') +
      (characters.length && !edit ? `<label>저장한 캐릭터<select id="gSavedCharacter"><option value="">직접 입력</option>${options(
        characters.map((_,i) => i), characters.map(c => [c.type, c.nick, c.job].filter(Boolean).join(' · ')))}</select></label>` : '') +
      `<div class="pair"><label>캐릭터 구분<select name="characterType" id="gType">${options(['본캐','배럭'])}</select></label>
        ${nickField(profile?.nick)}</div>
      <div class="pair"><label>내 직업<select id="gMyJob" name="job"><option value="">미등록</option>${jobOptions()}</select></label>
        <label>공대 보스<select id="gBoss" name="boss"><option value="">나중에 선택</option>${options(Object.keys(BOSSES),Object.keys(BOSSES).map(bossLabel))}</select></label></div>
      <label>일정 유형<select id="gMode">${options(['free','fixed'],['비고정 · 매번 직접 지정','고정 · 매주 같은 시간'])}</select></label>
      <div id="gFixed" hidden>
        <label>고정 요일<select id="gDay">${options(DAYS.map((_, i) => i),DAYS.map(d=>d+'요일'))}</select></label>
        <div class="pair clocks">${clock('gStart','시작')}${clock('gEnd','종료')}</div>
        <label class="endOption"><input type="checkbox" id="gNoEnd">종료 시간 미정</label>
      </div>
      <label class="endOption"><input type="checkbox" id="gRegister">저장 후 내 시간표에 등록하기</label>
      ${edit ? '<p>기존 개인 일정은 변경되지 않아요.</p>' : ''}`,
      edit ? '설정 저장' : '공대 만들기',
      (v) => {
        let slot = null;
        if ($('gMode').value === 'fixed') {
          const start = readClock('gStart');
          const times = $('gNoEnd').checked ? {start, end:null} : Presets.range(start,readClock('gEnd'));
          if (!times) return message('시작과 종료 시각을 다르게 선택하세요.');
          slot = {day:Number($('gDay').value), ...times};
        }
        const plan = v.boss ? {boss:v.boss,slot} : null;
        load(edit ? 'setup' : 'create', {...v,plan}, edit ? '공대 설정을 저장했어요.' : '공대를 만들었어요.', false, $('gRegister').checked);
      },
      edit ? act('deleteParty', '공대 삭제', 'gDanger') : '',
    );
    $('gType').value = profile?.characterType || '본캐';
    $('gMyJob').value = edit ? profile?.job || '' : myJobs().length ? preferredJob() : '';
    $('gBoss').value = plan?.boss || '';
    $('gMode').value = fixed ? 'fixed' : 'free';
    $('gDay').value = fixed?.day ?? S.weekday(Date.now());
    const times = fixed || Presets.defaultTime(db);
    setClock('gStart',times.start);
    setClock('gEnd',times.end ?? Presets.hourAfter(times.start));
    $('gNoEnd').checked = times.end === null;
    const update = () => {
      const show = $('gMode').value === 'fixed';
      $('gFixed').hidden = !show;
      $('gBoss').required = show || $('gRegister').checked;
      $('gEndH').disabled = $('gEndM').disabled = $('gNoEnd').checked;
    };
    $('gMode').onchange = $('gNoEnd').onchange = $('gRegister').onchange = update;
    $('gStartH').onchange = $('gStartM').onchange = () => setClock('gEnd',Presets.hourAfter(readClock('gStart')));
    if ($('gSavedCharacter')) $('gSavedCharacter').onchange = (ev) => {
      const c = characters[ev.target.value];
      $('gType').value = c?.type || '본캐';
      $('gMyJob').value = c?.job || '';
      $('gForm').elements.nick.value = c?.nick || '';
    };
    update();
  }
  function rememberCharacter() {
    const { nick, job, characterType: type } = mine();
    db.raidCharacters = [{nick,job,type}, ...(db.raidCharacters || []).filter(c=>c.nick !== nick)].slice(0, 30);
  }

  // 개인 일정은 선택한 범위로 저장하고, 공대에는 보스와 매주 고정 시간만 보낸다.
  async function fromSchedule(row, scope, done) {
    if (busy) return partyHint('공대 정보를 불러오는 중이에요. 잠시 후 다시 시도해 주세요.');
    const heading = '공대에 반영';
    show(heading, '<p>공대 목록을 불러오는 중…</p>');
    const pending = $('gForm');
    let teams;
    try {
      const result = await post({ action:'list', forSchedule:true });
      if (!Array.isArray(result.teams)) throw Error();
      teams = result.teams;
    } catch {
      if (modal.open && $('gForm') === pending)
        show(heading, '<p>공대 목록을 불러오지 못했어요. 연결을 확인해 주세요.</p>', null, null, act('close','돌아가기'));
      return;
    }
    if (!modal.open || $('gForm') !== pending) return;
    const { boss, day, start, end, job } = row;
    const plan = { boss, slot:{day,start,end} };
    const describe = p => p ? bossLabel(p.boss) + ' · ' +
      (p.slot ? '매주 ' + DAYS[p.slot.day] + '요일 ' + Presets.title(p.slot) : '비고정') : '미지정';
    const characters = (db.raidCharacters || []).filter(c => c.job === job);
    const linked = teams.find(t => t.id === row.party?.id);
    show(heading,
      '<label>반영할 공대<select id="gDestination">' +
      options([...teams.map(t=>t.id),''],[...teams.map(t=>t.title),'새 공대 만들기']) + '</select></label>' +
      '<p id="gPlanSummary"><span id="gPlanPrevious"></span><strong>반영 후 · ' + h(describe(plan)) + '</strong></p>' +
      '<div id="gNewParty">' +
        input('공대 이름','title','', '예) 파라다이스 2공대', 'maxlength="32" required') +
        (characters.length ? '<label>저장한 ' + h(job) + '<select id="gScheduleCharacter">' +
          options(['',...characters.map((_,i)=>i)],['직접 입력',...characters.map(c=>c.nick)]) + '</select></label>' : '') +
        '<div class="pair"><label>' + h(job) + ' 캐릭터<select name="characterType">' +
        options(['본캐','배럭']) + '</select></label>' + nickField() + '</div></div>' +
      '<p>내 시간표 · ' + h(scope) + (row.party ? ' <span id="gRelink"></span>' : '') + '</p>',
      '저장하고 반영', async values => {
        const target = selected();
        if (target && duplicateParty(row, target.id))
          return message('이 공대의 같은 보스 일정이 해당 시각에 이미 있어요.');
        busy = true;
        const submit = modal.querySelector('button[type=submit]');
        submit.disabled = picker.disabled = true;
        modal.oncancel = e => e.preventDefault();
        try {
          const next = await post(target
            ? { action:'setPlan', team:target.id, previous:target.plan, plan }
            : { action:'create', ...values, job, plan });
          if (!next.team || !next.isLeader) throw Error();
          state = next;
          team = next.team;
          if (!target) rememberCharacter();
          modal.close();
          done(next);
          draw();
        } catch (e) {
          message(e.status ? e.message : '공대에 반영하지 못했어요. 공대 목록을 다시 확인해 주세요.');
        } finally {
          modal.oncancel = null;
          submit.disabled = picker.disabled = busy = false;
        }
      }, act('close','취소'));
    const picker = $('gDestination');
    const selected = () => teams.find(t => t.id === picker.value);
    picker.value = linked?.id || '';
    picker.onchange = () => {
      const target = selected();
      message('');
      $('gNewParty').hidden = !!target;
      for (const el of $('gNewParty').querySelectorAll('input,select')) el.disabled = !!target;
      $('gPlanPrevious').textContent = target ? '기존 · ' + describe(target.plan) : '';
      if (row.party) $('gRelink').textContent = target?.id === row.party.id ? '' : '· 기존 공대 연결 변경';
      modal.querySelector('button[type=submit]').textContent = target ? '저장하고 반영' : '저장하고 공대 만들기';
    };
    picker.onchange();
    if ($('gScheduleCharacter')) $('gScheduleCharacter').onchange = e => {
      const c = characters[e.target.value];
      $('gForm').elements.nick.value = c?.nick || '';
      $('gForm').elements.characterType.value = c?.type || '본캐';
    };
    picker.focus();
  }
  function register() {
    selectPage('personal');
    openEditor(null, null, mine().job || '', state);
  }
  function profileForm(m) {
    const edit = !!m;
    show(
      edit ? '공대원 정보 수정' : '공대원 추가',
      nickField(m?.nick) +
        `<div class="pair"><label>직업<select id="gJob" name="job"><option value="">미등록</option>${jobOptions()}</select></label>
 ${input('레벨', 'level', m?.level, '예) 180', 'type="number" min="1" max="999"')}</div>
 <div class="pair">${input('보공스공', 'bossAtk', m?.bossAtk, '예) 125,000', 'maxlength="24"')}${input('방무스공', 'ignoreAtk', m?.ignoreAtk, '예) 11.2만', 'maxlength="24"')}</div>` +
        input('특이사항 (선택)', 'note', m?.note, '몸캐, 보핑 아란, 한손검 히어로 등', 'maxlength="80"') +
        '<p>공대장과 본인만 볼 수 있어요.</p>',
      edit ? '저장' : '명단에 추가',
      (v) =>
        load(
          edit ? 'edit' : 'add',
          { ...v, member: m?.id, level: v.level ? Number(v.level) : null },
          edit ? '공대원 정보를 저장했어요.' : '명단에 추가했어요. 전용 코드를 전달해 주세요.',
        ),
      (edit && hasStats(m) ? act('clearStats:' + m.id, '스펙만 삭제', 'gDanger') : '') +
        (edit && m.id !== state.mine ? act('remove:' + m.id, '공대원 삭제', 'gDanger') : ''),
    );
    $('gJob').value = m?.job || '';
  }
  function codeForm(m) {
    const code = m ? m.ticket : state.group.code;
    show(
      m ? m.nick + ' 전용 초대' : '공대원 초대',
      `<p>${m ? '처음 사용한 사람과 스펙이 연결되는 일회용 코드예요. 본인에게만 보내세요.' : '새 공대원에게 보내세요. 명단에 이미 있다면 개인 전용 코드를 보내세요.'}</p>
 <label>${m ? '개인 전용 코드' : '공대 초대 코드'}<input id="gCode" value="${h(code)}" readonly></label><p>공대 탭에서 ‘코드로 참여’에 입력하세요.</p>`,
      null,
      null,
      (m ? '' : act('rotate', '코드 변경')) + act('copy', '코드 복사', 'primary'),
    );
  }
  const ask = (title, desc, submit, fn, danger = false) =>
    show(title, '<p>' + h(desc) + '</p>', submit, fn, act('close', '취소'), danger);
  async function handle(event) {
    const b = event.target.closest('[data-party]');
    if (!b || busy) return;
    const [action, id] = b.dataset.party.split(':');
    const m = state?.members?.find((x) => x.id === id);
    switch (action) {
      case 'close':
        modal.close();
        break;
      case 'mode':
        RaidAccess.switchMode(!state.guest);
        state = null;
        team = '';
        body.innerHTML = '<p class="gLoading">공대를 불러오는 중…</p>';
        load('list');
        break;
      case 'retry':
        load('list');
        break;
      case 'refresh':
        load('view', {}, '공대 정보를 새로 불러왔어요.');
        break;
      case 'register':
        register();
        break;
      case 'create':
        groupForm(false);
        break;
      case 'setup':
        groupForm(true);
        break;
      case 'deleteParty': {
        if (!state?.isLeader) break;
        const title = state.group.title,
          count = state.members.length;
        show(
          '공대를 삭제할까요?',
          '<p><strong>‘' +
            h(title) +
            '’</strong> 공대와 공대장 포함 ' +
            count +
            '명의 명단, 스펙, 모든 초대 코드가 사라져요. 삭제 후에는 복구할 수 없어요.</p>' +
            '<p>다른 공대와 각자의 시간표, 보상 기록은 유지됩니다.</p>' +
            input(
              '확인을 위해 공대 이름을 입력하세요',
              'title',
              '',
              title,
              'maxlength="32" required autocomplete="off"',
            ),
          '공대 영구 삭제',
          (v) => {
            if (v.title.trim() !== title) return message('현재 공대 이름을 정확히 입력해 주세요.');
            load('deleteParty', { title, count }, '공대를 삭제했어요.');
          },
          act('close', '취소'),
          true,
        );
        break;
      }
      case 'join':
        show(
          '코드로 참여',
          input(
            '초대 코드',
            'code',
            '',
            '공대장에게 받은 코드',
            'maxlength="32" required autocomplete="off"',
          ) +
            nickField('', false) +
            '<p>개인 전용 코드는 닉네임 없이 참여할 수 있어요.</p>',
          '공대 참여',
          (v) => load('join', v, '공대에 참여했어요.'),
        );
        break;
      case 'invite':
      case 'ticket':
        codeForm(m);
        break;
      case 'copy':
        try {
          await navigator.clipboard.writeText($('gCode').value);
          b.textContent = '복사 완료';
        } catch {
          $('gCode').select();
          message('선택된 코드를 복사해 주세요.');
        }
        break;
      case 'rotate':
        ask('초대 코드 변경', '기존 공대 초대 코드가 만료돼요. 개인 전용 코드는 유지됩니다.', '변경', () =>
          load('rotate', {}, '공대 초대 코드를 변경했어요.'),
        );
        break;
      case 'add':
      case 'edit':
        profileForm(m);
        break;
      case 'clearStats':
        if (!m || !hasStats(m)) break;
        ask(
          '스펙만 삭제할까요?',
          m.nick +
            ' 님의 직업, 레벨, 보공스공, 방무스공, 특이사항을 지워요. 닉네임과 계정 연결, 초대 코드는 그대로 유지돼요.',
          '스펙 삭제',
          () => load('clearStats', { member: id }, '스펙을 삭제했어요.'),
          true,
        );
        break;
      case 'remove':
        if (!m || m.id === state.mine) break;
        show(
          '공대원 삭제',
          '<p>‘' +
            h(state.group.title) +
            '’ 명단에서 ' +
            h(m.nick) +
            ' 님과 저장한 스펙을 삭제해요. 해당 공대원의 접근 권한과 전용 코드가 사라지고 공용 초대 코드가 바뀝니다. 개인 시간표와 보상 기록은 유지돼요.</p>',
          '공대원 삭제',
          () => load('remove', { member: id }, '공대원을 삭제했어요. 공용 초대 코드가 변경됐어요.'),
          act('close', '취소') + (hasStats(m) ? act('clearStats:' + m.id, '스펙만 삭제…') : ''),
          true,
        );
        break;
      case 'leave':
        ask(
          '공대 탈퇴',
          '내 공대원 정보가 삭제됩니다. 내 시간표는 그대로 유지돼요.',
          '탈퇴',
          () => load('leave', {}, '공대에서 탈퇴했어요.'),
          true,
        );
        break;
    }
  }
  body.addEventListener('click', handle);
  modal.addEventListener('click', handle);
  const query = new URLSearchParams(location.search);
  const openPage = pages.find((id) => query.has(id));
  // 예전 ?cube=1, ?weapon=1&sim=... 링크도 독립 시뮬 화면으로 연결한다.
  const simulation = Workshop.route(query);
  if (simulation) selectPage('sim', simulation);
  else if (openPage) selectPage(openPage);
  function refresh() {
    if (!document.hidden && !main.hidden && !modal.open && state?.team && !busy) load('view', {}, '', true);
  }
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', refresh);
  return { post, fromSchedule };
})();
