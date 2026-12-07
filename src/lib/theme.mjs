// 테마 설정(2.5.0): map/config.json 의 theme 을 판정한다. light·dark·auto 만 받는다.
// 없으면 키를 싣지 않아 산출이 2.4.0 과 같고, 화면은 auto(OS 설정)로 그린다. 주소 인자 ?theme= 가 이 설정보다 앞선다(ui/lib/theme.js).
export const THEMES = ['light', 'dark', 'auto'];

/** { theme: 실을 값(없으면 null), problem: 설정이 틀렸으면 { code, msg } } */
export function configTheme(cfg = {}) {
  if (!('theme' in cfg) || cfg.theme == null) return { theme: null, problem: null };
  if (THEMES.includes(cfg.theme)) return { theme: cfg.theme, problem: null };
  return { theme: null, problem: { code: 'config.theme-invalid', msg: `config.theme-invalid: theme 은 light, dark, auto 가운데 하나여야 함(받은 형: ${typeof cfg.theme}). 이 값은 쓰지 않고 auto 로 그린다` } };
}
