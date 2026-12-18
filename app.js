'use strict';
const S = Schedule;
const $ = (id) => document.getElementById(id);
const icon = (id) => '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>';
const escapeHtml = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const options = (values, labels = values) =>
  values
    .map((value, i) => '<option value="' + escapeHtml(value) + '">' + escapeHtml(labels[i]) + '</option>')
    .join('');
const dayText = (t) => S.md(t) + ' (' + DAYS[S.weekday(t)] + ')';
const storageKey = 'planet-raid.v1';
let expanded = false,
  currentAxis = null;
const jobOptions = (compact = false, included = JOBS) =>
  Object.entries(JOB_GROUPS)
    .map(([group, jobs]) => [group, jobs.filter((job) => included.includes(job))])
    .filter(([, jobs]) => jobs.length)
    .map(
      ([group, jobs]) =>
        '<optgroup label="' +
        group +
        '">' +
        options(jobs, compact ? jobs.map(jobName) : jobs) +
        '</optgroup>',
    )
    .join('');
function hasSchedules() {
  return (
    db.series.length > 0 || Object.values(db.changes).some((items) => Object.values(items).some(Boolean))
  );
}
function jobsInUse() {
  const jobs = new Set(
    [
      ...db.series,
      ...Object.values(db.changes).flatMap((items) => Object.values(items)),
      ...Object.values(db.rewards || {}),
    ]
      .filter(Boolean)
      .map((e) => e.job),
  );
  return JOBS.filter((job) => jobs.has(job));
}
function myJobs() {
  const selected = (db.myJobs || []).filter((job) => JOBS.includes(job));
  return selected.length ? selected : jobsInUse();
}
function preferredJob() {
  const jobs = myJobs();
  return jobs.includes(db.lastJob) ? db.lastJob : jobs[0] || JOBS[0];
}
function rosterOptions(extra) {
  const jobs = myJobs();
  if (extra && !jobs.includes(extra)) jobs.push(extra);
  return jobOptions(false, jobs.length ? jobs : JOBS);
}
function refreshFilter() {
  const old = $('jobFilter').value;
  const jobs = [...new Set([...myJobs(), ...jobsInUse()])];
  $('jobFilter').innerHTML = options([''], ['전체 직업']) + jobOptions(true, jobs);
  $('jobFilter').value = jobs.includes(old) ? old : '';
}
function showPicker(container, fresh = false) {
  const chosen = new Set(fresh ? [] : myJobs());
  const groups = Object.entries(JOB_GROUPS)
    .map(
      ([group, jobs]) =>
        '<section class="jobGroup"><h3>' +
        group +
        '<small>' +
        jobs.length +
        '</small></h3><div class="jobGrid">' +
        jobs
          .map(
            (job) =>
              '<button class="pick" data-job="' +
              job +
              '" aria-pressed="' +
              chosen.has(job) +
              '" title="' +
              job +
              '" aria-label="' +
              job +
              '">' +
              jobBadge(job) +
              jobName(job) +
              '</button>',
          )
          .join('') +
        '</div></section>',
    )
    .join('');
  container.innerHTML =
    '<div class="welcome">' +
    (fresh
      ? '<h2>어떤 직업으로 시작할까요?</h2><p>가입 없이 여러 직업을 선택하세요. 시간표는 이 브라우저에 저장돼요. <button type="button" class="startRestore">프리셋 가져오기</button></p>'
      : '') +
    groups +
    '</div>' +
    '<div class="pickActions"><span aria-live="polite"></span><button type="button" class="primary finishJobs">' +
    (fresh ? '일정 추가' : '선택 저장') +
    '</button></div>';
  if (fresh) container.querySelector('.startRestore').onclick = () => {
    $('openPresets').click();
    $('presetBackup').open = true;
  };
  const done = container.querySelector('.finishJobs');
  const update = () => {
    done.disabled = !chosen.size;
    container.querySelector('.pickActions span').textContent = chosen.size + '개 직업 선택';
  };
  container.querySelectorAll('[data-job]').forEach(
    (b) =>
      (b.onclick = () => {
        const job = b.dataset.job;
        if (chosen.has(job)) chosen.delete(job);
        else chosen.add(job);
        b.setAttribute('aria-pressed', chosen.has(job));
        update();
      }),
  );
  done.onclick = () => {
    if (!chosen.size) return;
    db.myJobs = [...chosen];
    store();
    if (!fresh) $('rosterBox').close();
    render();
    if (fresh) openEditor(null, null, db.myJobs[0]);
  };
  update();
}
const narrow = matchMedia('(max-width: 999px)');
const initial = () => ({
  series: RAID_SEED.map((e) => ({ ...e })),
  changes: {},
  done: {},
  rewards: {},
  timePresets: [],
  weekPresets: [],
  alarm: false,
  lead: 10,
  view: 'auto',
});
function read() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || initial();
  } catch {
    $('warning').hidden = false;
    return initial();
  }
}
let db = read();
let week = S.monday(Date.now()),
  actualWeek = week;
let editing = null,
  viewRows = [],
  nextRaid = null,
  currentDate = S.date(Date.now());
let toastTimer;
function store() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(db));
  } catch {
    $('warning').hidden = false;
  }
}
function notify(message, sticky = false) {
  const box = $('toast');
  box.querySelector('span').textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => (box.hidden = true), 3200);
}
function drawHero(now = Date.now()) {
  nextRaid = S.target(db, now);
  const event = nextRaid;
  $('remaining').hidden = !event;
  if (!event) {
    if (!hasSchedules() && !myJobs().length) {
      $('status').textContent = '메이플 플래닛';
      $('nextName').textContent = '나만의 보스 시간표';
      $('nextDate').textContent = '플레이하는 직업을 모두 선택하세요.';
      return;
    }
    $('status').textContent = '다음 레이드';
    $('nextName').textContent = '예정된 일정이 없어요';
    $('nextDate').textContent = '';
    return;
  }
  const b = BOSSES[event.boss];
  $('nextName').innerHTML =
    Artwork.sprite(b.icon) + b.short + '<span>' + escapeHtml(jobName(event.job)) + '</span>';
  $('nextDate').innerHTML =
    '<span>' + dayText(event.w + event.day * S.day) + '</span><span>' + Presets.title(event) + '</span>';
  const running = event.from <= now;
  $('status').textContent = running ? '진행 중인 레이드' : '다음 레이드';
  $('clockLabel').textContent = running ? '종료까지' : '시작까지';
  drawClock(now);
}
function drawClock(now) {
  if (!nextRaid) return;
  const diff = Math.max(0, Math.ceil(((now >= nextRaid.from ? nextRaid.to : nextRaid.from) - now) / 1000));
  const days = Math.floor(diff / 86400);
  $('clock').textContent =
    (days ? days + '일 ' : '') +
    [Math.floor(diff / 3600) % 24, Math.floor(diff / 60) % 60, diff % 60].map(S.pad).join(':');
}
function render(scrollToToday = false) {
  const fresh = !hasSchedules() && !myJobs().length && !db.weekPresets?.length && !db.timePresets?.length;
  refreshFilter();
  $('earnings').hidden = fresh;
  $('manageJobs').hidden = fresh;
  $('new').hidden = fresh;
  document.querySelector('.toolbar').hidden = fresh;
  document.querySelector('.summary').hidden = fresh;
  $('board').classList.toggle('onboard', fresh);
  if (fresh) {
    $('jobFilter').value = '';
    $('moveBar').hidden = true;
    week = S.monday(Date.now());
    viewRows = [];
    renderEarnings();
    showPicker($('board'), true);
    drawHero();
    return;
  }
  const job = $('jobFilter').value;
  viewRows = S.events(db, week).filter((e) => !job || e.job === job);
  renderEarnings();
  const count = viewRows.length,
    cleared = viewRows.filter((e) => e.done).length;
  const total = viewRows.reduce((n, e) => n + S.minutes(e), 0);
  const unknown = viewRows.filter((e) => e.end === null).length;
  $('range').textContent = S.md(week) + ' – ' + S.md(week + 6 * S.day);
  $('range').title = S.date(week) + ' ~ ' + S.date(week + 6 * S.day);
  $('summary').innerHTML =
    icon('cal') + ' 일정 <b>' + count + '개</b><i></i>' + icon('clock') + ' <b>' + S.duration(total) + '</b>' + (unknown ? ' · 종료 미정 ' + unknown + '개 제외' : '');
  $('clearCount').innerHTML =
    '클리어 <b>' +
    cleared +
    ' / ' +
    count +
    '</b><div class="progress"><span style="width:' +
    (100 * cleared) / (count || 1) +
    '%"></span></div>';
  const list = db.view === 'list' || (db.view === 'auto' && narrow.matches);
  $('moveBar').hidden = !count;
  $('expand').hidden = list;
  $('expand').textContent = expanded ? '빈 시간 접기' : '하루 전체 보기';
  $('moveHint').textContent = list
    ? '일정 왼쪽 손잡이를 끌어 요일을 옮기세요.'
    : '카드를 끌어 요일과 시간을 옮기세요.';
  $('listView').setAttribute('aria-pressed', list);
  $('gridView').setAttribute('aria-pressed', !list);
  const left = $('board').querySelector('.scroller')?.scrollLeft || 0;
  if (!count) {
    $('board').innerHTML =
      '<div class="empty">등록된 일정이 없어요.<button id="addEmpty">' +
      icon('add') +
      '일정 추가</button></div>';
    $('addEmpty').onclick = () => openEditor();
  } else if (list) renderList();
  else {
    renderWeek();
    const scroller = $('board').querySelector('.scroller');
    const today = scroller.querySelector('.todayCol');
    scroller.scrollLeft =
      scrollToToday && today ? today.offsetLeft - scroller.clientWidth / 2 + today.offsetWidth / 2 : left;
  }
  drawHero();
}
function dayHeader(i, list) {
  const at = week + i * S.day;
  const today = S.date(at) === S.date(Date.now());
  const label = list ? dayText(at) : DAYS[i] + ' <b>' + Number(S.date(at).slice(-2)) + '</b>';
  return (
    '<div class="' +
    (list ? 'listTitle' : 'dayHead') +
    (today ? ' todayCol' : i === 5 ? ' sat' : i === 6 ? ' sun' : '') +
    '">' +
    label +
    (today ? ' <small>오늘</small>' : '') +
    '</div>'
  );
}
function eventHtml(e, isList, style = '', size = '') {
  const b = BOSSES[e.boss];
  const income = db.rewards?.[Rewards.key(e.w, e.id)];
  const awardLabel = income ? Rewards.format(income.amount) + ' 메소 · 보상 수정' : '보상 기록';
  const label = escapeHtml(DAYS[e.day] + '요일 ' + Presets.title(e) + ' ' + e.job + ' ' + b.short + (e.party ? ' ' + e.party.title : ''));
  const memo = escapeHtml([e.party?.title, e.party?.nick, e.memo].filter(Boolean).join(' · '));
  return (
    '<div class="' +
    (isList ? 'listRaid' : 'raid') +
    (e.done ? ' done' : '') +
    (e.end === null ? ' noEnd' : '') +
    size +
    '" style="--tone:' +
    b.color +
    ';' +
    style +
    '">' +
    (isList
      ? '<button class="handle" data-handle="' +
        e.id +
        '" aria-label="' +
        label +
        ' 이동" title="끌어서 요일 이동"><svg viewBox="0 0 16 24" aria-hidden="true"><path d="M5 6h.1M11 6h.1M5 12h.1M11 12h.1M5 18h.1M11 18h.1" style="stroke-width:3"/></svg></button>'
      : '') +
    '<button class="event" data-edit="' +
    e.id +
    '" aria-label="' +
    label +
    ' 수정" title="' +
    label +
    (memo ? ' · ' + memo : '') +
    '">' +
    '<span class="name">' +
    Artwork.sprite(b.icon) +
    b.short +
    '</span>' +
    '<span class="time">' +
    e.start +
    (e.end === null ? ' 시작' : ' – ' + Presets.visible(e.end)) +
    '</span><span class="jobName">' +
    escapeHtml(jobName(e.job) + (!isList && e.party ? ' · ' + e.party.title : '')) +
    '</span>' +
    (memo && isList ? '<span class="memo">' + memo + '</span>' : '') +
    '</button>' +
    '<button type="button" class="rewardButton' +
    (income ? ' recorded' : '') +
    '" data-reward="' +
    e.id +
    '" aria-label="' +
    label +
    ' ' +
    awardLabel +
    '" title="' +
    awardLabel +
    '">' +
    icon('coin') +
    '</button>' +
    '<button class="tick" data-clear="' +
    e.id +
    '" aria-label="' +
    label +
    ' 클리어" aria-pressed="' +
    e.done +
    '" title="' +
    (e.done ? '클리어 취소' : '클리어 기록') +
    '"><span>' +
    icon('check') +
    '</span></button></div>'
  );
}
function renderList() {
  $('board').innerHTML = DAYS.map((d, i) => {
    const rows = viewRows.filter((e) => e.day === i);
    return !rows.length
      ? ''
      : '<div class="listDay" data-day="' +
          i +
          '">' +
          dayHeader(i, true) +
          '<div class="listRows">' +
          rows.map((e) => eventHtml(e, true)).join('') +
          '</div></div>';
  }).join('');
}
// 같은 요일에 겹치는 일정은 나란히 배치합니다. 종료 시각과 시작 시각이 같으면 겹치지 않습니다.
function lanes(rows, axis) {
  const ends = [];
  const events = rows.map((e) => {
    const y = axis.y(S.mins(e.start)),
      bottom = axis.y(S.visualEnd(e));
    let col = ends.findIndex((t) => t <= y + 0.001);
    if (col < 0) col = ends.length;
    const height = Math.max(34, bottom - y);
    ends[col] = y + height;
    return { e, y, col, height };
  });
  return { events, n: Math.max(1, ends.length) };
}
function renderWeek() {
  const axis = (currentAxis = S.axis(viewRows, expanded));
  const groups = DAYS.map((_, i) =>
    lanes(
      viewRows.filter((e) => e.day === i),
      axis,
    ),
  );
  const width = groups.reduce((n, g) => n + g.n * 138, 68);
  const cols = '68px ' + groups.map((g) => g.n + 'fr').join(' ');
  const height = Math.max(axis.height, ...groups.flatMap((g) => g.events.map((e) => e.y + e.height)));
  const marks = axis.slots.filter((s) => !s.gap).map((s) => ({ y: s.y, t: s.t }));
  marks.push({ y: axis.height, t: axis.end });
  const gapHtml = axis.slots
    .filter((s) => s.gap)
    .map((s) => '<div class="break" style="top:' + s.y + 'px;height:' + s.h + 'px"></div>')
    .join('');
  const lines = marks.map((s) => '<div class="line" style="top:' + s.y + 'px"></div>').join('') + gapHtml;
  const labels =
    marks
      .map((s) => '<div class="hour" style="top:' + s.y + 'px">' + Presets.visible(S.time(s.t)) + '</div>')
      .join('') +
    axis.slots
      .filter((s) => s.gap)
      .map(
        (s) =>
          '<div class="compact" style="top:' +
          s.y +
          'px;height:' +
          s.h +
          'px" title="' +
          S.time(s.t) +
          ' – ' +
          S.time(s.to) +
          ' 빈 시간 생략">•••</div>',
      )
      .join('');
  const columns = groups
    .map((group, i) => {
      const today = S.date(week + i * S.day) === S.date(Date.now());
      const cards = group.events
        .map(({ e, y, col, height }) => {
          const css =
            'top:' +
            (y + 2) +
            'px;height:' +
            (height - 4) +
            'px;left:calc(' +
            (col / group.n) * 100 +
            '% + 4px);width:calc(' +
            100 / group.n +
            '% - 8px)';
          return eventHtml(e, false, css, height < 52 ? ' short tiny' : height < 79 ? ' short' : '');
        })
        .join('');
      return (
        '<div class="dayColumn' +
        (today ? ' todayCol' : '') +
        '">' +
        dayHeader(i, false) +
        '<div class="track">' +
        lines +
        cards +
        '</div></div>'
      );
    })
    .join('');
  $('board').innerHTML =
    '<div class="scroller"><div class="week" style="--axis:' +
    height +
    'px;--min:' +
    width +
    'px;--cols:' +
    cols +
    '"><div class="rail"><div class="corner">KST</div><div class="axis">' +
    labels +
    '</div></div>' +
    columns +
    '</div></div>';
}
// 시간표에는 공대 ID와 표시용 이름, 내 캐릭터만 복사한다. 공대 편집·삭제와 독립적이다.
let editorParty = null, partyRequest = 0, partyLoading = false;
function partyHint(msg = '') {
  $('schedulePartyHint').textContent = msg || (editorParty
    ? [editorParty.characterType, editorParty.nick].filter(Boolean).join(' · ')
    : '');
}
function partyLink(source) {
  const member = source.members.find(m => m.id === source.mine);
  return {id:source.team,title:source.group.title,nick:member.nick,characterType:member.characterType || ''};
}
function applyParty(source) {
  const member = source.members.find(m => m.id === source.mine);
  const plan = source.group.plan;
  editorParty = partyLink(source);
  if (member.job) {
    $('job').innerHTML = rosterOptions(member.job);
    $('job').value = member.job;
  }
  if (plan?.boss) $('boss').value = plan.boss;
  if (plan?.slot) {
    $('day').value = plan.slot.day;
    fillTimes(plan.slot);
  }
  $('repeat').value = plan?.slot && !editing ? 'weekly' : 'once';
  partyHint();
}
function partyOptions(teams) {
  const selected = editorParty?.id || '';
  const list = [...teams];
  if (selected && !list.some(t => t.id === selected)) list.unshift({id:selected,title:editorParty.title});
  $('scheduleParty').innerHTML = options(['',...list.map(t=>t.id)],['직접 등록',...list.map(t=>t.title)]);
  $('scheduleParty').value = selected;
}
async function setupPartyPicker(event, initial) {
  const request = ++partyRequest;
  partyLoading = false;
  editorParty = event?.party || null;
  if (initial) applyParty(initial);
  else partyHint();
  partyOptions(initial?.teams || []);
  if (initial) return;
  try {
    const {teams} = await RaidTeams.post({action:'list'});
    if (partyRequest !== request || !$('editor').open) return;
    partyOptions(teams || []);
    if (editorParty && !teams?.some(t=>t.id===editorParty.id))
      partyHint('현재 명단에 없는 공대예요. 기존 개인 일정은 유지돼요.');
  } catch {
    if (partyRequest === request) partyHint('공대 목록을 불러오지 못했어요. 직접 등록하거나 기존 일정을 수정할 수 있어요.');
  }
}
$('scheduleParty').onchange = async (event) => {
  const request = ++partyRequest;
  const team = event.target.value;
  if (!team) {
    editorParty = null;
    partyLoading = false;
    $('repeat').value = 'once';
    partyHint();
    updateForm();
    return;
  }
  partyLoading = true;
  partyHint('공대 설정을 불러오는 중…');
  updateForm();
  try {
    const source = await RaidTeams.post({action:'view',team});
    if (partyRequest !== request || !$('editor').open) return;
    if (!source.team) throw Error('공대 참여 상태를 확인하세요.');
    applyParty(source);
  } catch {
    if (partyRequest !== request) return;
    $('scheduleParty').value = editorParty?.id || '';
    partyHint('공대를 불러오지 못해 이전 설정을 유지했어요.');
  } finally {
    if (partyRequest === request) {
      partyLoading = false;
      updateForm();
    }
  }
};
function openEditor(e, proposal = null, pickedJob = '', source = null) {
  editing = e || null;
  $('editTitle').textContent = proposal ? '일정 이동' : e ? '일정 수정' : '일정 추가';
  $('previousTime').hidden = !proposal;
  $('previousTime').textContent = proposal ? '기존 일정 · ' + DAYS[e.day] + '요일 ' + Presets.title(e) : '';
  $('save').textContent = proposal ? '이동 저장' : '저장';
  $('remove').hidden = !e || !!proposal;
  $('scheduleSplit').hidden = !e || !!proposal;
  $('scheduleSplit').disabled = false;
  const chosenJob = e?.job || pickedJob || $('jobFilter').value || preferredJob();
  $('job').innerHTML = rosterOptions(chosenJob);
  $('job').value = chosenJob;
  $('boss').value = e?.boss || Object.keys(BOSSES)[0];
  $('day').innerHTML = options(
    DAYS.map((_, i) => i),
    DAYS.map((d, i) => S.md(week + i * S.day) + ' ' + d + '요일'),
  );
  const slot = proposal || e;
  $('day').value = slot?.day ?? (week === S.monday(Date.now()) ? S.weekday(Date.now()) : 0);
  fillTimes(slot || Presets.defaultTime(db));
  refreshTimeSelect();
  $('memo').value = e?.memo || '';
  const series = e && db.series.some((s) => s.id === e.id);
  $('repeat').innerHTML = options(
    ['once', 'weekly'],
    ['선택한 주만', series ? '모든 주의 반복 일정' : '선택한 주부터 매주 반복'],
  );
  $('repeat').value = 'once';
  setupPartyPicker(e, source);
  updateForm();
  $('editor').showModal();
}
function fromForm() {
  const times = editorTimes();
  if (!times) return null;
  return {
    id: editing?.id,
    ...(editorParty ? {party:{...editorParty}} : {}),
    job: $('job').value,
    boss: $('boss').value,
    day: Number($('day').value),
    ...times,
    memo: $('memo').value.trim(),
  };
}
function updateForm() {
  const e = fromForm();
  $('save').disabled = $('scheduleToParty').disabled = !e || partyLoading;
  updateTimeTools(e);
  $('duration').textContent = e
    ? e.end === null ? '총 시간에서 제외' : (S.mins(e.end) >= 1440 ? '다음 날 ' + S.time(S.mins(e.end) % 1440) + ' 종료 · ' : '') +
      S.duration(S.mins(e.end) - S.mins(e.start))
    : '서로 다른 시작과 종료 시각을 선택해 주세요.';
  $('conflict').textContent = '';
  if (!e) return;
  const { from, to } = S.span(e, week);
  const matches = [-1, 0, 1]
    .flatMap((n) => S.events(db, week + n * S.week))
    .filter((x) => !(x.id === e.id && x.w === week) && S.overlaps({ from, to }, x));
  if (e.party && duplicateParty(e, e.party.id)) {
    $('save').disabled = true;
    $('conflict').textContent = '같은 공대와 보스가 이미 이 시각에 등록돼 있어요. 기존 일정을 수정해 주세요.';
    return;
  }
  if (S.events(db, week).some(x => x.id !== e.id && x.day === e.day && (e.end === null || x.end === null)))
    $('conflict').textContent = '종료 미정 일정은 시작 시각만 비교해요.';
  if (matches.length)
    $('conflict').textContent =
      ($('conflict').textContent ? $('conflict').textContent + ' ' : '') + '시간 겹침 · ' + matches.map((x) => x.job + ' ' + BOSSES[x.boss].short + ' ' + x.start).join(', ');
}
function duplicateParty(row, team) {
  const { from } = S.span(row, week);
  return [-1, 0, 1].some(n => S.events(db, week + n * S.week).some(x =>
    !(x.id === row.id && x.w === week) && x.party?.id === team && x.from === from && x.boss === row.boss));
}
$('scheduleToParty').onclick = () => {
  const row = fromForm();
  if (!row || partyLoading || !$('editForm').reportValidity()) return;
  RaidTeams.fromSchedule(row, $('repeat').selectedOptions[0].textContent, source => {
    ++partyRequest;
    editorParty = partyLink(source);
    updateForm();
    commit(false, '일정을 저장하고 ' + source.group.title + '에 반영했어요.');
  });
};
function commit(remove = false, success = '') {
  const row = fromForm();
  if (!remove && (!row || $('save').disabled)) return;
  const id = editing?.id || crypto.randomUUID();
  if (!remove) {
    db.lastJob = row.job;
    if (row.party && db.myJobs?.length && !db.myJobs.includes(row.job)) db.myJobs.push(row.job);
  }
  const key = S.date(week);
  const every = $('repeat').value === 'weekly';
  const original = db.series.find((e) => e.id === id);
  if (every) {
    db.series = db.series.filter((e) => e.id !== id);
    if (!remove) db.series.push({ ...row, id, since: original ? original.since : key });
    // 다른 주에 이미 지정한 예외는 유지합니다. 전체 삭제 때만 함께 지웁니다.
    for (const k of Object.keys(db.changes)) if (remove || k === key) delete db.changes[k][id];
    if (remove) for (const k of Object.keys(db.done)) if (k.endsWith('/' + id)) delete db.done[k];
  } else {
    db.changes[key] ??= {};
    db.changes[key][id] = remove ? null : { ...row, id };
  }
  if (remove || editing?.from !== S.span(row, week).from) delete db.done[key + '/' + id];
  if (!remove && $('jobFilter').value && $('jobFilter').value !== row.job) $('jobFilter').value = '';
  $('editor').close();
  store();
  render();
  notify(success || (remove ? '일정을 삭제했어요.' : '일정을 저장했어요.'));
}
function calendarRows() {
  const filter = $('jobFilter').value;
  return Array.from({ length: Number($('weeks').value) }, (_, i) => S.events(db, week + i * S.week))
    .flat()
    .filter((e) => !filter || e.job === filter);
}
function exportInfo() {
  const rows = calendarRows();
  $('download').disabled = !rows.length;
  $('exportInfo').textContent =
    ($('jobFilter').value || '전체 직업') + ' · ' + S.date(week) + '부터 ' + rows.length + '개 일정';
}
function offsets(lead) {
  return lead ? [lead, 0] : [0];
}
function download() {
  const text = S.calendar(calendarRows(), offsets(Number($('lead').value)));
  const href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = 'planet-raid-' + S.date(week) + '-' + $('weeks').value + 'w.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 3000);
}
let lastCheck = Date.now() - 1000;
function tick() {
  const now = Date.now(),
    w = S.monday(now);
  if (w !== actualWeek && !document.querySelector('dialog[open]')) {
    if (week === actualWeek) week = w;
    actualWeek = w;
  }
  if (currentDate !== S.date(now) && !document.querySelector('dialog[open]')) {
    currentDate = S.date(now);
    render();
  }
  if (db.alarm) {
    const messages = [];
    for (const e of [...S.events(db, w - S.week), ...S.events(db, w), ...S.events(db, w + S.week)]) {
      if (e.done || (e.end !== null && e.to <= now)) continue;
      for (const lead of offsets(db.lead)) {
        const t = e.from - lead * S.minute;
        if (lastCheck < t && t <= now && now - t < S.minute)
          messages.push(
            e.job +
              ' ' +
              BOSSES[e.boss].short +
              ' · ' +
              (lead ? lead + '분 전' : '시작 시간') +
              ' (' +
              e.start +
              ')',
          );
      }
    }
    if (messages.length) notify(messages.join(' / '), true);
  }
  if (nextRaid && (now >= nextRaid.to || (lastCheck < nextRaid.from && nextRaid.from <= now))) drawHero(now);
  else drawClock(now);
  lastCheck = now;
}
$('manageJobs').onclick = () => {
  showPicker($('rosterPicker'));
  $('rosterBox').showModal();
};
$('expand').onclick = () => {
  expanded = !expanded;
  render();
  if (expanded) {
    const first =
      $('board').querySelector('.track').getBoundingClientRect().top +
      currentAxis.y(Math.min(...viewRows.map((e) => S.mins(e.start))));
    if (first > innerHeight - 130) window.scrollBy(0, first - innerHeight / 2);
  }
};
$('boss').innerHTML = options(
  Object.keys(BOSSES),
  Object.keys(BOSSES).map(bossLabel),
);
$('prev').onclick = () => {
  week -= S.week;
  render();
};
$('next').onclick = () => {
  week += S.week;
  render();
};
$('today').onclick = () => {
  week = S.monday(Date.now());
  render(true);
};
$('new').onclick = () => openEditor();
$('jobFilter').onchange = () => render();
for (const value of ['list', 'grid'])
  $(value + 'View').onclick = () => {
    db.view = value;
    store();
    render(true);
  };
narrow.addEventListener('change', () => {
  if (db.view === 'auto') render(true);
});
$('board').onclick = (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  if (b.dataset.reward) openReward(b.dataset.reward);
  if (b.dataset.handle) {
    const e = viewRows.find((e) => e.id === b.dataset.handle);
    openEditor(e, e);
  }
  if (b.dataset.edit) openEditor(viewRows.find((e) => e.id === b.dataset.edit));
  if (b.dataset.clear) {
    const key = S.date(week) + '/' + b.dataset.clear;
    if (db.done[key]) delete db.done[key];
    else db.done[key] = true;
    store();
    render();
    $('board')
      .querySelector('[data-clear="' + b.dataset.clear + '"]')
      ?.focus({ preventScroll: true });
  }
};
setupPresets();
$('editForm').addEventListener('input', () => {
  if (editing) $('scheduleSplit').disabled = true;
});
$('scheduleSplit').onclick = () => {
  const event = editing;
  if (!event) return;
  $('editor').close();
  $('splitTab').click();
  Calculator.forEvent(event);
};
$('editForm').onsubmit = (e) => {
  e.preventDefault();
  commit();
};
$('remove').onclick = () => {
  const all = $('repeat').value === 'weekly' && db.series.some((e) => e.id === editing.id);
  $('deleteDesc').textContent =
    editing.job +
    ' ' +
    BOSSES[editing.boss].short +
    ' 일정을 ' +
    (all ? '모든 주에서 삭제할까요?' : '선택한 주에서 삭제할까요?');
  if (
    Object.keys(db.rewards || {}).some((k) =>
      all ? k.endsWith('/' + editing.id) : k === Rewards.key(week, editing.id),
    )
  )
    $('deleteDesc').textContent += ' 이미 기록한 보상은 주간 수입에 남습니다.';
  $('deleteBox').showModal();
};
$('deleteYes').onclick = () => {
  $('deleteBox').close();
  commit(true);
};
document.querySelectorAll('dialog .close').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
$('notices').onclick = () => {
  $('localAlarm').checked = db.alarm;
  $('lead').value = db.lead;
  exportInfo();
  $('notificationBox').showModal();
};
$('alarmSave').onclick = () => {
  db.alarm = $('localAlarm').checked;
  db.lead = Number($('lead').value);
  store();
  $('notificationBox').close();
  notify('알림 설정을 저장했어요.');
};
$('weeks').onchange = exportInfo;
$('download').onclick = download;
$('toast').querySelector('button').onclick = () => ($('toast').hidden = true);
window.addEventListener('storage', (e) => {
  if (e.key === storageKey) {
    db = read();
    render();
  }
});
Artwork.landscape($('scene'));
setupLedger();
$('scene').addEventListener('contextrestored', () => Artwork.landscape($('scene')));
enableScheduleDrag(
  $('board'),
  () => viewRows,
  () => currentAxis,
  openEditor,
);
// 풍경의 원본 비율을 지키면서 좁은 화면에도 달이 보이게 자릅니다.
new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  const region = $('hero').clientWidth;
  const moonX = region * (width < 560 ? 0.84 : 0.74);
  const rendered = ($('hero').clientHeight * 620) / 90;
  $('scene').style.right = Math.min(0, region - moonX - (rendered * 172) / 620) + 'px';
}).observe($('hero'));
render(true);
setInterval(tick, 1000);
