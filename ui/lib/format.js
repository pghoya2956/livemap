// 화면 공통 표기: 상태 이름·색, 시각(Asia/Seoul), 상대 시각.
export const STATUS = {
  live: { word: '동작', color: 'var(--green)' },
  mock: { word: '목업', color: 'var(--amber)' },
  planned: { word: '계획', color: 'var(--plan)' },
  next: { word: '구상', color: 'var(--violet)' },
};
export const STATUS_ORDER = ['live', 'mock', 'planned', 'next'];

const TZ = 'Asia/Seoul';
export const hm = (iso) => new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
export const clock = (d) => new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(d);
export const longDate = (d) => new Intl.DateTimeFormat('ko-KR', { timeZone: TZ, month: 'long', day: 'numeric', weekday: 'long' }).format(d);
export const md = (ymd) => { const [, m, d] = ymd.split('-'); return `${+m}.${+d}`; };
export const ago = (iso, refIso) => {
  const m = Math.max(0, Math.round((Date.parse(refIso) - Date.parse(iso)) / 60000));
  return m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};
export const hostOf = (raw) => {
  if (!raw) return null;
  try {
    const u = new URL(/^https?:/.test(raw) ? raw : `https://${raw}`);
    return u.hostname.endsWith('.invalid') ? null : u;
  } catch { return null; }
};
export const sum = (xs) => xs.reduce((a, b) => a + b, 0);

const seoulYmd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
/** "9월 17일" */
export const mdKo = (isoOrYmd) => { const [, m, d] = (isoOrYmd.length === 10 ? isoOrYmd : seoulYmd(isoOrYmd)).split('-'); return `${+m}월 ${+d}일`; };
/** 자료 신선도: 15분 이하면 live, 넘으면 "n분/시간/일 전 자료" */
export const freshness = (generatedAt, now = Date.now()) => {
  const m = Math.max(0, Math.round((now - Date.parse(generatedAt)) / 60000));
  if (m <= 15) return { live: true, label: 'LIVE' };
  return { live: false, label: m < 60 ? `${m}분 전 자료` : m < 1440 ? `${Math.round(m / 60)}시간 전 자료` : `${Math.round(m / 1440)}일 전 자료` };
};
/** 결정 대기 경과일: 두 Asia/Seoul 날짜 차 + 1 */
export const waitDays = (sinceIso, refIso) => Math.round((Date.parse(seoulYmd(refIso)) - Date.parse(seoulYmd(sinceIso))) / 864e5) + 1;
export const ROADMAP_TAG = { 완료: 'live', 진행: 'mock', 다음: 'next', 대기: 'next', 이후: 'next' };
export const roadmapWord = (s) => (s === '진행' ? '진행 중' : s);
/** 기능 상태 문구: 모두 동작 "완성", 일부 동작 "{동작}/{단계} 동작", 그 밖 가장 앞선 상태의 짧은 이름. */
export const journeyWord = (j) => (j.status === 'live' ? '완성' : j.counts.live ? `${j.counts.live}/${j.steps.length} 동작` : STATUS[j.status]?.word ?? j.status);
/** 기능 상태 색. 1.0.1 기능 상태 partial(일부 동작)은 동작 색. */
export const journeyColor = (j) => STATUS[j.status === 'partial' ? 'live' : j.status]?.color;
/** 기능 상태 표식 모양. partial은 초록 반 채움. */
export const journeyMark = (j) => (j.status === 'partial' ? 'partial' : j.status);
/** 하위 화면 시각 표기(1.0.1 kst): "09. 17. 02:29", withTime이 거짓이면 "09. 17." */
export const kst = (iso, withTime = true) => (iso ? new Date(iso).toLocaleString('ko-KR', { timeZone: TZ, month: '2-digit', day: '2-digit', ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}) }) : '');

/** 여정 밖 화면 수(2.6.0). 개요 counts 의 화면 수에서 여정 단계가 가리키는 화면 수를 뺀다. 2.5.1 개요(screensInJourney 없음)는 0 */
// 더보기 › 이 상황판 「자료 출처 상태」의 어댑터 상태 낱말. partial 을 실패로 적지 않는다(2.6.1)
export const adapterWord = (status) => (status === 'ok' ? '정상' : status === 'partial' ? '일부만 읽음' : '실패');
export const outsideScreens = (c) => (Number.isFinite(c?.screensInJourney) && Number.isFinite(c?.screens) ? Math.max(0, c.screens - c.screensInJourney) : 0);
/** 진척 패널의 범위 줄(2.6.0): 진척 계기는 여정에 적은 단계만 센다. 여정 밖 화면이 있으면 그 수를 한 줄로(계기 글자 「여정 단계 중 동작」이 범위를 말한다), 없으면 null */
export const progressNote = (c) => { const n = outsideScreens(c); return n ? `여정 밖 화면 ${n}` : null; };
