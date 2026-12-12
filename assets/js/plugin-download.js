(() => {
  let pending = false;
  let notice;
  let hideTimer;

  function show(message) {
    clearTimeout(hideTimer);
    if (!notice) {
      notice = document.createElement('div');
      notice.setAttribute('role', 'status');
      notice.setAttribute('aria-live', 'polite');
      notice.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:9000;width:max-content;max-width:calc(100vw - 32px);padding:14px 18px;border:1px solid currentColor;background:var(--bg);color:var(--fg,var(--ink));font:500 13px/1.5 var(--f,sans-serif);text-align:center;pointer-events:none;';
      document.body.append(notice);
    }
    notice.hidden = false;
    notice.textContent = message;
  }

  document.addEventListener('click', async event => {
    const link = event.target.closest('a[data-plugin-download]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (pending) return;

    const ru = document.documentElement.lang === 'ru';
    const messages = ru ? {
      preparing: 'Подготавливаем скачивание…',
      started: 'Скачивание запрошено. Проверь загрузки браузера.',
      error: 'Не удалось скачать плагин. Попробуй ещё раз позже.',
    } : {
      preparing: 'Preparing your download…',
      started: 'Download requested. Check your browser downloads.',
      error: 'Could not download the plugin. Please try again later.',
    };

    pending = true;
    link.setAttribute('aria-busy', 'true');
    show(messages.preparing);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      // Check availability without buffering the plugin in browser memory.
      const response = await fetch(link.href, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
      if (!response.ok || !/^attachment(?:;|$)/i.test(response.headers.get('Content-Disposition') || '')) throw new Error('Download unavailable');
      const download = document.createElement('a');
      download.href = link.href;
      download.download = '';
      download.hidden = true;
      document.body.append(download);
      download.click();
      download.remove();
      show(messages.started);
    } catch {
      show(messages.error);
    } finally {
      clearTimeout(timeout);
      pending = false;
      link.removeAttribute('aria-busy');
      hideTimer = setTimeout(() => { notice.hidden = true; }, 10000);
    }
  });
})();
