'use strict';
const Calculator = (() => {
  const h = escapeHtml,
    fmt = Split.fmt,
    root = $('splitPage'),
    modal = $('splitModal'),
    settingsKey = 'planet-raid.split.preferences.v1';
  let key = Split.draftKey();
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
  const person = (name = '', way = 'mail') => ({ id: crypto.randomUUID(), name, weight: '1', way });
  function initial(fees = Split.defaults(), defaultWay = 'mail') {
    const people = [person('나', defaultWay), person('', defaultWay), person('', defaultWay)];
    return {
      key: crypto.randomUUID(),
      items: [item()],
      costs: [cost()],
      people,
      defaultWay,
      holder: people[0].id,
      leader: people[0].id,
      mode: 'individual',
      fees,
    };
  }
  function preferences() {
    try {
      const pref = JSON.parse(localStorage.getItem(settingsKey) || localStorage.getItem(Split.draftKey()));
      if (pref?.fees) {
        Split.settings(pref.fees);
        return pref;
      }
    } catch {}
    return {};
  }
  function read() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved?.people?.length && saved?.items?.length && saved?.costs && saved.fees && saved.key) {
        Split.settings(saved.fees);
        const pref = preferences();
        if (['mail','trade','free'].includes(pref.defaultWay)) saved.defaultWay = pref.defaultWay;
        else if (!['mail','trade','free'].includes(saved.defaultWay)) saved.defaultWay = 'mail';
        if (saved.leader == null) saved.leader = Split.leaderId(saved);
        return saved;
      }
    } catch {}
    const pref = preferences();
    return initial(pref.fees, pref.defaultWay);
  }
  let data, answer;
  const rowName = (p) => Split.displayName(data, p);
  const btn = (action, text, cls = '', extra = '') =>
    `<button type="button" class="${cls}" data-sp="${action}" ${extra}>${text}</button>`;
  const del = (action, label) =>
    btn(action, icon('close'), 'spDel', 'aria-label="' + h(label) + ' 삭제" title="삭제"');
  const field = (label, ref, value, placeholder = '', kind = 'text', extra = '') =>
    `<input aria-label="${h(label)}" data-ref="${ref}" class="${kind === 'text' ? '' : 'spNum'}" placeholder="${h(placeholder)}" value="${h(value)}" ${kind !== 'text' ? 'inputmode="' + kind + '"' : ''} ${extra}>`;
  const numeric = (l, r, v) => field(l, r, v, '0', 'numeric', 'data-money maxlength="36"') + '<small class="spKorean"></small>';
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
  function rememberPreferences() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify({defaultWay:data.defaultWay,fees:data.fees}));
    } catch { $('spStorage').textContent = '설정을 브라우저에 저장할 수 없어요.'; }
  }
  function setError(msg) {
    $('spWarning').textContent = msg;
    $('spWarning').hidden = !msg;
  }
  function draw(keepPrivate = false) {
    const expanded = keepPrivate && $('spPrivate')?.open;
    const context = data.context;
    $('spContext').hidden = !context;
    $('spContext').innerHTML = context
      ? '<div><strong>' + h(context.label) + '</strong></div>' +
        (context.team ? btn('import', '연결 공대 불러오기') : '') + btn('general','일반 정산 열기')
      : '';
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
 ${pair('송금 방식 일괄 적용', dropdown('송금 방식 일괄 적용', 'allWays', [['', '개별 선택'], ...methods(['mail', 'trade', 'free'])], ''))}
 <div class="spStep">${btn('minus', '−', '', 'aria-label="인원 줄이기"' + (data.people.every(p => Split.privateRow(data, p.id)) ? ' disabled' : ''))}<b>${data.people.length}명</b>${btn('person', '+', '', 'aria-label="인원 늘리기"')}</div>
 </div>
 <div class="spPreference">${pair('기본 송금 방식', dropdown('기본 송금 방식', 'defaultWay', methods(['mail', 'trade', 'free']), data.defaultWay))}<span>새 인원과 다음 정산부터 적용</span></div>
 ${data.mode === 'shared' ? '<p class="spNote">수수료를 뺀 순수익을 분배 비율에 맞춰요.</p>' : ''}
 <div class="spPolicy">${h('직거래 ' + data.fees.trade + '% · 택배 ' + data.fees.mail + '% · ' + fmt(Split.money(data.fees.threshold)) + ' 메소부터 적용 · 택배 기본료 ' + fmt(Split.money(data.fees.postage)) + ' 메소')} ${btn('fees', '변경', 'spLink')}</div>`;
    const columns = `<div class="spRow spCols"><span>닉네임</span><span>비율</span><span>받는 방식</span><span>지출 보전</span><span>입력할 금액</span><span>분배 수수료</span><span>실수령액</span><span>순수익</span></div>`;
    const member = (p, i) => {
          const ref = 'people.' + i + '.',
            label = Split.privateRow(data, p.id)
              ? (p.id === data.holder ? '판매금 보유자 ' : '공대장 ')
              : '공대원 ' + (data.people.slice(0, i + 1).filter(m => !Split.privateRow(data, m.id)).length) + ' ';
          const held = data.holder === p.id;
          return `<div class="spRow ${held ? 'spHolder' : ''}">
 ${pair('닉네임', field(label + '닉네임', ref + 'name', p.name, label.trim(), 'text', 'maxlength="20"'))}
 ${pair('비율', field(label + '비율', ref + 'weight', p.weight, '1', 'decimal', 'maxlength="9"'))}
 ${held ? '<div class="spHeld">직접 보유</div>' : pair('받는 방식', dropdown(label + '받는 방식', ref + 'way', methods(['mail', 'trade', 'free']), p.way))}
 <div class="spRowResult" id="spResult${i}"></div>
 ${data.people.length > 1 ? del('dropPerson:' + i, label + '명단') : ''}
 </div>`;
    };
    const visible = [], personal = [];
    data.people.forEach((p, i) => (Split.privateRow(data, p.id) ? personal : visible).push(member(p, i)));
    $('spMembers').innerHTML = visible.length ? columns + visible.join('') : '<p class="spNote">송금할 공대원을 추가하세요.</p>';
    const fixed = data.people.some(p => p.id === data.mine);
    $('spPersonal').innerHTML = `<details id="spPrivate" ${expanded ? 'open' : ''}>
      <summary>내 정산 상세</summary>
      <div class="spPersonalSettings">
        ${pair('판매금 보유자', dropdown('판매금 보유자', 'holder', participantOptions, data.holder))}
        ${pair('공대장', dropdown('공대장', 'leader', [['', '보유자와 동일'], ...participantOptions], fixed ? data.mine : data.leader, fixed ? 'disabled' : ''))}
      </div>
      ${columns}${personal.join('')}
      <div id="spPrivateTotals"></div>
      <div id="spCheck"></div>
    </details>`;
    root.querySelectorAll('[data-money]').forEach(formatMoney);
    calculate();
  }
  function formatMoney(el) {
    const amount = Rewards.amount(el.value);
    if (amount !== null) el.value = Rewards.format(amount);
    moneyHint(el);
  }
  function moneyHint(el) {
    const amount = Rewards.amount(el.value);
    const hint = el.nextElementSibling;
    if (hint?.classList.contains('spKorean'))
      hint.textContent = amount === null ? '' : Rewards.korean(amount) + ' 메소';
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
    const recipients = x ? Split.recipients(data, x) : [];
    $('spCount').textContent = '송금 ' + recipients.length + '명 · 메소';
    const copyButton = root.querySelector('[data-sp="copy"]');
    copyButton.disabled = !valid || !recipients.length;
    copyButton.title = valid && !recipients.length ? '송금할 공대원이 없습니다.' : '';
    data.items.forEach((it, i) => {
      const a = x?.sales[i];
      $('spSale' + i).textContent =
        a && a.price && it.method !== 'net' ? '판매 수수료 ' + fmt(a.fee) + ' · 실수령 ' + fmt(a.net) : '';
    });
    const value = (n, subtract = false) => (n == null ? '–' : (subtract && n ? '−' : '') + fmt(n));
    const rem = x?.remainder;
    const shown = (k) => value(x ? recipients.reduce((sum, r) => sum + r[k], 0n) : null);
    $('spSummary').innerHTML = `<div class="spTotal"><span>공대원 실수령 합계</span><strong>${shown('received')}</strong></div>
      ${line('송금 입력액', shown('send'))}
      ${line('송금 수수료', shown('tax'))}
      ${line('택배 기본료', shown('postage'))}
      ${line('선지출 보전', shown('advance'))}
      ${line('공대원 순수익', shown('profit'), 'spOut')}`;
    $('spPrivateTotals').innerHTML =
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
      `<p>비율 1은 기본 몫, 2는 두 배, 0은 분배 제외</p>
 ${x?.advances ? '<p>순수익 = 실수령액 − 먼저 낸 비용</p>' : ''}
 ${rem ? '<p class="spRemainder">잔액 ' + fmt(rem) + ' 메소는 보유자 지갑에 남아요.</p>' : ''}
 ${x?.rows.some((r) => r.profit < 0n) ? '<p class="spNegative">비용보다 적게 받는 공대원이 있습니다. 수수료 부담 방식을 확인하세요.</p>' : ''}
 ${valid ? '<details class="spProof"><summary>정산 검산</summary>총 순수익 ' + fmt(x.profit) + ' + 비용 ' + fmt(x.cost) + ' + 전체 수수료 ' + fmt(x.saleFee + x.transferFee + x.postage) + ' + 잔액 ' + fmt(x.remainder) + ' = ' + fmt(x.gross) + ' 메소</details>' : ''}`;
  }
  function update(el) {
    const ref = el.dataset.ref;
    if (!ref) return;
    const [group, i, prop] = ref.split('.');
    if (group === 'allWays') {
      if (el.value) data.people.forEach((p) => (p.way = el.value));
    } else if (prop) data[group][Number(i)][prop] = el.value;
    else data[group] = el.value;
    if (group === 'defaultWay') rememberPreferences();
    save();
    if (el.tagName === 'SELECT') draw(true);
    else calculate();
  }
  root.addEventListener('input', (e) => {
    if (e.target.hasAttribute('data-money')) {
      Rewards.moneyInput(e.target, e);
      moneyHint(e.target);
    }
    if (e.target.tagName === 'INPUT') update(e.target);
  });
  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.tagName === 'SELECT') update(el);
    if (el.hasAttribute('data-money')) formatMoney(el);
    if (el.dataset.ref?.match(/^people\.\d+\.name$/)) {
      const names = peopleOptions();
      for (const select of root.querySelectorAll('select[data-ref="holder"],select[data-ref="leader"],select[data-ref$=".payer"]')) {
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
    modal.querySelectorAll('[data-money]').forEach(formatMoney);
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
      pair(title, numericVal ? numeric(title, k, f[k]) : field(title, k, f[k], '0', 'decimal', 'required maxlength="24"'));
    dialog(
      '수수료 설정',
      `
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
 <p>기준액부터 전체 금액에 요율 적용 · 택배 기본료는 송금 시에만 부과</p>`,
      '설정 저장',
      (form) => {
        const next = Object.fromEntries(
          [...form.querySelectorAll('[data-ref]')].map((el) => [el.dataset.ref, el.value]),
        );
        Split.settings(next);
        data.fees = next;
        rememberPreferences();
        changed();
      },
    );
  }

  function drawStatement(canvas, sheet) {
    // 실측 너비를 기준으로 금액과 긴 닉네임까지 한 장에 배치한다.
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('이미지 미지원');
    const W = 1200;
    const mint = '#6ae2bc', white = '#f6f7ff', dim = '#bdc6dc';
    const titleH = sheet.context ? 176 : 132;
    const tableY = titleH + 10;
    const footY = tableY + 68 + sheet.rows.length * 102;
    const H = footY + 24;
    const scale = Math.min(1, 15000 / H, Math.sqrt(15000000 / W / H));
    if (scale < 0.45) throw Error('이미지 한도 초과');
    canvas.width = Math.ceil(W * scale);
    canvas.height = Math.ceil(H * scale);
    ctx.scale(scale, scale);
    function box(x, y, w, height, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, height);
    }
    function label(str, x, y, size, width, color = white, right = false, strong = false) {
      ctx.font = (strong ? 'bold ' : '') + size + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      ctx.fillStyle = color;
      ctx.textAlign = right ? 'right' : 'left';
      ctx.fillText(str, x, y, width);
    }
    box(0, 0, W, H, '#131722');
    box(0, 0, W, 8, mint);
    label('PLANET RAID', 48, 55, 24, 330, mint, false, true);
    label(sheet.title, 48, 109, 42, 560, white, false, true);
    label(sheet.count, W - 48, 105, 27, 560, dim, true);
    if (sheet.context) label(sheet.context, 48, 151, 27, W - 96);
    box(32, tableY, W - 64, 60, '#2a3043');
    const edges = [552, 853, W - 48];
    label('공대원', 48, tableY + 40, 24, 215, dim);
    ['입력할 금액', '실수령액', '순수익'].forEach((title, i) => label(title, edges[i], tableY + 40, 24, 260, dim, true));
    sheet.rows.forEach((r, i) => {
      const y = tableY + 60 + i * 102;
      box(32, y, W - 64, 100, i % 2 ? '#191e2c' : '#1e2435');
      label(r.name, 48, y + 43, 30, 230, white, false, true);
      [r.send, r.received, r.profit].forEach((value, j) =>
        label(value, edges[j], y + 43, 28, j === 0 ? 251 : 284, j === 1 ? mint : white, true, true));
      label(r.info, 48, y + 81, 23, W - 96, dim);
    });
  }
  function copy() {
    if (!answer) return;
    $('spPrivate').open = false;
    const current = Split.statement(data, answer);
    if (!current.rows.length) return dialog('공대원 송금표', '<p>송금할 공대원이 없습니다.</p>');
    dialog('공대원 송금표', `
      <div class="spPreview"><canvas id="spImage" aria-label="정산 이미지 미리보기"></canvas></div>
      <details id="spPlain"><summary>텍스트 미리보기</summary><textarea id="spText" aria-label="정산 결과" readonly></textarea></details>
      <div class="spShareButtons">
        <button type="button" id="spCopyText">텍스트 복사</button>
        <button type="button" id="spDownload">이미지 저장</button>
        <button type="button" class="primary" id="spCopyImage">이미지 복사</button>
      </div>
      <p id="spShareStatus" role="status"></p>`);
    const canvas = $('spImage'), status = $('spShareStatus'), text = $('spText');
    text.value = current.text;
    try {
      drawStatement(canvas, current);
    } catch {
      canvas.hidden = true;
      $('spPlain').open = true;
      status.textContent = '이미지를 만들 수 없어요. 텍스트 복사를 이용하세요.';
    }
    $('spCopyImage').disabled = $('spDownload').disabled = canvas.hidden;
    $('spCopyText').onclick = async () => {
      try {
        await navigator.clipboard.writeText(text.value);
        status.textContent = '정산 내용을 복사했어요.';
      } catch {
        $('spPlain').open = true;
        text.focus();
        text.select();
        status.textContent = '선택한 텍스트를 직접 복사하세요.';
      }
    };
    const png = () => new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(Error('PNG 변환 실패')), 'image/png'));
    $('spCopyImage').onclick = async () => {
      try {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw Error();
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
        status.textContent = '이미지를 복사했어요.';
      } catch {
        status.textContent = '이 브라우저에서는 이미지를 복사할 수 없어요. 이미지 저장을 이용하세요.';
      }
    };
    $('spDownload').onclick = async () => {
      const sheet = current;
      try {
        const link = document.createElement('a');
        link.download = 'PlanetRaid-' + sheet.title + '-' + S.date(Date.now()) + '.png';
        link.href = URL.createObjectURL(await png());
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } catch {
        status.textContent = '이미지를 저장하지 못했어요. 텍스트 복사를 이용하세요.';
      }
    };
  }
  function record() {
    const w = data.context?.w ?? week;
    const ref = 'split-' + data.key;
    const existing = db.rewards?.[Rewards.key(w, ref)];
    const linked = data.context?.id;
    const records = S.events(db, w).filter((e) => e.id === linked || !db.rewards?.[Rewards.key(w, e.id)]);
    const selected = records.some(e=>e.id===linked) ? linked : ref;
    const targets = [
      [ref, existing ? '기존 분배 수입 수정' : '별도 보상으로 기록'],
      ...records.map((e) => [e.id, dayText(e.from) + ' ' + e.start + ' ' + e.job + ' ' + e.boss +
        (e.party ? ' · ' + e.party.title : '') + (db.rewards?.[Rewards.key(w,e.id)] ? ' · 기존 보상 수정' : '')]),
    ];
    dialog(
      '내 수입 기록',
      `<p>${S.md(w)} – ${S.md(w + 6 * S.day)} · 내 시간표에서 선택한 주</p>
 ${pair('내 닉네임', dropdown('내 닉네임', 'recipient', peopleOptions(), data.people.some(p => p.id === data.mine) ? data.mine : data.holder))}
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
 ${pair('기록 대상', dropdown('기록 대상', 'reward', targets, selected))}
 <div id="spRecordHint"></div>
 <p>기존 기록을 선택하면 금액이 갱신돼요.</p>`,
      '보상 기록 열기',
      (form) => {
        const a = pick();
        if (a.amount < 0n || a.amount.toString().length > 18)
          throw Error('보상은 0 이상 18자리 이하로 기록할 수 있어요.');
        const dest = form.querySelector('[data-ref="reward"]').value;
        modal.close();
        if (week !== w) { week = w; render(); }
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
            [['', '공대 선택'], ...teams.map((t) => [t.id, t.title])],
            data.context?.team ? teams.find(t=>t.id===data.context.team)?.id || '' : teams[0].id,
          ),
        ) +
          '<p>현재 명단과 비율을 교체하고 비용 부담자를 판매금으로 초기화해요.</p>',
        '명단 교체',
        async (form) => {
          const chosen = form.querySelector('select').value;
          if (!chosen) throw Error('공대를 선택하세요.');
          const a = await api({ action: 'view', team: chosen });
          if (!form.isConnected || !modal.open) return;
          if (!a.isLeader) throw Error('전체 명단은 공대장만 불러올 수 있어요.');
          data.people = a.members.map((m) => person(m.nick, data.defaultWay));
          data.holder = data.people[a.members.findIndex((m) => m.id === a.mine)].id;
          data.mine = data.leader = data.holder;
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
      if (data.mine === p.id) delete data.mine;
      if (data.leader === p.id) data.leader = '';
      data.costs.forEach((c) => {
        if (c.payer === p.id) c.payer = 'pool';
      });
    }
    if (p.name.trim() || Split.privateRow(data, p.id))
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
      case 'general':
        key = Split.draftKey();
        data = read();
        draw();
        return;
      case 'reset':
        return ask(
          '정산 초기화',
          '판매 내역, 비용과 명단을 비웁니다. 설정과 보상 기록은 유지돼요.',
          '초기화',
          () => {
            const context = data.context;
            data = initial(data.fees, data.defaultWay);
            if (context) data.context = context;
          },
        );
      case 'item':
        data.items.push(item());
        break;
      case 'cost':
        data.costs.push(cost(data.costs.length ? '기타 비용' : '가위값'));
        break;
      case 'person':
        data.people.push(person('', data.defaultWay));
        break;
      case 'minus':
        return dropPerson(data.people.findLastIndex(p => !Split.privateRow(data, p.id)));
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
  modal.addEventListener('input', (ev) => {
    if (ev.target.hasAttribute('data-money')) {
      Rewards.moneyInput(ev.target, ev);
      moneyHint(ev.target);
    }
  });
  return {
    open() {
      data ??= read();
      draw();
    },
    forEvent(e) {
      key = Split.draftKey(e);
      data = read();
      data.context = {
        id: e.id, w: e.w, team: e.party?.id,
        shareLabel: [S.date(e.w + e.day*S.day), e.start, e.boss].filter(Boolean).join(' · '),
        label: [S.date(e.w + e.day*S.day), e.start, e.party?.title, e.boss].filter(Boolean).join(' · '),
      };
      draw();
      save();
    },
  };
})();
