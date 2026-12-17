'use strict';
// 공대 탭과 분배 계산기가 같은 브라우저의 공대 권한을 사용한다.
const RaidAccess = (() => {
  const pages = document.querySelector('meta[name="raid-host"]')?.content === 'pages';
  const base = pages ? 'https://planet-raid-planner.blondpangolin17.chatgpt.site' : '';
  const slot = 'planet-raid.guest.v1';
  const preferred = 'planet-raid.guest-mode';
  let guestMode = false,
    signedIn = false;
  try {
    guestMode = localStorage.getItem(preferred) === '1';
  } catch {}
  function switchMode(guest) {
    guestMode = guest;
    try {
      localStorage.setItem(preferred, guest ? '1' : '0');
    } catch {}
  }
  function guestKey(create) {
    try {
      let key = localStorage.getItem(slot);
      if (!key && create) {
        key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
          n.toString(16).padStart(2, '0'),
        ).join('');
        localStorage.setItem(slot, key);
        if (localStorage.getItem(slot) !== key) throw Error();
      }
      return key || undefined;
    } catch {
      if (!create) return undefined;
      throw Object.assign(Error('비회원 공대를 이용하려면 브라우저의 사이트 저장을 허용하세요.'), {
        status: 400,
      });
    }
  }
  async function party(data) {
    const key = guestKey((!signedIn || guestMode) && (data.action === 'create' || data.action === 'join'));
    const r = await fetch(base + '/api/party', {
      method: 'POST',
      credentials: pages ? 'omit' : 'same-origin',
      headers: { 'content-type': pages ? 'text/plain;charset=UTF-8' : 'application/json' },
      body: JSON.stringify({ ...data, guestKey: key, asGuest: pages || guestMode }),
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'origin',
    });
    const answer = await r.json();
    if (!r.ok)
      throw Object.assign(Error(answer.error || '공대 정보를 불러올 수 없어요.'), { status: r.status });
    signedIn = answer.signedIn;
    return answer;
  }
  return { pages, party, switchMode };
})();
