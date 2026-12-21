'use strict';
const Artwork = (() => {
  const kms = 'https://maplestory.io/api/KMS/389/';
  const portraits = {
    frog: 6500012, // 두꺼비 영주 변신 후
    ghost: 'https://www.maplezip.com/game-assets/monsters/yaoguai-dashi.png',
    stone: 8800000, // 익스트림은 자쿰 본체를 사용
    ember: 8800100,
    lion: 8840000,
    hardLion: 8840014,
    pink: 8820001,
    chaos: 8820101,
    crystal: 8810102, // 카오스 혼테일 머리 A. 본체 ID의 아이콘은 투명함
  };
  // 공개 페이지에 표시하는 정적 썸네일만 허용한다.
  const pictures = {
    leaf: 'item/4001126', clock: 'item/4000114', gold: 'item/5200002',
    coin: 'item/4001547', scissors: 'item/5520000', sword: 'item/1402046',
    cube: 'item/5062000', potion: 'item/2000005', snail: 'mob/100000',
    mushroom: 'mob/1210102', slime: 'mob/210100', yeti: 'mob/7130102', bean: 'mob/8820001',
    manji: 'npc/1022002', delivery: 'npc/9010009', operator: 'npc/9010000',
    warrior: 'npc/1022000', mage: 'npc/1032001', archer: 'npc/1012100',
    thief: 'npc/1052001', pirate: 'npc/1090000',
  };
  function picture(name) {
    return Object.hasOwn(pictures, name) ? thumbnail(kms + pictures[name] + '/icon') : '';
  }
  function gear(job, hand) {
    if (typeof module === 'undefined' && typeof ScrollSim === 'undefined') return '';
    const S = typeof module !== 'undefined' ? require('./scroll') : ScrollSim;
    const { id } = S.equipmentInfo(S.nameOf({ job, hand }));
    return `<i class="emblem" aria-hidden="true">${thumbnail(S.icon(id))}</i>`;
  }
  function scene(boss) {
    if (boss && Object.hasOwn(portraits, boss)) return thumbnail(bossUrl(boss));
    return ['snail', 'archer', 'mushroom', 'slime'].map(picture).join('');
  }
  function thumbnail(url) {
    return `<img class="mapleImage" src="${url}" alt="" aria-hidden="true" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy">`;
  }
  function bossUrl(name) {
    const id = portraits[name];
    return typeof id === 'number' ? kms + 'mob/' + id + '/icon' : id;
  }
  function sprite(name) {
    if (!Object.hasOwn(portraits, name)) return '';
    const url = bossUrl(name);
    return `<i class="sprite" data-face="${name}" aria-hidden="true">${thumbnail(url)}</i>`;
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('error', ({ target }) => {
      if (!target.matches?.('img.mapleImage')) return;
      // 외부 DB를 열 수 없어도 이름과 조작 버튼은 그대로 남긴다.
      (target.closest('.sprite') || target).hidden = true;
    }, true);
    for (const el of document.querySelectorAll('[data-art]')) el.outerHTML = picture(el.dataset.art);
  }

  // 고정된 난수로 그리는 픽셀 풍경. 화면 크기에 따라 동일한 장면을 확대합니다.
  function landscape(canvas) {
    const ctx = canvas.getContext('2d');
    const w = (canvas.width = 620),
      h = (canvas.height = 90);
    let seed = 2879;
    function rand() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function rect(x, y, width, height, col) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.ceil(width), Math.ceil(height));
    }
    const gradient = ctx.createLinearGradient(0, 0, 0, 90);
    ['#1d2153', '#453a89', '#a069c6', '#f896a5', '#6a519c'].forEach((c, i) =>
      gradient.addColorStop(i / 4, c),
    );
    rect(0, 0, w, h, gradient);
    for (let i = 0; i < 250; i++) {
      const x = rand() * w,
        y = rand() * 46;
      rect(x, y, 1, 1, rand() > 0.5 ? '#fff2dcbd' : '#b6b3ffad');
      if (i % 18 === 0) {
        rect(x - 1, y, 3, 1, '#ffe4eb');
        rect(x, y - 1, 1, 3, '#ffe4eb');
      }
    }
    function disc(x, y, r, col) {
      for (let i = -r; i <= r; i++) {
        const k = Math.floor(Math.sqrt(r * r - i * i));
        rect(x - k, y + i, k * 2 + 1, 1, col);
      }
    }
    for (let r = 35; r >= 16; r -= 4) disc(448, 33, r, '#ffc5b811');
    disc(448, 33, 16, '#ffdebc');
    disc(447, 32, 15, '#fff3ce');
    rect(438, 25, 4, 2, '#ffe7bc');
    rect(453, 37, 7, 2, '#ffe7bc');
    rect(455, 34, 3, 4, '#ffe7bc');
    for (let i = 0; i < 26; i++) {
      const x = rand() * w,
        y = 27 + rand() * 30;
      for (let j = 0; j < 4; j++) rect(x + rand() * 14, y + j * 2, 6 + rand() * 39, 2, '#ffbdeb46');
    }
    function ridge(base, amp, col, freq) {
      let prev = base;
      for (let x = 0; x < w; x++) {
        const y =
          base +
          amp *
            (Math.sin((x + 81) * freq) * 0.56 +
              Math.sin(x * freq * 2.3) * 0.27 +
              Math.sin(x * freq * 5) * 0.12) +
          rand() * 2;
        prev += Math.sign(y - prev) * Math.min(Math.abs(prev - y), 2);
        rect(x, prev, 1, h, col);
      }
    }
    ridge(57, 10, '#7651a4', 0.047);
    ridge(64, 10, '#513e87', 0.069);
    rect(0, 69, w, 21, '#7159ac');
    for (let i = 0; i < 150; i++) rect(300 + rand() * 280, 69 + rand() * 21, 1 + rand() * 12, 1, '#ac89d0');
    for (let i = 0; i < 32; i++) rect(430 + rand() * 34, 69 + rand() * 21, 1 + rand() * 7, 1, '#fcb4bb');
    const tower = (x, y, a, roof) => {
      const c = '#292655',
        mid = Math.floor(a / 2);
      rect(x, y, a, 72 - y, c);
      rect(x + a - 2, y, 2, 72 - y, '#433276');
      rect(x - 1, y, a + 2, 2, '#63509b');
      rect(x - 1, y + 3, a + 2, 1, '#151b42');
      for (let r = 0; r < roof; r++) {
        const k = Math.floor((r * (mid + 2)) / roof);
        rect(x + mid - k, y - roof + r, 2 * k + 1, 1, '#22204b');
        rect(x + mid + k, y - roof + r, 1, 1, '#7955a1');
      }
      rect(x + mid, y - roof - 5, 1, 7, c);
      rect(x + mid + 1, y - roof - 5, 5, 2, '#ff8fa8');
      rect(x + mid + 2, y - roof - 3, 5, 1, '#e56196');
      for (let j = y + 6; j < 63; j += 6)
        for (let i = x + 2; i < x + a - 1; i += 3) rect(i, j, 1, 2, rand() > 0.35 ? '#ffcd8c' : '#695798');
    };
    tower(383, 44, 7, 11);
    tower(406, 32, 9, 17);
    tower(395, 41, 9, 14);
    tower(418, 45, 7, 11);
    rect(384, 55, 43, 16, '#241f50');
    tower(403, 49, 11, 10);
    tower(389, 54, 7, 8);
    tower(425, 55, 5, 8);
    function tree(x, y, size, color) {
      rect(x, y - size, 1, size, color);
      for (let i = 2; i < size - 1; i++) {
        const k = Math.round(i * 0.22) - (i % 5 === 0 ? 1 : 0);
        rect(x - k, y - size + i, k * 2 + 1, 1, color);
      }
    }
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - 450);
      const y =
        (x < 437 ? 66 + Math.sin(x * 0.08) * 3 + Math.max(0, 8 - d * 0.3) : 76) + Math.cos(x * 0.13) * 2;
      if (d > 16) {
        rect(x, y, 1, 90, '#292555');
        if (rand() < 0.26 && (x < 382 || x > 471)) tree(x, y, 6 + rand() * 12, '#292555');
      }
    }
    for (let x = 0; x < w; x++) {
      const y = 83 + Math.sin(x * 0.026) * 8 + Math.sin(x * 0.11) * 3;
      rect(x, y, 1, h, '#191c40');
      if (rand() < 0.12 && (x < 372 || x > 489)) tree(x, y, 9 + rand() * 25, '#191c40');
    }
  }
  return { sprite, picture, gear, scene, landscape };
})();
if (typeof module !== 'undefined') module.exports = Artwork;
