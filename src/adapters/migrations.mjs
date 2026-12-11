// DB 어댑터: migration SQL에서 migration·table·function 노드를 만들고, 함수 본문이 건드리는 테이블을 잇는다.
import { basename } from 'node:path';

// 같은 테이블·함수를 뒤 migration 이 다시 만드는 것(create table if not exists, create or replace function)은 이력상 정상이다.
// 그래서 출처가 이미 있는 노드(앞 migration 이 만든 것)는 g.add 로 다시 넣지 않고 props 만 합친다(2.5.1 과 같은 값: 첫 출처를 두고 뒤 파일 값이 덮는다).
// g.add 로 넣으면 2.6.0 다시 add 경고(adapter.duplicate-add)에 걸린다. bff 가 출처 없이 만든 함수 참조 노드는 g.add 가 출처를 채운다
const addOrMerge = (g, kind, id, label, props, src) => { const n = g.get(kind, id); if (n?.src) { Object.assign(n.props, props); return n; } return g.add(kind, id, label, props, src); };

export default function migrations(g, fs, cfg) {
  const dir = cfg.migrations.dir;
  const files = fs.walk(dir, (p) => p.endsWith('.sql')).sort();
  if (!files.length) return `migration 없음: ${dir}`;
  const allTables = [];
  const parsed = files.map((f) => {
    const sql = fs.read(f).toLowerCase();
    const tables = [...sql.matchAll(/create table (?:if not exists )?([a-z_.]+)/g)].map((m) => m[1]);
    const functions = [...new Set([...sql.matchAll(/create (?:or replace )?function ([a-z_.]+)/g)].map((m) => m[1]))];
    allTables.push(...tables);
    return { f, sql, tables, functions, grants: (sql.match(/^\s*grant /gm) || []).length, rls: (sql.match(/enable row level security/g) || []).length };
  });
  for (const p of parsed) {
    const id = basename(p.f);
    g.add('migration', id, id.replace(/^\d+_/, ''), { file: p.f, tables: p.tables, functions: p.functions, grants: p.grants, rls: p.rls, last: fs.lastCommit(p.f) }, { file: p.f, line: 1, rule: 'migrations:create table|function' });
    for (const t of p.tables) { addOrMerge(g, 'table', t, t.split('.').pop(), { schema: t.split('.')[0] }, { file: p.f, line: fs.lineOf(p.sql, t), rule: 'migrations:create table' }); g.link('migration', id, 'contains', 'table', t); }
    const parts = p.sql.split(/create (?:or replace )?function /);
    for (const part of parts.slice(1)) {
      const name = (part.match(/^([a-z_.]+)/) || [])[1];
      if (!name) continue;
      const short = name.split('.').pop();
      const body = part.split(/\$\$/).slice(1, 2).join('') || part;
      addOrMerge(g, 'function', short, short, { qualified: name, migration: id }, { file: p.f, line: fs.lineOf(p.sql, `function ${name}`), rule: 'migrations:create function' });
      g.link('migration', id, 'contains', 'function', short);
      for (const t of allTables) if (body.includes(t) || body.includes(t.split('.').pop() + ' ')) g.link('function', short, 'touches', 'table', t);
    }
  }
  return null;
}
