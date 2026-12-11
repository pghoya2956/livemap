// 캡처 검사(2.6.0): 캡처 파일은 <captures>/<id>.jpg 다. 1.x 부터 check 는 파일이 있는지만 봤다(step.capture-missing).
// 여기서는 파일 바이트를 읽어 두 가지를 본다. 런타임 의존을 늘리지 않으려고 해시는 node:crypto, 크기는 JPEG SOF 머리만 읽는다(디코드하지 않는다).
//   capture.duplicate  첫 화면 라우트가 다른 장면들의 캡처 바이트가 같다. 한 장면의 그림을 다른 장면 이름으로 복사했거나 화면 전환 전에 찍힌 것이다.
//                      같은 첫 화면을 공유하는 장면이 같은 그림을 쓰는 것은 정상이라 세지 않는다
//   capture.too-small  SOF 머리의 폭이나 높이가 하한 아래다. 빈 뷰포트나 아이콘만 찍힌 그림이다. 크기를 못 읽는 파일(JPEG 가 아님, 잘림)은 세지 않는다
// 단색 그림(바이트 대비 픽셀 수) 판정은 넣지 않았다. 까닭은 CHANGELOG 2.6.0 「값이 바뀌는 것」과 docs/issue-codes.md 「2.6.0 새 코드」.
import { createHash } from 'node:crypto';

export const CAPTURE_MIN = { width: 320, height: 200 };
const LIST_MAX = 5;

// JPEG 머리의 SOFn(C0~CF 중 DHT C4, JPG C8, DAC CC 를 뺀 것)에서 폭·높이를 읽는다. JPEG 가 아니거나 SOF 전에 SOS·EOI 가 오거나 잘렸으면 null
export function jpegSize(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 3 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    if (m === 0xff) { i += 1; continue; } // 채움 바이트
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; } // 길이 없는 표지
    if (m === 0xd9 || m === 0xda) return null;
    const len = buf.readUInt16BE(i + 2);
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (i + 9 > buf.length) return null;
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return null;
}

const more = (list, render) => `${list.slice(0, LIST_MAX).map(render).join(', ')}${list.length > LIST_MAX ? ` 외 ${list.length - LIST_MAX}` : ''}`;

// journeys: data.semantic.journeys(단계에 capture·captureFile·screens). read(file): 캡처 파일 바이트(Buffer), 못 읽으면 throw.
// dir: 근거 줄에 쓸 캡처 폴더(저장소 기준). 돌려주는 것: g.issue 인자 [level, label, message, detail] 목록
export function captureIssues(journeys, read, dir) {
  const uses = [];
  for (const j of journeys || []) for (const s of j.steps || []) if (s.captureFile) uses.push({ j, s, file: s.captureFile, first: s.screens?.[0] ?? null, where: `${j.title} › ${s.label}` });
  if (!uses.length) return [];
  const info = new Map();
  for (const u of uses) {
    if (info.has(u.file)) continue;
    let buf = null;
    try { buf = read(u.file); } catch { buf = null; }
    info.set(u.file, buf ? { sha: createHash('sha256').update(buf).digest('hex'), size: jpegSize(buf) } : null);
  }
  const out = [];
  const subject = (u) => ({ kind: 'step', id: `${u.j.id}/${u.s.id}` });
  const anchor = (file) => ({ file: `${dir}/${file}` });
  // 같은 바이트 묶음: 서로 다른 파일 둘이 같은 바이트이고 두 파일을 쓰는 장면의 첫 화면(없으면 파일 이름)이 겹치지 않으면 경고 한 건.
  // 한 캡처 id 를 여러 장면이 쓰는 것(여정 파일이 고른 것)과 같은 첫 화면을 공유하는 장면들의 같은 그림은 세지 않는다. 목록은 (파일, 첫 화면) 짝마다 첫 장면 하나
  const bySha = new Map();
  for (const u of uses) { const i = info.get(u.file); if (!i) continue; if (!bySha.has(i.sha)) bySha.set(i.sha, []); bySha.get(i.sha).push(u); }
  for (const group of bySha.values()) {
    const firstsOf = new Map();
    for (const u of group) { if (!firstsOf.has(u.file)) firstsOf.set(u.file, new Set()); firstsOf.get(u.file).add(u.first ?? `file:${u.file}`); }
    const sets = [...firstsOf.values()];
    const apart = sets.some((x, i) => sets.slice(i + 1).some((y) => ![...x].some((v) => y.has(v))));
    if (!apart) continue;
    const pairs = [...new Map(group.map((u) => [`${u.file}\t${u.first}`, u])).values()];
    const message = `그림 바이트가 같은데 첫 화면이 다름: ${more(pairs, (u) => `${u.file}(${u.first ?? '첫 화면 없음'}, ${u.where})`)}`;
    out.push(['warn', '캡처', message, { code: 'capture.duplicate', subject: subject(group[0]), anchors: [...new Set(pairs.map((u) => u.file))].map(anchor) }]);
  }
  // 하한 아래: 파일마다 한 건, 대상은 그 파일을 쓰는 첫 장면
  const byFile = new Map();
  for (const u of uses) { if (!byFile.has(u.file)) byFile.set(u.file, []); byFile.get(u.file).push(u); }
  for (const [file, us] of byFile) {
    const size = info.get(file)?.size;
    if (!size || (size.width >= CAPTURE_MIN.width && size.height >= CAPTURE_MIN.height)) continue;
    const message = `그림이 하한 ${CAPTURE_MIN.width}×${CAPTURE_MIN.height} 보다 작음 ${file} ${size.width}×${size.height}: ${us[0].where}${us.length > 1 ? ` 외 ${us.length - 1}` : ''}`;
    out.push(['warn', '캡처', message, { code: 'capture.too-small', subject: subject(us[0]), anchors: [anchor(file)] }]);
  }
  return out;
}
