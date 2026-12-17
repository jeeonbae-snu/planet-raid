'use strict';
const Calculator = (() => {
  const h = escapeHtml,
    fmt = Split.fmt,
    root = $('splitPage'),
    modal = $('splitModal'),
    key = 'planet-raid.split.v1';
  const wayNames = {
    hold: '직접 보유',
    trade: '직거래',
    mail: '택배',
    free: '수수료 없음',
    net: '실수령액',
    auction: '경매장',
    custom: '직접 설정',
  };
  const item = () => ({ name: '', method: 'net', amount: '', rate: '0' });
  const cost = (label = '가위값') => ({ label, amount: '', qty: '1', payer: 'pool' });
  const person = (name = '', way = 'trade') => ({ id: crypto.randomUUID(), name, weight: '1', way });
  function initial(fees = Split.defaults()) {
    const people = [person('나'), person(), person()];
    return {
      key: crypto.randomUUID(),
      items: [item()],
      costs: [cost()],
      people,
      holder: people[0].id,
      mode: 'individual',
      fees,
    };
  }
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved?.people?.length && saved?.items?.length && saved?.costs && saved.fees && saved.key) {
        Split.settings(saved.fees);
        return saved;
      }
    } catch {}
    return initial();
  }
  let data, answer;
  const rowName = (p, i) => p.name.trim() || '공대원 ' + (i + 1);
  const btn = (action, text, cls = '', extra = '') =>
    `<button type="button" class="${cls}" data-sp="${action}" ${extra}>${text}</button>`;
  const del = (action, label) =>
    btn(action, icon('close'), 'spDel', 'aria-label="' + h(label) + ' 삭제" title="삭제"');
  const field = (label, ref, value, placeholder = '', kind = 'text', extra = '') =>
    `<input aria-label="${h(label)}" data-ref="${ref}" class="${kind === 'text' ? '' : 'spNum'}" placeholder="${h(placeholder)}" value="${h(value)}" ${kind !== 'text' ? 'inputmode="' + kind + '"' : ''} ${extra}>`;
  const numeric = (l, r, v) => field(l, r, v, '0', 'numeric', 'data-money maxlength="24"');
  const dropdown = (label, ref, choices, selected, extra = '') =>
    `<select aria-label="${h(label)}" data-ref="${ref}" ${extra}>${choices.map(([id, name]) => `<option value="${h(id)}" ${id === selected ? 'selected' : ''}>${h(name)}</option>`).join('')}</select>`;
  const peopleOptions = () => data.people.map((p, i) => [p.id, rowName(p, i)]);
  const pair = (label, content, cls = '') => `<label class="${cls}"><span>${label}</span>${content}</label>`;
  const rateText = (way) =>
    wayNames[way] + (['mail', 'trade', 'auction'].includes(way) ? ' ' + data.fees[way] + '%' : '');
  const methods = (keys) => keys.map((k) => [k, rateText(k)]);
  const line = (k, v, cls = '') => `<div class="spLine ${cls}"><span>${k}</span><b>${v}</b></div>`;
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      $('spStorage').textContent = '브라우저 저장이 차단되어 정산은 이 창에서만 유지돼요.';
    }
  }
  function setError(msg) {
    $('spWarning').textContent = msg;
    $('spWarning').hidden = !msg;
  }
  function draw() {
    const participantOptions = peopleOptions();
    $('spItems').innerHTML = data.items
      .map((it, i) => {
        const ref = 'items.' + i + '.',
          label = '판매 ' + (i + 1) + ' ';
        return `<div class="spItem">
 <div class="spItemTop">${field(label + '아이템명', ref + 'name', it.name, '아이템명 (선택)', 'text', 'maxlength="48"')}
 ${data.items.length > 1 ? del('dropItem:' + i, label + '항목') : ''}</div>
 <div class="spSellFields">${pair('거래 방식', dropdown(label + '거래 방식', ref + 'method', methods(['net', 'trade', 'auction', 'mail', 'custom']), it.method))}
 ${pair(it.method === 'net' ? '받은 메소' : '판매가 (메소)', numeric(label + '금액', ref + 'amount', it.amount))}
 ${it.method === 'custom' ? pair('수수료율 (%)', field(label + '수수료율', ref + 'rate', it.rate, '0', 'decimal', 'maxlength="5"')) : ''}</div>
 <div class="spBreak" id="spSale${i}"></div>
 </div>`;
      })
      .join('');
    $('spCosts').innerHTML =
      data.costs
        .map((c, i) => {
          const ref = 'costs.' + i + '.',
            label = '비용 ' + (i + 1) + ' ';
          return `<div class="spCost">
 ${pair('비용명', field(label + '항목', ref + 'label', c.label, '기타 비용', 'text', 'maxlength="30"'))}
 ${pair('개당 메소', numeric(label + '단가', ref + 'amount', c.amount))}
 ${pair('수량', field(label + '수량', ref + 'qty', c.qty, '1', 'numeric', 'maxlength="4"'))}
 ${pair('먼저 낸 사람', dropdown(label + '부담자', ref + 'payer', [['pool', '판매금에서 지출'], ...participantOptions], c.payer))}
 ${del('dropCost:' + i, label + '항목')}
 </div>`;
        })
        .join('') || '<p class="spNote">등록한 비용이 없습니다.</p>';
    $('spControls').innerHTML = `<div class="spSettings">
 ${pair('판매금 보유자', dropdown('판매금 보유자', 'holder', participantOptions, data.holder))}
 ${pair(
   '송금 수수료',
   dropdown(
     '송금 수수료 부담 방식',
     'mode',
     [
       ['individual', '각자 부담'],
       ['shared', '공동 부담'],
     ],
     data.mode,
   ),
 )}
 ${pair('송금 방식 일괄 적용', dropdown('송금 방식 일괄 적용', 'allWays', [['', '개별 선택'], ...methods(['trade', 'mail', 'free'])], ''))}
 <div class="spStep">${btn('minus', '−', '', 'aria-label="인원 줄이기"' + (data.people.length < 2 ? ' disabled' : ''))}<b>${data.people.length}명</b>${btn('person', '+', '', 'aria-label="인원 늘리기"')}</div>
 </div>
 <p class="spNote">${data.mode === 'shared' ? '먼저 낸 비용을 돌려주고, 수수료를 뺀 순수익이 분배 비율에 맞도록 송금액을 계산합니다.' : '각자의 몫에 먼저 낸 비용을 더한 뒤 본인의 송금 수수료와 택배 기본료를 차감합니다.'} 판매금 보유자는 송금하지 않아요.</p>
 <div class="spPolicy">${h('직거래 ' + data.fees.trade + '% · 택배 ' + data.fees.mail + '% · ' + fmt(Split.money(data.fees.threshold)) + ' 메소부터 적용 · 택배 기본료 ' + fmt(Split.money(data.fees.postage)) + ' 메소')} ${btn('fees', '변경', 'spLink')}</div>`;
    $('spMembers').innerHTML =
      `<div class="spRow spCols"><span>닉네임</span><span>비율</span><span>받는 방식</span><span>지출 보전</span><span>입력할 금액</span><span>분배 수수료</span><span>실수령액</span><span>순수익</span></div>` +
      data.people
        .map((p, i) => {
          const ref = 'people.' + i + '.',
            label = '공대원 ' + (i + 1) + ' ';
          const held = data.holder === p.id;
          return `<div class="spRow ${held ? 'spHolder' : ''}">
 ${pair('닉네임', field(label + '닉네임', ref + 'name', p.name, '공대원 ' + (i + 1), 'text', 'maxlength="20"'))}
 ${pair('비율', field(label + '비율', ref + 'weight', p.weight, '1', 'decimal', 'maxlength="9"'))}
 ${held ? '<div class="spHeld">직접 보유</div>' : pair('받는 방식', dropdown(label + '받는 방식', ref + 'way', methods(['trade', 'mail', 'free']), p.way))}
 <div class="spRowResult" id="spResult${i}"></div>
 ${data.people.length > 1 ? del('dropPerson:' + i, label + '명단') : ''}
 </div>`;
        })
        .join('');
    root.querySelectorAll('[data-money]').forEach(formatMoney);
    calculate();
  }
  function formatMoney(el) {
    if (el.value.trim() && Rewards.amount(el.value) !== null) el.value = fmt(Split.money(el.value));
  }
  function calculate() {
    answer = null;
    let problem = '';
    try {
      answer = Split.calculate(data);
    } catch (err) {
      problem = err.message;
    }
    setError(problem);
    const x = answer;
    const valid = x && x.gross > 0n;
    root.querySelectorAll('[data-sp="copy"],[data-sp="reward"]').forEach((b) => (b.disabled = !valid));
    $('spCount').textContent = data.people.length + '명 · 메소';
    data.items.forEach((it, i) => {
      const a = x?.sales[i];
      $('spSale' + i).textContent =
        a && a.price && it.method !== 'net' ? '판매 수수료 ' + fmt(a.fee) + ' · 실수령 ' + fmt(a.net) : '';
    });
    const value = (n, subtract = false) => (n == null ? '–' : (subtract && n ? '−' : '') + fmt(n));
    const rem = x?.remainder;
    $('spSummary').innerHTML =
      `<div class="spTotal"><span>분배 후 총 순수익</span><strong>${value(x?.profit)}</strong></div>
 ${line('입력한 판매금', value(x?.gross))}
 ${line('판매 수수료', value(x?.saleFee, true))}
 ${line('가위값 · 기타 비용', value(x?.cost, true))}
 ${line('송금 수수료', value(x?.transferFee, true))}
 ${line('택배 기본료', value(x?.postage, true))}
 ${rem ? line('미분배 잔액', fmt(rem), 'spRemainder') : ''}
 ${line('보유자 지갑에서 나갈 금액', value(x?.payout), 'spOut')}`;
    const cell = (label, amount, cls = '', note = '') =>
      `<div class="spCell ${cls}"><span>${label}</span><b>${amount}</b>${note ? '<small>' + note + '</small>' : ''}</div>`;
    data.people.forEach((p, i) => {
      const a = x?.rows[i],
        held = p.id === data.holder;
      $('spResult' + i).innerHTML =
        cell('지출 보전', value(a?.advance)) +
        cell(
          '입력할 금액',
          held ? '–' : value(a?.send),
          'spSend',
          a?.postage ? '지갑 −' + fmt(a.spent) : '',
        ) +
        cell('분배 수수료', a ? fmt(a.tax + a.postage) : '–', '', a?.postage ? '기본료 포함' : '') +
        cell('실수령액', value(a?.received), 'spReceived') +
        cell('순수익', value(a?.profit), a?.profit < 0n ? 'spNegative' : 'spProfit');
    });
    $('spCheck').innerHTML =
      `<p>비율은 모두 1이면 균등 분배입니다. 2를 입력한 사람은 1인 사람의 두 배를 받고, 0이면 분배에서 제외됩니다.</p>
 <p>실수령액에는 먼저 낸 비용이 포함됩니다. 순수익은 실수령액에서 그 비용을 뺀 금액입니다.</p>
 ${rem ? '<p class="spRemainder">나누지 못한 ' + fmt(rem) + ' 메소는 보유자 지갑에 남고 순수익에는 포함되지 않아요.</p>' : ''}
 ${x?.rows.some((r) => r.profit < 0n) ? '<p class="spNegative">비용보다 적게 받는 공대원이 있습니다. 수수료 부담 방식을 확인하세요.</p>' : ''}
 ${valid ? '<p class="spProof">검산 완료 · 총 순수익 ' + fmt(x.profit) + ' + 비용 ' + fmt(x.cost) + ' + 전체 수수료 ' + fmt(x.saleFee + x.transferFee + x.postage) + ' + 잔액 ' + fmt(x.remainder) + ' = ' + fmt(x.gross) + ' 메소</p>' : ''}`;
  }
  function update(el) {
    const ref = el.dataset.ref;
    if (!ref) return;
    const [group, i, prop] = ref.split('.');
    if (group === 'allWays') {
      if (el.value) data.people.forEach((p) => (p.way = el.value));
    } else if (prop) data[group][Number(i)][prop] = el.value;
    else data[group] = el.value;
    save();
    if (el.tagName === 'SELECT') draw();
    else calculate();
  }
  root.addEventListener('input', (e) => {
    if (e.target.tagName === 'INPUT') update(e.target);
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.tagName === 'SELECT') update(el);
    if (el.hasAttribute('data-money')) formatMoney(el);
    if (el.dataset.ref?.match(/^people\.\d+\.name$/)) {
      const names = peopleOptions();
      for (const select of root.querySelectorAll('select[data-ref="holder"],select[data-ref$=".payer"]')) {
        for (const opt of select.options) {
          const item = names.find(([id]) => id === opt.value);
          if (item) opt.textContent = item[1];
        }
      }
    }
  });
  function dialog(title, html, action, run) {
    modal.innerHTML = `<div class="dialogHead"><h2 id="splitTitle">${h(title)}</h2>${btn('close', icon('close'), 'close', 'aria-label="닫기"')}</div>
 <form id="spForm">${html}<p id="spErr" role="alert" hidden></p><div class="spFoot">${btn('close', '닫기')}${action ? '<button type="submit" class="primary">' + action + '</button>' : ''}</div></form>`;
    const form = $('spForm');
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!run) return;
      const send = form.querySelector('[type=submit]');
      send.disabled = true;
      try {
        await run(form);
      } catch (err) {
        if ($('spErr')) {
          $('spErr').textContent = err.message;
          $('spErr').hidden = false;
        }
      } finally {
        send.disabled = false;
      }
    };
    if (!modal.open) modal.showModal();
  }
  function changed() {
    modal.close();
    draw();
    save();
  }
  function ask(title, info, action, fn) {
    dialog(title, '<p>' + h(info) + '</p>', action, () => {
      fn();
      changed();
    });
  }
  function fees() {
    const f = data.fees;
    const row = (k, title, numericVal = false) =>
      pair(title, field(title, k, f[k], '0', numericVal ? 'numeric' : 'decimal', 'required maxlength="24"'));
    dialog(
      '수수료 설정',
      `<p>게임 내 수치와 맞는지 확인해 주세요. 입력한 설정은 다음 정산에도 유지됩니다.</p>
 <div class="pair">${row('trade', '직거래 (%)')}${row('mail', '택배 (%)')}${row('auction', '경매장 (%)')}
 ${pair(
   '수수료 소수점',
   dropdown(
     '수수료 소수점',
     'round',
     [
       ['down', '버림'],
       ['up', '올림'],
     ],
     f.round,
   ),
 )}</div>
 ${row('threshold', '직거래·택배 수수료 적용 시작액 (메소)', true)}
 ${row('postage', '건당 택배 기본료 (메소)', true)}
 <p>기준액 이상일 때 전체 금액에 요율을 적용해요. 택배 기본료는 공대원에게 송금할 때만 보내는 사람이 추가로 냅니다.</p>`,
      '설정 저장',
      (form) => {
        const next = Object.fromEntries(
          [...form.querySelectorAll('[data-ref]')].map((el) => [el.dataset.ref, el.value]),
        );
        Split.settings(next);
        data.fees = next;
        changed();
      },
    );
  }

  function report() {
    const x = answer;
    return [
      '[Planet Raid · 보스 정산] ' +
        x.rows.length +
        '명 · ' +
        (data.mode === 'shared' ? '수수료 공동 부담' : '수수료 각자 부담'),
      ...data.items.flatMap((it, i) =>
        x.sales[i].price
          ? [
              `${it.name.trim() || '판매 ' + (i + 1)} · ${wayNames[it.method]} ${fmt(x.sales[i].price)} · 판매 수수료 ${fmt(x.sales[i].fee)}`,
            ]
          : [],
      ),
      ...data.costs.flatMap((c, i) =>
        x.expenses[i]
          ? [
              `${c.label || '기타 비용'} ${c.qty}개 · ${fmt(x.expenses[i])} (${x.rows.find((r) => r.id === c.payer)?.name || '판매금에서 지출'})`,
            ]
          : [],
      ),
      `판매 실수령 ${fmt(x.net)} · 비용 ${fmt(x.cost)} · 분배 수수료 ${fmt(x.transferFee + x.postage)}`,
      `총 순수익 ${fmt(x.profit)} 메소 · 잔액 ${fmt(x.remainder)} 메소`,
      '',
      ...x.rows.map(
        (r) =>
          `${r.name} [${wayNames[r.way]}] ${r.way === 'hold' ? '' : '입력 ' + fmt(r.send) + ' · '}${r.postage ? '택배 기본료 ' + fmt(r.postage) + ' · ' : ''}수수료 ${fmt(r.tax)} · 실수령 ${fmt(r.received)} · 순수익 ${fmt(r.profit)}`,
      ),
      `보유자 지갑 차감 합계 ${fmt(x.payout)} 메소`,
    ].join('\n');
  }
  function copy() {
    const text = report();
    dialog(
      '정산 결과 복사',
      '<p>닉네임과 금액을 확인한 뒤 복사하세요.</p><textarea id="spText" aria-label="정산 결과" readonly></textarea>',
      '클립보드에 복사',
      async () => {
        try {
          await navigator.clipboard.writeText(text);
          modal.close();
          notify('정산 결과를 복사했어요.');
        } catch {
          $('spText').focus();
          $('spText').select();
          throw Error('선택된 내용을 복사하세요.');
        }
      },
    );
    $('spText').value = text;
  }
  function record() {
    const w = week;
    const ref = 'split-' + data.key;
    const existing = db.rewards?.[Rewards.key(w, ref)];
    const records = S.events(db, w).filter((e) => !db.rewards?.[Rewards.key(w, e.id)]);
    const targets = [
      [ref, existing ? '기존 분배 수입 수정' : '별도 보상으로 기록'],
      ...records.map((e) => [e.id, dayText(e.from) + ' ' + e.start + ' ' + e.job + ' ' + e.boss]),
    ];
    dialog(
      '내 수입 기록',
      `<p>${S.md(w)} – ${S.md(w + 6 * S.day)} · 내 시간표에서 선택한 주</p>
 ${pair('내 닉네임', dropdown('내 닉네임', 'recipient', peopleOptions(), data.holder))}
 ${pair(
   '기록할 금액',
   dropdown(
     '기록할 금액',
     'category',
     [
       ['profit', '순수익 · 지출 보전 제외'],
       ['received', '실수령액 · 지출 보전 포함'],
     ],
     'profit',
   ),
 )}
 ${pair('기록 대상', dropdown('기록 대상', 'reward', targets, ref))}
 <div id="spRecordHint"></div>
 <p>다음 화면에서 실제로 받은 금액을 확인한 뒤 저장하세요. 같은 정산을 같은 주에 다시 별도로 기록하면 기존 기록을 수정합니다.</p>`,
      '보상 기록 열기',
      (form) => {
        const a = pick();
        if (a.amount < 0n || a.amount.toString().length > 18)
          throw Error('보상은 0 이상 18자리 이하로 기록할 수 있어요.');
        const dest = form.querySelector('[data-ref="reward"]').value;
        modal.close();
        const manual = dest === ref;
        openReward(manual && !existing ? null : dest);
        if (manual) editingReward.id = ref;
        $('meso').value = fmt(a.amount);
        if (!$('loot').value)
          $('loot').value = (
            '분배 · ' +
            data.items
              .map((i) => i.name.trim())
              .filter(Boolean)
              .join(', ')
          )
            .replace(/ · $/, '')
            .slice(0, 200);
        moneyPreview();
      },
    );
    function pick() {
      const who = $('spForm').querySelector('[data-ref="recipient"]').value;
      const kind = $('spForm').querySelector('[data-ref="category"]').value;
      return { amount: answer.rows.find((r) => r.id === who)[kind] };
    }
    function showAmount() {
      $('spRecordHint').textContent = fmt(pick().amount) + ' 메소';
    }
    $('spForm').onchange = showAmount;
    showAmount();
  }
  async function importParty() {
    const api = RaidAccess.party;
    dialog('공대 불러오기', '<p>공대 목록을 확인하고 있어요.</p>');
    const title = $('splitTitle');
    try {
      const { teams } = await api({ action: 'list' });
      if (!modal.open || title !== $('splitTitle')) return;
      if (!teams.length) throw Error('공대 탭에서 공대를 먼저 만들어 주세요.');
      dialog(
        '공대 불러오기',
        pair(
          '공대 선택',
          dropdown(
            '불러올 공대',
            'import',
            teams.map((t) => [t.id, t.title]),
            teams[0].id,
          ),
        ) +
          '<p>공대장이 관리하는 명단의 닉네임만 이 브라우저에 복사합니다. 현재 인원과 비율은 교체되고 비용 부담자는 판매금으로 초기화됩니다. 원본 명단은 바뀌지 않아요.</p>',
        '명단 교체',
        async (form) => {
          const a = await api({ action: 'view', team: form.querySelector('select').value });
          if (!form.isConnected || !modal.open) return;
          if (!a.isLeader) throw Error('전체 명단은 공대장만 불러올 수 있어요.');
          data.people = a.members.map((m) => person(m.nick));
          data.holder = data.people[a.members.findIndex((m) => m.id === a.mine)].id;
          data.costs.forEach((c) => (c.payer = 'pool'));
          changed();
        },
      );
    } catch (err) {
      if (title === $('splitTitle') && modal.open)
        dialog('공대 불러오기', '<p>' + h(err.message) + '</p>' + btn('party', '공대 탭 열기'));
    }
  }
  function dropPerson(i) {
    const p = data.people[i];
    if (!p || data.people.length < 2) return;
    if (data.costs.some((c) => c.payer === p.id && hasAmount(c.amount)))
      return dialog(
        '비용 부담자 확인',
        '<p>먼저 낸 비용이 있어요. 비용 부담자를 변경한 뒤 명단에서 빼 주세요.</p>',
      );
    function remove() {
      data.people.splice(i, 1);
      if (data.holder === p.id) data.holder = data.people[0].id;
      data.costs.forEach((c) => {
        if (c.payer === p.id) c.payer = 'pool';
      });
    }
    if (p.name.trim() || p.id === data.holder)
      ask(
        '분배 인원 변경',
        rowName(p, i) + ' 님을 이번 분배에서 제외할까요? 공대 명단은 유지됩니다.',
        '제외',
        remove,
      );
    else {
      remove();
      changed();
    }
  }
  function hasAmount(s) {
    return !/^0*$/.test(s.replaceAll(',', '').trim());
  }
  function action(ev) {
    const b = ev.target.closest('button[data-sp]');
    if (!b) return;
    const [which, k] = b.dataset.sp.split(':'),
      i = Number(k);
    switch (which) {
      case 'close':
        return modal.close();
      case 'fees':
        return fees();
      case 'reset':
        return ask(
          '정산 초기화',
          '판매 내역, 비용과 분배 명단을 비웁니다. 수수료 설정과 이미 저장한 보상은 유지돼요.',
          '초기화',
          () => {
            data = initial(data.fees);
          },
        );
      case 'item':
        data.items.push(item());
        break;
      case 'cost':
        data.costs.push(cost(data.costs.length ? '기타 비용' : '가위값'));
        break;
      case 'person':
        data.people.push(person());
        break;
      case 'minus':
        return dropPerson(data.people.length - 1);
      case 'dropPerson':
        return dropPerson(i);
      case 'dropItem':
      case 'dropCost': {
        const group = which === 'dropItem' ? data.items : data.costs;
        if (hasAmount(group[i].amount))
          return ask('항목 삭제', '입력한 금액과 항목을 지울까요?', '삭제', () => group.splice(i, 1));
        group.splice(i, 1);
        break;
      }
      case 'import':
        return importParty();
      case 'party':
        modal.close();
        $('partyTab').click();
        return;
      case 'copy':
        return copy();
      case 'reward':
        return record();
      default:
        return;
    }
    changed();
    const section = { item: 'items', cost: 'costs', person: 'people' }[which];
    if (section)
      root
        .querySelector(
          '[data-ref="' +
            section +
            '.' +
            (data[section].length - 1) +
            '.' +
            (section === 'costs' ? 'label' : 'name') +
            '"]',
        )
        ?.focus();
  }
  root.addEventListener('click', action);
  modal.addEventListener('click', action);
  return {
    open() {
      data ??= read();
      draw();
    },
  };
})();
