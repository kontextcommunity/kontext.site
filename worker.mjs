const PLUGIN_FILE_ID = '1ViFZX1mBCk_Pmbyh4Zfs2Mbcj6rzQWiA';
const DOWNLOAD_URL = `https://drive.usercontent.google.com/download?id=${PLUGIN_FILE_ID}&export=download`;

function unavailable(status = 502) {
  return Response.json({ error: 'Plugin download is temporarily unavailable.' }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname !== '/download/plugin') {
      if (/^\/kontext\.(film|stage|dsgn)\.html$/.test(pathname) ||
          ['/index.html', '/kontext', '/kontext.html'].includes(pathname)) {
        url.pathname = pathname.startsWith('/kontext.') && pathname !== '/kontext.html'
          ? pathname.slice(0, -5) : '/';
        return Response.redirect(url.href, 301);
      }
      const asset = await env.ASSETS.fetch(request);
      if (url.hostname === 'kontext-site.kntxt-comm.workers.dev') return asset;
      const preview = new Response(asset.body, asset);
      preview.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return preview;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }

    const controller = new AbortController();
    // Limit time to response headers, without interrupting a large file transfer.
    const timeout = setTimeout(() => controller.abort(), 20000);
    let upstream;
    try {
      upstream = await fetch(DOWNLOAD_URL, {
        method: request.method,
        redirect: 'follow',
        signal: controller.signal,
      });
    } catch {
      return unavailable(controller.signal.aborted ? 504 : 502);
    } finally {
      clearTimeout(timeout);
    }

    const type = upstream.headers.get('Content-Type') || '';
    const disposition = upstream.headers.get('Content-Disposition') || '';
    // Never pass a Google sign-in, permission or confirmation page off as a file.
    if (upstream.status !== 200 || /(?:text\/html|application\/xhtml\+xml)/i.test(type) || !/^attachment(?:;|$)/i.test(disposition)) {
      if (upstream.body) await upstream.body.cancel();
      return unavailable();
    }

    const headers = new Headers({
      'Content-Type': type || 'application/octet-stream',
      'Content-Disposition': disposition,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    const length = upstream.headers.get('Content-Length');
    if (length && !upstream.headers.has('Content-Encoding')) headers.set('Content-Length', length);

    return new Response(request.method === 'HEAD' ? null : upstream.body, { headers });
  },
};
