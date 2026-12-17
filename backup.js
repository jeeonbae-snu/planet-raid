'use strict';
(() => {
  const status = (msg) => {
    $('presetStatus').textContent = msg;
  };
  const panel = $('presetAccount'),
    box = $('presetBackup');
  const pack = () => {
    const data = PresetData.pack(db, JOBS, Object.keys(BOSSES));
    if (!data.weeks.length && !data.times.length)
      throw Error('저장한 프리셋이 없어요. 주간 시간표나 시간대를 먼저 저장해 주세요.');
    return data;
  };
  const guarded = (fn) => async () => {
    try {
      await fn();
    } catch (e) {
      status(e.message || '백업을 처리하지 못했어요.');
    }
  };
  function restore(raw) {
    const data = PresetData.validate(raw, JOBS, Object.keys(BOSSES));
    const { added, values } = PresetData.combine(db, data);
    if (!added) return status('추가할 새 프리셋이 없어요.');
    askPreset({
      title: '프리셋 불러오기',
      details: '새 프리셋 ' + added + '개를 이 브라우저에 추가할까요?',
      note: '이름이 같으면 번호를 붙여 저장합니다. 기존 프리셋과 일정은 유지돼요.',
      action: '추가',
      accept: guarded(() => {
        try {
          localStorage.setItem(storageKey, JSON.stringify({ ...db, ...values }));
        } catch {
          throw Error('이 브라우저에 저장 공간이 부족하거나 저장이 차단되어 있어요.');
        }
        Object.assign(db, values);
        if ($('board').classList.contains('onboard')) render();
        renderPresets();
        status(added + '개를 추가했어요.');
      }),
    });
  }
  $('saveFile').onclick = guarded(() => {
    const blob = new Blob([JSON.stringify(pack(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'planet-raid-presets.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
  $('loadFile').onclick = () => $('presetFile').click();
  $('presetFile').onchange = guarded(async () => {
    const file = $('presetFile').files[0];
    $('presetFile').value = '';
    if (!file) return;
    if (file.size > 4194304) throw Error('4MB 이하의 프리셋 파일을 선택해 주세요.');
    let raw;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      throw Error('프리셋 JSON 파일을 선택해 주세요.');
    }
    restore(raw);
  });
})();
