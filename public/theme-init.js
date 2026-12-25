// Se ejecuta antes del CSS para aplicar la preferencia sin un destello del otro tema.
(() => {
  let theme;
  try { theme = window.localStorage.getItem('cyberdesk.theme.v1'); } catch { /* Almacenamiento restringido. */ }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();
