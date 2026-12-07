// 테마(2.5.0): html 의 data-theme 을 light·dark·auto 로 단다. 색은 styles.css 의 light-dark() 토큰이 color-scheme 을 따라 고른다.
// 주소 인자 ?theme= 가 설정(overview.json 의 theme)보다 앞선다. 둘 다 없거나 모르는 값이면 auto(OS 설정)다.
export const THEMES = ['light', 'dark', 'auto'];

/** 주소 검색 문자열에서 테마. 모르는 값이면 null */
export function themeFromQuery(search = '') {
  const t = new URLSearchParams(search).get('theme');
  return THEMES.includes(t) ? t : null;
}

/** 고를 테마: 주소 인자 → 설정 → auto */
export const pickTheme = (query, configured) => query || (THEMES.includes(configured) ? configured : 'auto');

export function applyTheme(theme, root = document.documentElement) {
  root.dataset.theme = THEMES.includes(theme) ? theme : 'auto';
}
