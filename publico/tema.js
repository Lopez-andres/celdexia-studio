// Antes de pintar: el tema guardado y, si no hay, el del Mac.
(() => { const sis = matchMedia('(prefers-color-scheme: dark)'), leido = () => { try { return localStorage.tema; } catch { return null; } };
  const pon = () => { document.documentElement.dataset.tema = leido() || (sis.matches ? 'oscuro' : 'claro'); }; pon(); sis.addEventListener('change', pon); })();
