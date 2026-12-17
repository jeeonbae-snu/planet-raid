'use strict';
// 화면과 분리한 메소 정산. 메소는 정수, 요율은 0.01% 단위 정수로 처리합니다.
const Split = (() => {
  const SCALE = 10000n;
  const defaults = () => ({
    trade: '6',
    mail: '8',
    auction: '10',
    threshold: '100000',
    postage: '10000',
    round: 'down',
  });
  const sum = (list, fn) => list.reduce((total, v) => total + fn(v), 0n);
  const fmt = (n) => n.toLocaleString('ko-KR');
  function money(s, label = '금액') {
    s = String(s ?? '').trim();
    if (!s) return 0n;
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s) || s.replaceAll(',', '').length > 18)
      throw Error(label + '은 18자리 이하의 정수로 입력하세요.');
    return BigInt(s.replaceAll(',', ''));
  }
  function hundredths(s, type) {
    const text = String(s ?? '').trim();
    if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text))
      throw Error(type + '은 0 이상, 소수 둘째 자리까지 입력하세요.');
    const [a, b = ''] = text.split('.');
    return BigInt(a) * 100n + BigInt(b.padEnd(2, '0'));
  }
  function rate(s) {
    const n = hundredths(s, '수수료율');
    if (n >= SCALE) throw Error('수수료율은 100%보다 작아야 합니다.');
    return n;
  }
  function settings(f) {
    return {
      mail: rate(f.mail),
      trade: rate(f.trade),
      auction: rate(f.auction),
      postage: money(f.postage, '택배 기본료'),
      threshold: money(f.threshold, '수수료 적용 기준'),
      up: f.round === 'up',
    };
  }
  function commission(amount, r, up) {
    return (amount * r + (up ? SCALE - 1n : 0n)) / SCALE;
  }
  function charge(amount, way, f, custom) {
    if (way === 'net' || way === 'hold' || way === 'free') return 0n;
    if ((way === 'mail' || way === 'trade') && amount < f.threshold) return 0n;
    const r = way === 'custom' ? rate(custom) : f[way];
    if (typeof r !== 'bigint') throw Error('거래 방식을 확인하세요.');
    return commission(amount, r, f.up);
  }
  // 수수료를 뗀 후 target을 받는 최소 입력액. 면제 구간에서 해가 있으면 먼저 사용합니다.
  function grossFor(target, way, f) {
    if (target === 0n || way === 'hold' || way === 'free' || target < f.threshold) return target;
    const d = SCALE - f[way];
    return f.up ? (target * SCALE + d - 1n) / d : ((target - 1n) * SCALE) / d + 1n;
  }
  function calculate(model) {
    const f = settings(model.fees);
    const sales = model.items.map((it) => {
      const price = money(it.amount, '판매 금액');
      const fee = charge(price, it.method, f, it.rate);
      return { price, fee, net: price - fee };
    });
    const gross = sum(sales, (s) => s.price);
    const saleFee = sum(sales, (s) => s.fee);
    const net = gross - saleFee;
    const rows = model.people.map((p, i) => ({
      id: p.id,
      name: p.name.trim() || '공대원 ' + (i + 1),
      weight: hundredths(p.weight, '분배 비율'),
      way: p.id === model.holder ? 'hold' : p.way,
      advance: 0n,
    }));
    if (!rows.length || !rows.some((p) => p.id === model.holder)) throw Error('정산자를 선택하세요.');
    const denom = sum(rows, (r) => r.weight);
    if (denom === 0n) throw Error('한 명 이상에게 분배 비율을 입력하세요.');
    const expenses = model.costs.map((c) => {
      const amount = money(c.amount, '비용');
      const qty = money(c.qty, '수량');
      if (amount && (!qty || qty > 9999n)) throw Error('비용 수량은 1~9,999개로 입력하세요.');
      const value = qty * amount;
      if (c.payer !== 'pool') {
        const row = rows.find((r) => r.id === c.payer);
        if (!row) throw Error('비용을 먼저 낸 사람을 선택하세요.');
        row.advance += value;
      }
      return value;
    });
    const cost = sum(expenses, (n) => n);
    const advances = sum(rows, (r) => r.advance);
    const budget = net - cost;
    if (budget < 0n) throw Error('판매금이 비용보다 ' + fmt(-budget) + ' 메소 부족해요.');
    const balance = budget + advances;
    const post = (r, send) => (r.way === 'mail' && send > 0n ? f.postage : 0n);
    const shared = model.mode === 'shared';
    // 공통 부담에서는 실제 남는 수익의 비율을 맞춥니다. 먼저 낸 비용은 별도로 전액 돌려줍니다.
    function totalNeeded(pool) {
      return sum(rows, (r) => {
        const goal = (pool * r.weight) / denom + r.advance;
        const send = grossFor(goal, r.way, f);
        return send + post(r, send);
      });
    }
    let pool = budget;
    if (shared) {
      let lo = 0n,
        hi = budget;
      if (totalNeeded(0n) > balance)
        throw Error('선지출 비용과 송금 수수료를 모두 돌려주기에는 판매금이 부족해요.');
      while (lo < hi) {
        const mid = (lo + hi + 1n) / 2n;
        if (totalNeeded(mid) <= balance) lo = mid;
        else hi = mid - 1n;
      }
      pool = lo;
    }
    for (const r of rows) {
      const quota = (pool * r.weight) / denom + r.advance;
      const feeFixed = post(r, quota);
      if (!shared && feeFixed > 0n && feeFixed >= quota)
        throw Error(r.name + '의 몫이 택배 기본료 이하입니다. 직거래 또는 다른 방식을 선택하세요.');
      const send = shared ? grossFor(quota, r.way, f) : quota - feeFixed;
      const tax = charge(send, r.way, f);
      const received = send - tax;
      Object.assign(r, {
        send,
        postage: feeFixed,
        tax,
        received,
        profit: received - r.advance,
        spent: send + feeFixed,
      });
    }
    const postage = sum(rows, (r) => r.postage),
      transferFee = sum(rows, (r) => r.tax);
    const remainder = balance - sum(rows, (r) => r.spent);
    const profit = sum(rows, (r) => r.profit);
    const payout = sum(rows, (r) => (r.way === 'hold' ? 0n : r.spent));
    if (remainder < 0n || gross !== cost + profit + remainder + saleFee + postage + transferFee)
      throw Error('정산 합계가 맞지 않습니다. 입력값을 확인하세요.');
    return {
      gross,
      saleFee,
      net,
      cost,
      expenses,
      advances,
      budget,
      sales,
      rows,
      postage,
      transferFee,
      profit,
      payout,
      remainder,
      balance,
    };
  }
  return { defaults, money, fmt, settings, charge, grossFor, calculate };
})();
if (typeof module !== 'undefined') module.exports = Split;
