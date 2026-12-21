// 처음 방문한 브라우저에는 일정이 없습니다.
const RAID_SEED = [];
const BOSSES = {
  두꺼비: { short: '두꺼비', icon: 'frog', color: '#6ae2b1' },
  요괴: { short: '요괴', icon: 'ghost', color: '#bf9aff' },
  익스트림자쿰: {
    short: '익쿰',
    name: '익스트림 자쿰',
    icon: 'stone',
    color: '#ffb560',
    defense: 80,
    arms: 90,
  },
  반레온: { short: '반레온', icon: 'lion', color: '#ff869d' },
  '하드 반레온': { short: '하반', icon: 'hardLion', color: '#ff9c79', defense: 80 },
  핑크빈: { short: '핑크빈', icon: 'pink', color: '#f49ed6' },
  '카오스 핑크빈': { short: '카핑', icon: 'chaos', color: '#ff80ba', defense: 90 },
  카텔: { short: '카텔', name: '카오스 혼테일', icon: 'crystal', color: '#7bc9ff', defense: 80 },
  '카오스 자쿰': { short: '카쿰', icon: 'ember', color: '#f78b65', defense: 60 },
};
function bossLabel(id) {
  const { name = id, short } = BOSSES[id];
  return name === short ? name : name + ' (' + short + ')';
}
// 저장 및 캘린더에는 정식 명칭, 폭이 좁은 셀에는 약칭을 씁니다.
const JOB_GROUPS = {
  모험가: [
    '히어로',
    '팔라딘',
    '다크나이트',
    '아크메이지(불·독)',
    '아크메이지(썬·콜)',
    '비숍',
    '보우마스터',
    '신궁',
    '나이트로드',
    '섀도어',
    '바이퍼',
    '캡틴',
  ],
  '시그너스 기사단': ['소울마스터', '플레임위자드', '윈드브레이커', '나이트워커', '스트라이커'],
  영웅: ['아란', '에반'],
};
const JOBS = Object.values(JOB_GROUPS).flat();
const jobName = (job) => ({ '아크메이지(불·독)': '불독', '아크메이지(썬·콜)': '썬콜' })[job] || job;
const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
if (typeof module !== 'undefined') module.exports = { RAID_SEED, BOSSES, JOBS, JOB_GROUPS, jobName, DAYS };
