// 상황판 화면 예산 검사 설정. 프로젝트 루트(cwd)에서 부른다:
//   npx --no playwright test --config node_modules/@pghoya2956/livemap/budget/playwright.config.mjs
// 엔진 serve를 4181 포트(loopback)에 띄우고 개요를 잰다. LIVEMAP_BUDGET_STATIC=<export 폴더>면 serve --static을 잰다.
// 2.5.0: 예산 뷰포트(map/config.json budget.viewport, 기본 1440×900)와 좁은 뷰포트 1280×720(노트북), 1040×732(포털 iframe)를 테마(어두운, 밝은)마다 잰다.
//   기준 프로젝트는 예산 뷰포트의 어두운 테마이고 첫 번째다. 한 프로젝트만 돌리려면 --project <이름>(예: 1440x900-dark)
import { defineConfig } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const bin = resolve(here, '..', 'bin', 'livemap.mjs');
const root = process.cwd();
const port = Number(process.env.MAP_PORT || 4181);
const staticDir = process.env.LIVEMAP_BUDGET_STATIC;
const budget = (() => { try { return JSON.parse(readFileSync(resolve(root, 'map/config.json'), 'utf8')).budget || {}; } catch { return {}; } })();
const [bw, bh] = Array.isArray(budget.viewport) ? budget.viewport : [1440, 900];
const sizes = [[bw, bh], [1280, 720], [1040, 732]].filter(([w, h], i, all) => all.findIndex(([x, y]) => x === w && y === h) === i);
const projects = sizes.flatMap(([w, h], i) => ['dark', 'light'].map((theme) => ({
  name: `${w}x${h}-${theme}`, use: { viewport: { width: w, height: h }, colorScheme: theme }, metadata: { theme, base: i === 0 && theme === 'dark' },
})));
const target = staticDir ? ` --static ${JSON.stringify(resolve(root, staticDir))}` : '';

export default defineConfig({
  testDir: here,
  testMatch: /view-budget\.spec\.mjs/,
  outputDir: resolve(root, 'map/.out/budget-results'),
  timeout: 30_000,
  retries: 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}/map/`, viewport: { width: bw, height: bh } },
  projects,
  webServer: { command: `node ${JSON.stringify(bin)} serve${target} --port ${port}`, url: `http://127.0.0.1:${port}/map/data/overview.json`, reuseExistingServer: false, timeout: 60_000, cwd: root },
});
