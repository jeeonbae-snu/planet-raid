'use strict';

// 시각은 일정이 시작되는 요일을 기준으로 계산합니다. 24:30은 다음 날 00:30입니다.
const Presets = (() => {
  const clock = typeof module !== 'undefined' ? require('./schedule.js') : Schedule;
  const visible = (value) => (clock.mins(value) >= 1500 ? clock.time(clock.mins(value) % 1440) : value);
  function range(start, end) {
    const startMin = clock.mins(start);
    let endMin = clock.mins(end);
    while (endMin < startMin) endMin += 1440;
    if (endMin === startMin || endMin - startMin >= 1440) return null;
    return { start, end: clock.time(endMin) };
  }
  const hourAfter = (start) => clock.time(clock.mins(start) + 60);
  const title = (e) => e.end === null ? e.start + ' 시작 · 종료 미정' : e.start + ' – ' + visible(e.end);
  const sameTime = (a, b) => a.start === b.start && a.end === b.end;
  function defaultTime(db) {
    const items = db.timePresets || [];
    return items.find((p) => p.id === db.defaultTimeId) || items[0] || { start: '20:00', end: '21:00' };
  }
  function rememberTime(db, times) {
    db.timePresets ??= [];
    let saved = db.timePresets.find((e) => sameTime(e, times));
    if (!saved) {
      saved = { id: crypto.randomUUID(), start: times.start, end: times.end };
      db.timePresets.push(saved);
    }
    db.defaultTimeId = saved.id;
    return saved;
  }
  const snapshot = (rows) =>
    rows.map(({ day, job, boss, start, end, memo = '', party }) =>
      ({ day, job, boss, start, end, memo, ...(party ? {party:{...party}} : {}) }));
  const fingerprint = (e) => JSON.stringify([e.day, e.job, e.boss, e.start, e.end, e.party?.id]);
  function plan(db, w, rows) {
    const existing = clock.events(db, w);
    const busy = [...clock.events(db, w - clock.week), ...existing, ...clock.events(db, w + clock.week)];
    const seen = new Set(existing.map(fingerprint));
    return snapshot(rows).map((row) => {
      const key = fingerprint(row);
      const duplicate = seen.has(key);
      const span = clock.span(row, w);
      const conflict = !duplicate && busy.some((other) => clock.overlaps(span, other));
      if (!duplicate) {
        seen.add(key);
        busy.push(span);
      }
      return { row, duplicate, conflict };
    });
  }
  function apply(db, w, rows) {
    const items = plan(db, w, rows).filter((p) => !p.duplicate);
    if (!items.length) return 0;
    const key = clock.date(w);
    db.changes[key] ??= {};
    for (const { row } of items) {
      const id = crypto.randomUUID();
      db.changes[key][id] = { ...row, id };
    }
    return items.length;
  }
  return { range, visible, hourAfter, title, sameTime, defaultTime, rememberTime, snapshot, plan, apply };
})();
if (typeof module !== 'undefined') module.exports = Presets;

function readClock(which) {
  return $(which + 'H').value + ':' + $(which + 'M').value;
}
function setClock(which, value) {
  const [h, m] = Presets.visible(value).split(':');
  // 기존 00시 일정은 원래 날짜와 시간을 유지합니다.
  const zero = $(which + 'H').querySelector('[value="00"]');
  if (h === '00' && !zero) $(which + 'H').prepend(new Option('00', '00'));
  if (h !== '00' && zero) zero.remove();
  $(which + 'H').value = h;
  $(which + 'M').value = m;
}
function editorTimes() {
  if ($('noEnd').checked) return { start: readClock('start'), end: null };
  return Presets.range(readClock('start'), readClock('end'));
}
function fillTimes(e) {
  setClock('start', e.start);
  $('noEnd').checked = e.end === null;
  setClock('end', e.end ?? Presets.hourAfter(e.start));
  $('timeStatus').textContent = '';
}
function refreshTimeSelect() {
  const times = db.timePresets || [];
  const active = Presets.defaultTime(db);
  $('chooseTime').innerHTML =
    options([''], [times.length ? '시간대 선택' : '저장한 시간대 없음']) +
    options(
      times.map((e) => e.id),
      times.map((e) => Presets.title(e) + (active.id === e.id ? ' · 기본' : '')),
    );
  $('chooseTime').disabled = !times.length;
}
function updateTimeTools(e) {
  const saved = e && (db.timePresets || []).find((p) => Presets.sameTime(e, p));
  $('chooseTime').value = saved?.id || '';
  $('saveTime').disabled = !e || !!saved;
  $('saveTime').querySelector('span').textContent = saved ? '저장됨' : '시간 저장';
  $('endH').disabled = $('endM').disabled = $('noEnd').checked;
  $('oneHour').disabled = !!e && e.end === Presets.hourAfter(e.start);
}
function setHour() {
  setClock('end', Presets.hourAfter(readClock('start')));
  $('timeStatus').textContent = '';
  updateForm();
}
function setPresetPanel(kind) {
  const isWeek = kind === 'week';
  $('weekTab').setAttribute('aria-pressed', isWeek);
  $('timeTab').setAttribute('aria-pressed', !isWeek);
  $('weekPanel').hidden = !isWeek;
  $('timePanel').hidden = isWeek;
  $('presetStatus').textContent = '';
}
function renderPresets() {
  const weekly = db.weekPresets || [];
  const times = db.timePresets || [];
  const total = S.events(db, week).length;
  $('sourceLabel').textContent = S.md(week) + ' – ' + S.md(week + S.day * 6) + ' · 전체 일정 ' + total + '개';
  $('saveWeek').disabled = $('weekName').disabled = !total;
  $('weekInfo').textContent = total
    ? '모든 직업의 일정과 메모만 저장합니다. 클리어와 보상은 제외됩니다.'
    : '저장할 일정이 없습니다. 다른 주에서 저장한 프리셋을 불러올 수 있어요.';
  const active = Presets.defaultTime(db);
  function renderGroup(items, isWeek) {
    if (!items.length)
      return '<p class="noPresets">저장한 ' + (isWeek ? '주간 시간표' : '시간대') + '가 없습니다.</p>';
    return items
      .map((p) => {
        const current = !isWeek && p.id === active.id;
        const name = isWeek ? p.name : Presets.title(p);
        const detail = isWeek
          ? '일정 ' + p.rows.length + '개 · 직업 ' + new Set(p.rows.map((e) => e.job)).size + '개'
          : p.end === null ? '시작만 알림' : S.duration(S.minutes(p));
        return (
          '<div class="savedEntry"><div><strong>' +
          escapeHtml(name) +
          '</strong><small>' +
          detail +
          '</small></div>' +
          '<button type="button" data-use="' +
          p.id +
          '" ' +
          (current ? 'disabled' : '') +
          '>' +
          (isWeek ? '불러오기' : current ? '기본' : '기본 설정') +
          '</button>' +
          '<button class="forget" type="button" data-forget="' +
          p.id +
          '" aria-label="' +
          escapeHtml(name) +
          ' 프리셋 삭제">삭제</button></div>'
        );
      })
      .join('');
  }
  $('savedWeeks').innerHTML = renderGroup(weekly, true);
  $('savedTimes').innerHTML = renderGroup(times, false);
}
function askPreset({ title, details, preview = '', note = '', action, danger = false, accept }) {
  $('presetConfirmTitle').textContent = title;
  $('presetDetails').textContent = details;
  $('previewSlots').innerHTML = preview;
  $('presetNote').textContent = note;
  const btn = $('confirmPreset');
  btn.disabled = !accept;
  btn.className = danger ? 'danger' : 'primary';
  btn.textContent = action;
  btn.onclick = () => {
    $('presetConfirm').close();
    accept?.();
  };
  $('presetConfirm').showModal();
}
function previewWeek(preset) {
  const planned = Presets.plan(db, week, preset.rows);
  const fresh = planned.filter((r) => !r.duplicate).length;
  const overlap = planned.filter((r) => r.conflict).length;
  const preview = planned
    .map(({ row: e, duplicate, conflict }) => {
      const state = duplicate ? '중복 제외' : conflict ? '시간 겹침' : '추가';
      return (
        '<div><span>' +
        DAYS[e.day] +
        ' ' +
        Presets.title(e) +
        '</span><span>' +
        escapeHtml(jobName(e.job)) +
        ' · ' +
        escapeHtml(BOSSES[e.boss].short) +
        '</span><small class="' +
        (duplicate ? 'skip' : conflict ? 'overlap' : '') +
        '">' +
        state +
        '</small></div>'
      );
    })
    .join('');
  askPreset({
    title: '주간 시간표 불러오기',
    details: preset.name + ' · ' + S.md(week) + ' – ' + S.md(week + 6 * S.day),
    preview,
    note: fresh
      ? (overlap ? '시간이 겹치는 일정 ' + overlap + '개가 있습니다. ' : '') +
        '기존 일정은 유지하고 선택한 주에만 추가합니다.'
      : '같은 일정이 모두 등록되어 있습니다.',
    action: fresh ? fresh + '개 추가' : '추가할 일정 없음',
    accept: fresh
      ? () => {
          const n = Presets.apply(db, week, preset.rows);
          $('presetsBox').close();
          $('jobFilter').value = '';
          store();
          render(true);
          notify(n + '개 일정을 추가했어요.');
        }
      : null,
  });
}
function setupPresets() {
  const hours = Array.from({ length: 24 }, (_, i) => S.pad(i + 1));
  const minutes = Array.from({ length: 60 }, (_, i) => S.pad(i));
  for (const key of ['start', 'end']) {
    $(key + 'H').innerHTML = options(hours);
    $(key + 'M').innerHTML = options(minutes);
  }
  // 시작을 사용자가 바꿀 때만 한 시간을 채웁니다. 기존 편집, 이동, 저장 시간대는 원래 길이를 둡니다.
  $('editForm').oninput = (event) => {
    const id = event.target.id;
    if (id === 'startH' || id === 'startM') return setHour();
    if (id === 'chooseTime') return;
    if (id === 'endH' || id === 'endM') $('timeStatus').textContent = '';
    updateForm();
  };
  $('oneHour').onclick = () => {
    $('noEnd').checked = false;
    setHour();
  };
  $('saveTime').onclick = () => {
    const t = editorTimes();
    if (!t) return;
    Presets.rememberTime(db, t);
    store();
    refreshTimeSelect();
    updateForm();
    $('timeStatus').textContent = '새 일정의 기본 시간대로 저장했어요.';
  };
  $('chooseTime').onchange = () => {
    const p = (db.timePresets || []).find((e) => e.id === $('chooseTime').value);
    if (p) fillTimes(p);
    updateForm();
  };
  $('openPresets').onclick = () => {
    $('weekName').value = '';
    setPresetPanel('week');
    renderPresets();
    $('presetsBox').showModal();
  };
  $('weekTab').onclick = () => setPresetPanel('week');
  $('timeTab').onclick = () => setPresetPanel('time');
  $('saveWeekForm').onsubmit = (event) => {
    event.preventDefault();
    const name = $('weekName').value.trim();
    if (!name) {
      $('presetStatus').textContent = '프리셋 이름을 입력하세요.';
      $('weekName').focus();
      return;
    }
    const rows = Presets.snapshot(S.events(db, week));
    if (!rows.length) return;
    db.weekPresets ??= [];
    const old = db.weekPresets.find((p) => p.name === name);
    const save = () => {
      if (old) old.rows = rows;
      else db.weekPresets.unshift({ id: crypto.randomUUID(), name, rows });
      store();
      $('weekName').value = '';
      renderPresets();
      $('presetStatus').textContent = name + ' 프리셋을 저장했어요.';
    };
    if (old)
      askPreset({
        title: '같은 이름으로 저장',
        details:
          name + ' 프리셋의 일정 ' + old.rows.length + '개를 선택한 주의 ' + rows.length + '개로 바꿀까요?',
        action: '덮어쓰기',
        accept: save,
      });
    else save();
  };
  for (const type of ['week', 'time']) {
    const prop = type + 'Presets';
    $(type === 'week' ? 'savedWeeks' : 'savedTimes').onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const p = db[prop]?.find((entry) => entry.id === (b.dataset.use || b.dataset.forget));
      if (!p) return;
      if (b.dataset.forget) {
        askPreset({
          title: '프리셋 삭제',
          details: (p.name || Presets.title(p)) + ' 프리셋을 삭제할까요? 이미 등록한 일정은 유지됩니다.',
          action: '삭제',
          danger: true,
          accept: () => {
            db[prop] = db[prop].filter((item) => item.id !== p.id);
            if (db.defaultTimeId === p.id) delete db.defaultTimeId;
            store();
            renderPresets();
            $('presetStatus').textContent = '프리셋을 삭제했어요.';
          },
        });
      } else if (type === 'week') previewWeek(p);
      else {
        db.defaultTimeId = p.id;
        store();
        renderPresets();
        $('presetStatus').textContent = '새 일정의 기본 시간대를 변경했어요.';
      }
    };
  }
}
