// 공대 데이터는 서버에서, 개인 일정과 메소 기록은 기존 브라우저에서 관리합니다.
(() => {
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
  const pages = ['personal', 'party', 'split', 'weapon', 'dps'];
  function selectPage(page) {
    for (const id of pages) {
      $(id + 'Tab').setAttribute('aria-pressed', id === page);
      $(id + 'Page').hidden = id !== page;
    }
    $('personalTools').hidden = page !== 'personal';
    const show = page === 'party';
    document.body.classList.toggle('inParty', show);
    if (location.protocol !== 'file:')
      history.replaceState(null, '', location.pathname + (page === 'personal' ? '' : '?' + page + '=1'));
    if (page === 'split') Calculator.open();
    if (page === 'weapon' || page === 'dps') CombatUI.open(page);
    if (show) {
      if (!state) {
        body.innerHTML = '<p class="gLoading">공대 정보를 불러오는 중…</p>';
      }
      load(team ? 'view' : 'list');
    }
  }
  for (const page of pages) $(page + 'Tab').onclick = () => selectPage(page);
  const post = RaidAccess.party;
  async function load(action, payload = {}, success = '', quiet = false) {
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
  const hasStats = (m) => stats.some((key) => m[key] != null);
  function statCard(m) {
    return `<div class="gMe">${stats.map((key, i) => `<div>${statNames[i]}<b>${h(m[key] || '미등록')}</b></div>`).join('')}</div>`;
  }
  function accessNote() {
    const change = state.signedIn
      ? act('mode', state.guest ? '계정 공대 보기' : '이 브라우저의 비회원 공대 보기')
      : '';
    const tip = state.guest
      ? '비회원 공대는 이 브라우저에서 다시 열 수 있어요. 사이트 데이터를 지우면 접근 권한을 잃어요.'
      : '로그인한 계정의 공대입니다.';
    return '<div class="gRow gAccess"><span>' + tip + '</span>' + change + '</div>';
  }
  function landing() {
    return `<div class="gLanding">
      <div class="gWelcome">
        <div class="gBossLine">${['핑크빈', '두꺼비', '요괴', '반레온'].map(sprite).join('')}</div>
        <h2>공대원 스펙 관리</h2>
        <p>공대장은 전체 명단에서 캐릭터 정보를 관리하고, 공대원은 내 스펙만 확인할 수 있어요.</p>
        <div class="gButtons">${act('create', icon('add') + '공대 만들기', 'primary')}${act('join', '코드로 참여')}</div>
        ${accessNote()}
      </div>
      <aside class="gPanel gExample" aria-label="공대원 스펙 예시">
        <div class="gRow"><h3>${icon('user')}별빛기사</h3>${chip('스펙 예시')}</div>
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
        <b>${h(m.nick)}${m.id === state.mine ? ' · 나' : ''}</b>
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
      <div class="gButtons">${icon('party')}<select id="gChoose" aria-label="공대 선택">${options(
        teams.map((t) => t.id),
        teams.map((t) => t.title),
      )}</select>${chip(lead ? '공대장' : '공대원', lead ? 'gold' : '')}</div>
      <div class="gButtons">${act('join', '코드로 참여')}${act('create', icon('add') + '공대 만들기')}${lead ? act('setup', '공대 설정') : act('leave', '공대 탈퇴')}</div>
    </div>
    <section class="gPanel gRoster">
      ${
        lead
          ? `<div class="gRow"><h2>공대원 스펙 <span>${members.length}명</span></h2><div class="gButtons">${act('invite', '공대원 초대')}${act('add', icon('add') + '공대원 추가', 'primary')}</div></div>
      <p>직접 추가한 공대원에게는 명단의 ‘코드’에서 전용 코드를 전달하세요.</p>${leaderTable(members)}`
          : `<div class="gRow"><h2>내 스펙</h2>${chip(mine().nick, 'good')}</div>${statCard(mine())}<p>등록된 정보를 변경하려면 공대장에게 요청하세요.</p>`
      }
    </section>
    <div class="gFooter gRow"><span>${lead ? '공대원은 자기 스펙만 볼 수 있어요.' : '내 스펙은 나와 공대장만 볼 수 있어요.'}</span>${act('refresh', '새로고침')}</div>${accessNote()}`;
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
    show(
      edit ? '공대 설정' : '공대 만들기',
      input('공대 이름', 'title', edit ? state.group.title : '', '예) 별빛 공대', 'maxlength="32" required') +
        (edit
          ? ''
          : nickField() +
            '<p>이 닉네임으로 공대장에 등록돼요. 공대원을 직접 추가하거나 초대 코드를 전달할 수 있어요.</p>'),
      edit ? '이름 저장' : '공대 만들기',
      (values) =>
        load(edit ? 'setup' : 'create', values, edit ? '공대 이름을 변경했어요.' : '공대를 만들었어요.'),
      edit ? act('deleteParty', '공대 삭제', 'gDanger') : '',
    );
  }
  function profileForm(m) {
    const edit = !!m;
    show(
      edit ? '공대원 정보 수정' : '공대원 추가',
      nickField(m?.nick) +
        `<div class="pair"><label>직업<select id="gJob" name="job"><option value="">미등록</option>${jobOptions()}</select></label>
 ${input('레벨', 'level', m?.level, '예) 180', 'type="number" min="1" max="999"')}</div>
 <div class="pair">${input('보공스공', 'bossAtk', m?.bossAtk, '예) 125,000', 'maxlength="24"')}${input('방무스공', 'ignoreAtk', m?.ignoreAtk, '예) 11.2만', 'maxlength="24"')}</div>` +
        '<p>공대장과 해당 공대원만 이 정보를 볼 수 있어요.' +
        (edit ? '' : ' 저장 후 명단에서 전용 코드를 전달하면 기존 정보와 연결됩니다.') +
        '</p>',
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
      `<p>${m ? '먼저 코드를 사용한 사람에게 이 공대원의 정보가 연결됩니다. 해당 공대원에게만 전달하세요. 한 번 사용하면 만료됩니다.' : '새 공대원에게만 이 코드를 전달하세요. 명단에 미리 등록한 사람은 해당 공대원의 전용 코드를 사용하세요.'}</p>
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
            '<p>명단에 미리 등록된 개인 전용 코드라면 닉네임을 비워두세요. 공용 코드로 참여할 때는 닉네임을 입력하세요.</p>',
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
            ' 님의 직업, 레벨, 보공스공, 방무스공을 지워요. 닉네임과 계정 연결, 초대 코드는 그대로 유지돼요.',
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
  if (openPage) selectPage(openPage);
  function refresh() {
    if (!document.hidden && !main.hidden && !modal.open && state?.team && !busy) load('view', {}, '', true);
  }
  setInterval(refresh, 30000);
  document.addEventListener('visibilitychange', refresh);
})();
