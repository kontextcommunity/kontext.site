// First-party hooks only. A consent-aware subscriber can handle these events.
const division = document.currentScript.dataset.section;
document.addEventListener('click', event => {
  const a = event.target.closest('a');
  if (!a) return;
  const channel = a.protocol === 'mailto:' ? 'email' : a.hostname === 't.me' ? 'telegram' : null;
  const name = a.pathname === '/download/plugin' ? 'plugin_download_click' : channel ? 'contact_click' : null;
  if (name) document.dispatchEvent(new CustomEvent('kontext:action', {detail:{
    name, division, locale:document.documentElement.lang, page_path:location.pathname,
    ...(channel ? {contact_channel:channel} : {})
  }}));
}, true);
