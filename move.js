'use strict';
// 이동 중에는 미리보기만 표시합니다. 기존 편집 폼의 저장을 거쳐야 데이터가 바뀝니다.
function enableScheduleDrag(board, readRows, readAxis, edit) {
  let drag = null,
    frame = 0,
    blockClick = false;
  function overlay(className) {
    const node = document.createElement('div');
    node.className = className;
    node.setAttribute('aria-hidden', 'true');
    document.body.append(node);
    return node;
  }
  function begin(ev) {
    if (!ev.isPrimary || ev.button !== 0 || drag) return;
    blockClick = false;
    const button =
      ev.target.closest('.raid .event, .listRaid .handle') ||
      (ev.pointerType === 'mouse' && ev.target.closest('.listRaid .event'));
    if (!button) return;
    const row = readRows().find((r) => r.id === (button.dataset.edit || button.dataset.handle));
    if (!row) return;
    const card = button.parentElement;
    const list = card.classList.contains('listRaid');
    const axis = list ? null : readAxis();
    const track = list ? null : card.closest('.track');
    drag = {
      button,
      card,
      row,
      list,
      axis,
      id: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      startX: ev.clientX,
      startY: ev.clientY,
      active: false,
      proposal: null,
      offset: list ? 0 : ev.clientY - track.getBoundingClientRect().top - axis.y(Schedule.mins(row.start)),
    };
    button.setPointerCapture(ev.pointerId);
  }
  function activate(d) {
    d.active = true;
    d.card.classList.add('moving');
    document.body.classList.add('dragging');
    d.badge = overlay('moveBadge');
    d.badge.style.setProperty('--tone', BOSSES[d.row.boss].color);
    if (d.list) {
      d.bar = overlay('dayPicker');
      d.bar.style[d.y < innerHeight / 2 ? 'bottom' : 'top'] = '12px';
      d.bar.innerHTML =
        '<div>이동할 요일에 놓으세요</div><div class="dropDays">' +
        DAYS.map((day) => '<span>' + day + '</span>').join('') +
        '</div>';
    } else {
      d.tracks = [...board.querySelectorAll('.track')];
      d.scroller = board.querySelector('.scroller');
      d.ghost = overlay('moveGhost');
      d.ghost.style.setProperty('--tone', BOSSES[d.row.boss].color);
    }
    frame = requestAnimationFrame(scrollEdges);
  }
  function listPreview(d) {
    const rect = d.bar.querySelector('.dropDays').getBoundingClientRect();
    let index = -1;
    if (d.x >= rect.left && d.x < rect.right && d.y >= rect.top - 14 && d.y <= rect.bottom + 8) {
      index = Math.floor((7 * (d.x - rect.left)) / rect.width);
    } else {
      const day = document.elementFromPoint(d.x, d.y)?.closest('.listDay');
      if (day) index = Number(day.dataset.day);
    }
    d.bar.querySelectorAll('span').forEach((node, i) => node.classList.toggle('hoverDay', i === index));
    board
      .querySelectorAll('.listDay')
      .forEach((node) => node.classList.toggle('hoverDay', Number(node.dataset.day) === index));
    return index < 0 ? null : Schedule.move(d.row, index, Schedule.mins(d.row.start));
  }
  function weekPreview(d) {
    const rail = d.scroller.querySelector('.rail').getBoundingClientRect();
    const bound = d.scroller.getBoundingClientRect();
    const index = d.tracks.findIndex((track) => {
      const r = track.getBoundingClientRect();
      return (
        d.x >= Math.max(r.left, rail.right) &&
        d.x < Math.min(r.right, bound.right) &&
        d.y >= r.top - 15 &&
        d.y <= r.bottom + 15
      );
    });
    d.ghost.hidden = index < 0;
    if (index < 0) return null;
    const r = d.tracks[index].getBoundingClientRect();
    const m = d.axis.at(d.y - r.top - d.offset);
    const next = Schedule.move(d.row, index, m);
    const y = d.axis.y(Schedule.mins(next.start));
    const bottom = d.axis.y(Schedule.visualEnd(next));
    const left = Math.max(rail.right, r.left);
    Object.assign(d.ghost.style, {
      top: r.top + y + 2 + 'px',
      left: left + 4 + 'px',
      width: Math.max(0, Math.min(bound.right, r.right) - left - 8) + 'px',
      height: Math.max(12, bottom - y - 4) + 'px',
    });
    return next;
  }
  function preview(d) {
    d.proposal = d.list ? listPreview(d) : weekPreview(d);
    const p = d.proposal;
    d.badge.textContent = p ? DAYS[p.day] + '요일  ' + Presets.title(p) : '놓으면 취소';
    d.badge.hidden = !!d.list;
    if (!d.list) {
      d.badge.style.left =
        Math.max(6, Math.min(innerWidth - d.badge.offsetWidth - 6, d.x - d.badge.offsetWidth / 2)) + 'px';
      d.badge.style.top = (d.y < 70 ? d.y + 28 : d.y - 56) + 'px';
    }
  }
  function scrollEdges() {
    const d = drag;
    if (!d?.active) return;
    if (!d.card.isConnected) return finish(false);
    if (!d.list) {
      const rect = d.scroller.getBoundingClientRect();
      const dx = d.x > rect.right - 30 ? 10 : d.x < rect.left + 85 ? -10 : 0;
      const dy = d.y > innerHeight - 42 ? 9 : d.y < 42 ? -9 : 0;
      if (dx) d.scroller.scrollLeft += dx;
      if (dy) window.scrollBy(0, dy);
      if (dx || dy) preview(d);
    }
    frame = requestAnimationFrame(scrollEdges);
  }
  function finish(save) {
    const d = drag;
    if (!d) return;
    drag = null;
    cancelAnimationFrame(frame);
    if (d.button.hasPointerCapture(d.id)) d.button.releasePointerCapture(d.id);
    if (!d.active) return;
    blockClick = true;
    document.body.classList.remove('dragging');
    d.card.classList.remove('moving');
    board.querySelectorAll('.hoverDay').forEach((n) => n.classList.remove('hoverDay'));
    d.badge.remove();
    d.ghost?.remove();
    d.bar?.remove();
    const p = d.proposal;
    if (save && p && d.card.isConnected && (d.row.day !== p.day || d.row.start !== p.start)) edit(d.row, p);
  }
  board.addEventListener('pointerdown', begin);
  board.addEventListener('pointermove', (ev) => {
    const d = drag;
    if (!d || d.id !== ev.pointerId) return;
    d.x = ev.clientX;
    d.y = ev.clientY;
    if (!d.active) {
      if (Math.hypot(d.startX - d.x, d.startY - d.y) < 6) return;
      activate(d);
    }
    preview(d);
  });
  board.addEventListener('pointerup', (ev) => {
    if (drag?.id !== ev.pointerId) return;
    if (drag.active) {
      drag.x = ev.clientX;
      drag.y = ev.clientY;
      preview(drag);
    }
    finish(true);
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    board.addEventListener(type, (ev) => {
      if (drag?.id === ev.pointerId) finish(false);
    });
  window.addEventListener('blur', () => finish(false));
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') finish(false);
  });
  board.addEventListener(
    'click',
    (ev) => {
      if (blockClick && ev.detail) {
        ev.stopImmediatePropagation();
        ev.preventDefault();
        blockClick = false;
      }
    },
    true,
  );
}
