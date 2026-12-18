'use strict';
let editingReward = null;
function renderEarnings() {
  const filter = $('jobFilter').value;
  const records = Rewards.records(db, week);
  $('earnLabel').textContent = week === S.monday(Date.now()) ? '이번 주 수입' : '선택한 주 수입';
  $('earnCount').textContent = records.length + '건';
  $('weekAmount').textContent = Rewards.format(Rewards.total(records));
  $('jobIncome').hidden = !filter;
  $('jobIncome').textContent = filter
    ? jobName(filter) +
      ' · ' +
      Rewards.format(Rewards.total(records.filter((r) => r.job === filter))) +
      ' 메소'
    : '';
  if ($('ledgerBox').open) renderLedger();
}
function renderLedger() {
  const job = $('jobFilter').value;
  const all = Rewards.records(db, week);
  const recorded = new Map(all.map((e) => [e.id, e]));
  const current = S.events(db, week);
  const rows = [...all, ...current.filter((e) => !recorded.has(e.id))]
    .filter((e) => !job || e.job === job)
    .sort((a, b) => a.day - b.day || (a.start || '99:99').localeCompare(b.start || '99:99'));
  const included = rows.filter((e) => recorded.has(e.id));
  $('ledgerRange').textContent =
    S.md(week) + ' – ' + S.md(week + 6 * S.day) + ' · ' + (jobName(job) || '전체 직업');
  $('ledgerAmount').textContent = Rewards.format(Rewards.total(included)) + ' 메소';
  $('ledgerCount').textContent = '보상 ' + included.length + '건 기록';
  $('records').innerHTML =
    rows
      .map((e) => {
        const saved = recorded.get(e.id);
        const b = BOSSES[e.boss];
        const title = dayText(week + e.day * S.day) + ' ' + (e.start || '');
        const detail = saved ? Rewards.format(saved.amount) + ' 메소' : e.done ? '보상 입력' : '기록하기';
        return (
          '<button class="payRow" data-entry="' +
          escapeHtml(e.id) +
          '" type="button">' +
          Artwork.sprite(b.icon) +
          '<span class="payDesc"><small>' +
          title +
          '</small><b>' +
          b.short +
          ' · ' +
          escapeHtml(jobName(e.job)) +
          '</b>' +
          (saved?.loot ? '<span>' + escapeHtml(saved.loot) + '</span>' : '') +
          '</span>' +
          '<span class="' +
          (saved ? 'paid' : 'notPaid') +
          '">' +
          detail +
          '</span></button>'
        );
      })
      .join('') || '<p class="nothing">선택한 주에 일정이 없어도 보상을 직접 기록할 수 있어요.</p>';
}
function moneyPreview() {
  const raw = $('meso').value;
  const amount = Rewards.amount(raw);
  const invalid = !!raw.trim() && amount === null;
  $('saveReward').disabled = amount === null;
  $('meso').setAttribute('aria-invalid', invalid);
  $('amountHint').textContent = invalid
    ? '메소는 18자리 이내의 0 이상 정수로 입력하세요.'
    : amount === null
      ? '아이템만 받았다면 0을 입력하세요.'
      : '받은 금액  ' + Rewards.korean(amount) + ' 메소';
}
function openReward(id = null) {
  const k = Rewards.key(week, id);
  const saved = db.rewards?.[k];
  const linked = S.events(db, week).find((e) => e.id === id);
  const row = saved || linked;
  const manual = !id || !!saved?.manual;
  if (!manual && !row) return;
  editingReward = { id: id || crypto.randomUUID(), w: week, manual, source: row };
  $('rewardTitle').textContent = saved ? '보상 수정' : '보상 기록';
  $('removeReward').hidden = !saved;
  $('freeReward').hidden = !manual;
  $('rewardContext').hidden = manual;
  if (manual) {
    $('rewardJob').innerHTML = rosterOptions(row?.job || $('jobFilter').value);
    $('rewardJob').value = row?.job || $('jobFilter').value || preferredJob();
    $('rewardBoss').innerHTML = $('boss').innerHTML;
    $('rewardBoss').value = row?.boss || Object.keys(BOSSES)[0];
    $('rewardDay').innerHTML = options(
      DAYS.map((_, i) => i),
      DAYS.map((d, i) => dayText(week + i * S.day)),
    );
    $('rewardDay').value = row?.day ?? (week === S.monday(Date.now()) ? S.weekday(Date.now()) : 0);
  } else {
    const b = BOSSES[row.boss];
    $('rewardContext').innerHTML =
      Artwork.sprite(b.icon) +
      '<div><b>' +
      b.short +
      ' · ' +
      escapeHtml(jobName(row.job)) +
      '</b><br><small>' +
      dayText(week + row.day * S.day) +
      ' ' +
      row.start +
      '</small></div>';
  }
  $('rewardHelp').textContent =
    linked && !linked.done ? '저장하면 클리어로 표시돼요.' : '';
  $('meso').value = saved ? Rewards.format(saved.amount) : '';
  $('loot').value = saved?.loot || '';
  moneyPreview();
  $('rewardBox').showModal();
  $('meso').focus();
  $('meso').select();
}
function finishReward(message) {
  $('rewardBox').close();
  editingReward = null;
  store();
  render();
  if (!$('ledgerBox').open) notify(message);
}
function setupLedger() {
  $('openLedger').onclick = () => {
    renderLedger();
    $('ledgerBox').showModal();
  };
  $('extraReward').onclick = () => openReward();
  $('records').onclick = (ev) => {
    const b = ev.target.closest('[data-entry]');
    if (b) openReward(b.dataset.entry);
  };
  $('meso').oninput = (ev) => {
    Rewards.moneyInput(ev.target, ev);
    moneyPreview();
  };
  $('zero').onclick = () => {
    $('meso').value = '0';
    moneyPreview();
  };
  document.querySelectorAll('[data-plus]').forEach(
    (b) =>
      (b.onclick = () => {
        const old = Rewards.amount($('meso').value || '0');
        if (old === null) return;
        const value = BigInt(old) + BigInt(b.dataset.plus);
        if (value.toString().length <= 18) $('meso').value = Rewards.format(value);
        moneyPreview();
      }),
  );
  $('rewardForm').onsubmit = (event) => {
    event.preventDefault();
    const { id, w, manual, source } = editingReward;
    const value = Rewards.amount($('meso').value);
    if (value === null) return;
    const row = manual
      ? { id, day: Number($('rewardDay').value), job: $('rewardJob').value, boss: $('rewardBoss').value }
      : { ...source, id };
    Rewards.save(db, w, row, value, $('loot').value, manual);
    if ($('jobFilter').value && $('jobFilter').value !== row.job) $('jobFilter').value = '';
    finishReward('보상 ' + Rewards.format(value) + ' 메소를 저장했어요.');
  };
  $('removeReward').onclick = () => {
    $('removeIncomeText').textContent =
      Rewards.format(editingReward.source.amount) +
      ' 메소와 아이템 메모를 삭제할까요? 클리어 상태는 유지됩니다.';
    $('removeIncomeBox').showModal();
  };
  $('confirmRemoveIncome').onclick = () => {
    Rewards.remove(db, editingReward.w, editingReward.id);
    $('removeIncomeBox').close();
    finishReward('보상 기록을 삭제했어요.');
  };
}
