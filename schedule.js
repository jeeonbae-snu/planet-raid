// 주의 시작은 KST 월요일 00:00의 실제 UTC 밀리초입니다.
// KST는 고정 UTC+9입니다. 브라우저가 다른 시간대여도 시간표는 동일합니다.
const Schedule = (() => {
  const minute = 60000,
    day = 1440 * minute,
    week = 7 * day,
    zone = 540 * minute;
  const pad = (n) => String(n).padStart(2, '0');
  function mins(value) {
    const [h, m] = value.split(':').map(Number);
    return h * 60 + m;
  }
  const time = (n) => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
  const date = (t) => new Date(t + zone).toISOString().slice(0, 10);
  const md = (t) => date(t).slice(5).replace('-', '.');
  const weekday = (t) => (new Date(t + zone).getUTCDay() + 6) % 7;
  const monday = (t) => Math.floor((t + zone) / day) * day - zone - weekday(t) * day;
  const duration = (n) =>
    (n >= 60 ? Math.floor(n / 60) + '시간 ' : '') + (n % 60 || !n ? (n % 60) + '분' : '');
  function endTime(start, end) {
    const a = mins(start),
      b = mins(end);
    return time(b < a ? b + 1440 : b);
  }
  // 종료 미정은 시작 시점만 갖는다. 화면에서만 카드의 표시 공간을 확보한다.
  const visualEnd = (e) => e.end === null ? mins(e.start) + 40 : mins(e.end);
  const minutes = (e) => e.end === null ? 0 : mins(e.end) - mins(e.start);
  const overlaps = (a, b) => a.from === b.from || (a.from < b.to && b.from < a.to);
  function span(event, w) {
    const base = w + event.day * day;
    return { from: base + mins(event.start) * minute, to: base + mins(event.end ?? event.start) * minute };
  }
  // 특정 주의 변경이나 삭제(null)는 기본 반복 일정에 덮어씁니다.
  function events(db, w) {
    const key = date(w);
    const changes = db.changes[key] || {};
    const rows = new Map(db.series.filter((e) => !e.since || e.since <= key).map((e) => [e.id, e]));
    for (const [id, item] of Object.entries(changes)) {
      if (item) rows.set(id, item);
      else rows.delete(id);
    }
    return [...rows.values()]
      .map((e) => ({ ...e, ...span(e, w), w, done: !!db.done[key + '/' + e.id] }))
      .sort((a, b) => a.from - b.from);
  }
  // 일요일 자정 이후 일정과 다음 주 월요일 미리 알림도 검사한다.
  const nearbyEvents = (db, w) => [-week, 0, week].flatMap(delta => events(db, w + delta));
  const offsets = lead => lead ? [lead, 0] : [0];
  function dueAlerts(db, lastCheck, now) {
    // 일정과 알림은 분 단위다. 탭이 잠들었다 깨어나면 현재 분의 알림만 한 번 보낸다.
    if (!db.alarm || now <= lastCheck || Math.floor(lastCheck / minute) === Math.floor(now / minute)) return [];
    const leads = offsets(db.lead), due = [];
    for (const event of nearbyEvents(db, monday(now))) {
      if (event.done || (event.end !== null && event.to <= now)) continue;
      for (const lead of leads) {
        const t = event.from - lead * minute;
        if (lastCheck < t && t <= now && now - t < minute) due.push({ event, lead });
      }
    }
    return due;
  }
  function target(db, now) {
    const w = monday(now);
    let next = null;
    const lastChange = Math.max(
      w,
      ...Object.keys(db.changes).map((d) => Date.parse(d + 'T00:00:00+09:00')),
      ...db.series.filter((e) => e.since).map((e) => Date.parse(e.since + 'T00:00:00+09:00')),
    );
    const lastDone = Math.max(
      w,
      ...Object.keys(db.done).map((d) => Date.parse(d.slice(0, 10) + 'T00:00:00+09:00')),
    );
    const limit = Math.max(lastChange, lastDone) + 2 * week;
    for (let start = w - week; start <= limit; start += week) {
      next = events(db, start).find((e) => !e.done && e.to > now);
      if (next) break;
    }
    return next;
  }
  const stamp = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const icsEscape = (str) => str.replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  function fold(line) {
    // RFC 5545 줄 길이는 글자 수가 아닌 UTF-8 바이트 수로 계산합니다.
    const encoder = new TextEncoder();
    let count = 0,
      out = '';
    for (const c of line) {
      const size = encoder.encode(c).length;
      if (count + size > 75) {
        out += '\r\n ';
        count = 1;
      }
      out += c;
      count += size;
    }
    return out;
  }
  function calendar(rows, lead, now = Date.now()) {
    const buf = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'CALSCALE:GREGORIAN',
      'PRODID:-//Planet Raid//Weekly KO//EN',
    ];
    for (const e of rows) {
      const title = icsEscape([e.party?.title, e.job, e.boss].filter(Boolean).join(' · '));
      buf.push(
        'BEGIN:VEVENT',
        'UID:' + date(e.w) + '-' + e.id + '@planet-raid.local',
        'DTSTAMP:' + stamp(now),
        'DTSTART:' + stamp(e.from),
        ...(e.end === null ? [] : ['DTEND:' + stamp(e.to)]),
        'SUMMARY:' + title,
      );
      if (e.memo) buf.push('DESCRIPTION:' + icsEscape(e.memo));
      for (const offset of lead)
        buf.push(
          'BEGIN:VALARM',
          'TRIGGER:' + (offset ? '-PT' + offset + 'M' : 'PT0M'),
          'ACTION:DISPLAY',
          'DESCRIPTION:' + title,
          'END:VALARM',
        );
      buf.push('END:VEVENT');
    }
    buf.push('END:VCALENDAR');
    return buf.map(fold).join('\r\n') + '\r\n';
  }
  // 시간이 비어 있는 구간은 온전한 시간 단위로 접습니다.
  function axis(rows, full = false) {
    const start = full ? 0 : Math.min(...rows.map((e) => Math.floor(mins(e.start) / 60) * 60));
    const end = Math.max(full ? 1500 : 0, ...rows.map((e) => Math.ceil(visualEnd(e) / 30) * 30));
    const slots = [];
    for (let t = start; t < end; t += 60) {
      const to = Math.min(t + 60, end);
      const empty = !full && !rows.some((e) => mins(e.start) < to && visualEnd(e) > t);
      const prev = slots.at(-1);
      if (empty && prev?.empty) prev.to = to;
      else slots.push({ t, to, empty });
    }
    let height = 0;
    for (const s of slots) {
      s.gap = s.empty && s.to - s.t >= 120;
      s.y = height;
      s.h = s.gap ? 28 : (s.to - s.t) * 1.4;
      height += s.h;
    }
    const y = (val) => {
      if (val >= end) return height;
      const s = slots.find((item) => item.to > val);
      return s.y + (s.h * (val - s.t)) / (s.to - s.t);
    };
    const at = (pixel) => {
      if (pixel <= 0) return start;
      if (pixel >= height) return end;
      const slot = slots.find((s) => s.y + s.h > pixel);
      return slot.t + ((pixel - slot.y) * (slot.to - slot.t)) / slot.h;
    };
    return { start, end, height, slots, y, at };
  }
  function move(e, dayIndex, rawMinutes) {
    const original = mins(e.start);
    const delta = Math.round((rawMinutes - original) / 10) * 10;
    const lastSlot = original >= 1440 ? 1490 : 1430;
    const next = Math.min(lastSlot + (original % 10), Math.max(original % 10, original + delta));
    return { day: dayIndex, start: time(next), end: e.end === null ? null : time(next + minutes(e)) };
  }
  return {
    minute,
    day,
    week,
    pad,
    mins,
    time,
    date,
    md,
    weekday,
    monday,
    duration,
    endTime,
    visualEnd,
    minutes,
    overlaps,
    span,
    events,
    nearbyEvents,
    offsets,
    dueAlerts,
    target,
    calendar,
    axis,
    move,
  };
})();
if (typeof module !== 'undefined') module.exports = Schedule;
