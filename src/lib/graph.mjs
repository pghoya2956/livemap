// 그래프 모델. 어댑터는 노드·엣지만 넣고, 화면은 파생 뷰만 읽는다.
// 노드: { kind, id, label, props, src: { file, line, rule } }  엣지: { from, to, kind } — Graphify·다리 엣지만 props(confidence·typeOnly·deferred·via·bridge)를 더 가진다(2.1.0)
// 문제: { level: 'error'|'warn', label, message, adapter } — 어댑터가 g.issue로 낸 오류·경고. check가 줄로 출력한다.
//   넷째 인자를 주면 code·subject·anchors·resolutions(이슈 계약, src/lib/issues.mjs)를 더 싣는다. 세 인자 호출은 1.1.0 모양 그대로다.
import { issueDetail } from './issues.mjs';

// 2.1.0(minor): 구조 지도가 container·module·symbol·flow·auth 노드와 imports·renders·defined_in·depends·reads·inherits 엣지를 더했다(스펙 DEC-24, auth 는 AUTH_KIND_DECISION). contains 는 2.0.2에 이미 있다
export const NODE_KINDS = ['journey', 'step', 'screen', 'api', 'function', 'table', 'migration', 'test', 'commit', 'decision', 'task', 'ledger', 'deploy', 'testreport', 'milestone', 'release', 'container', 'module', 'symbol', 'flow', 'auth'];
export const EDGE_KINDS = ['has_step', 'shows', 'uses', 'calls', 'invokes', 'touches', 'covers', 'changes', 'refs', 'defines', 'contains', 'tracks', 'imports', 'renders', 'defined_in', 'depends', 'reads', 'inherits'];

export class Graph {
  // architecture: graphify 어댑터와 다리 단계가 남기는 구조 통계(graph.json 에는 싣지 않고 파생이 data.json 에 싣는다). 어댑터가 돌지 않으면 null
  // creators·duplicateAdds(2.6.0): 노드를 처음 만든 어댑터 이름과, 같은 어댑터가 출처가 다른 같은 (kind, id)를 다시 add 한 기록. graph.json 에는 싣지 않고 runAdapter 가 어댑터 항목에 요약한다
  constructor() { this.nodes = new Map(); this.edges = []; this.edgeIndex = new Map(); this.adapters = []; this.issues = []; this.badges = []; this.adapter = null; this.architecture = null; this.creators = new Map(); this.duplicateAdds = new Map(); }
  key(kind, id) { return `${kind}:${id}`; }
  add(kind, id, label, props = {}, src = null) {
    if (!NODE_KINDS.includes(kind)) throw new Error(`unknown node kind ${kind}`);
    const k = this.key(kind, id);
    const existing = this.nodes.get(k);
    if (existing) {
      // 다시 add(2.6.0): 같은 어댑터가 자기가 만든 노드를 다른 출처로 또 add 하면 두 선언이 한 노드로 합쳐지고 겹친 props 는 뒤 값이 덮는다. 덮기 전에 기록해 check 가 경고한다.
      // 다른 어댑터의 덧붙이기(router 의 api 에 bff 가 method 를 더함), 출처 없는 참조 add, 같은 출처의 반복, 어댑터 밖 엔진 단계의 보강은 세지 않는다
      if (this.adapter && src && existing.src && this.creators.get(k) === this.adapter && (src.file !== existing.src.file || src.line !== existing.src.line)) this.noteDuplicate(kind, id, existing.src, src);
      Object.assign(existing.props, props); if (src && !existing.src) existing.src = src; return existing;
    }
    const node = { kind, id, label: label ?? id, props, src };
    this.nodes.set(k, node);
    if (this.adapter) this.creators.set(k, this.adapter);
    return node;
  }
  // 같은 (from, kind, to)는 한 번만 넣고 그 엣지를 돌려준다. 엣지 키 색인(Map)으로 찾는다: 엣지가 수천이면 배열 전체 훑기가 수천만 번 비교가 된다.
  // props 를 주면(비어 있지 않은 객체) 새 엣지에 props 를 싣는다. 이미 있는 엣지의 props 는 부르는 쪽이 돌려받은 엣지에서 합친다. 2.0.2 호출(다섯 인자)의 엣지 모양은 그대로다
  link(fromKind, fromId, kind, toKind, toId, props = null) {
    if (!EDGE_KINDS.includes(kind)) throw new Error(`unknown edge kind ${kind}`);
    const from = this.key(fromKind, fromId), to = this.key(toKind, toId);
    const k = `${from}\u0000${kind}\u0000${to}`;
    const found = this.edgeIndex.get(k);
    if (found) return found;
    const edge = props && typeof props === 'object' && Object.keys(props).length ? { from, to, kind, props } : { from, to, kind };
    this.edgeIndex.set(k, edge);
    this.edges.push(edge);
    return edge;
  }
  noteDuplicate(kind, id, first, again) {
    const rec = this.duplicateAdds.get(this.adapter) || { count: 0, kinds: {}, samples: [] };
    rec.count += 1;
    rec.kinds[kind] = (rec.kinds[kind] || 0) + 1;
    const at = (s) => `${s.file ?? '?'}${s.line != null ? `:${s.line}` : ''}`;
    if (rec.samples.length < DUPLICATE_SAMPLES) rec.samples.push({ kind, id, first: at(first), again: at(again) });
    this.duplicateAdds.set(this.adapter, rec);
  }
  get(kind, id) { return this.nodes.get(this.key(kind, id)) || null; }
  of(kind) { return [...this.nodes.values()].filter((n) => n.kind === kind); }
  out(kind, id, edgeKind = null) {
    const from = this.key(kind, id);
    return this.edges.filter((e) => e.from === from && (!edgeKind || e.kind === edgeKind)).map((e) => this.nodes.get(e.to)).filter(Boolean);
  }
  in(kind, id, edgeKind = null) {
    const to = this.key(kind, id);
    return this.edges.filter((e) => e.to === to && (!edgeKind || e.kind === edgeKind)).map((e) => this.nodes.get(e.from)).filter(Boolean);
  }
  // 어댑터가 발견한 문제를 기록한다. level·넷째 인자 형식이 틀리면 throw해 그 어댑터가 failed가 된다. adapter는 runAdapter가 설정한 실행 중 이름.
  issue(level, label, message, detail) {
    if (level !== 'error' && level !== 'warn') throw new Error(`issue level은 'error' 또는 'warn': ${level}`);
    if (typeof label !== 'string' || typeof message !== 'string') throw new Error('issue label·message는 문자열');
    const extra = detail == null ? {} : issueDetail(level, detail);
    this.issues.push({ level, label, message, adapter: this.adapter, ...extra });
  }
  // 개요 요약 줄에 얹는 한 조각. 어댑터가 프로젝트 어휘로 적고 엔진은 글자로만 다룬다(길이 60자, 줄바꿈 금지).
  // 값이 아니라 조각을 받는 이유는 엔진이 프로젝트의 빚·대장 어휘를 모르기 때문이다.
  badge(label, text) {
    if (typeof label !== 'string' || typeof text !== 'string') throw new Error('badge label·text는 문자열');
    const one = text.replace(/\s+/g, ' ').trim();
    if (!one) throw new Error('badge text가 비었다');
    this.badges.push({ label, text: one.slice(0, 60), adapter: this.adapter });
  }
  // extra(2.6.0): readingPartial·duplicateAdds 요약. 있을 때만 어댑터 항목에 싣는다(없으면 2.5.1 모양 그대로)
  report(name, status, count, error = null, extra = null) { this.adapters.push({ name, status, count, error, ...(extra || {}) }); }
  toJSON() {
    return { schemaVersion: 1, adapters: this.adapters, nodes: [...this.nodes.values()], edges: this.edges, issues: this.issues, badges: this.badges };
  }
}

const DUPLICATE_SAMPLES = 5;
const READING_SAMPLES = 3;
const NOTE_MAX = 60;
// 노드에 적힌 partial 읽기 상태의 키 집합: '<kind>:<id>\t<field>'
function partialReadings(graph) {
  const out = new Set();
  for (const [k, n] of graph.nodes) for (const [field, v] of Object.entries(n.props?.reading || {})) if (v === 'partial') out.add(`${k}\t${field}`);
  return out;
}
// 이 어댑터가 실행 중에 새로 적은 partial 읽기 상태의 요약(2.6.0): { count, fields: { '<kind>.<field>': n }, samples: [{ kind, id, field, note }] }. 없으면 null
function readingSummary(graph, before) {
  let count = 0; const fields = {}, samples = [];
  for (const key of partialReadings(graph)) {
    if (before.has(key)) continue;
    const [nk, field] = key.split('\t');
    const n = graph.nodes.get(nk);
    count += 1;
    fields[`${n.kind}.${field}`] = (fields[`${n.kind}.${field}`] || 0) + 1;
    if (samples.length < READING_SAMPLES) { const note = n.props.readingNotes?.[field]; samples.push({ kind: n.kind, id: n.id, field, ...(note ? { note: [...note].slice(0, NOTE_MAX).join('') } : {}) }); }
  }
  return count ? { count, fields, samples } : null;
}

// 어댑터 실행 래퍼: 실패해도 그래프 생성이 멈추지 않고 failed로 기록된다(빈 표를 "없음"으로 오해하지 않게).
// 2.6.0: 실행 중 새로 적힌 partial 읽기 상태(readingPartial)와 다시 add 기록(duplicateAdds)을 어댑터 항목에 요약해 check 가 경고한다
export function runAdapter(graph, name, fn) {
  const before = graph.nodes.size;
  const partialBefore = partialReadings(graph);
  graph.adapter = name;
  let status = 'ok', error = null;
  try {
    const partial = fn(graph);
    if (partial) { status = 'partial'; error = partial; }
  } catch (e) {
    status = 'failed'; error = String(e.message || e);
  } finally {
    graph.adapter = null;
  }
  const readingPartial = readingSummary(graph, partialBefore);
  const dup = graph.duplicateAdds.get(name);
  const extra = { ...(readingPartial ? { readingPartial } : {}), ...(dup ? { duplicateAdds: structuredClone(dup) } : {}) };
  graph.report(name, status, graph.nodes.size - before, error, Object.keys(extra).length ? extra : null);
}
