# Plugin downloads

All six download links use `/download/plugin`. The Cloudflare Worker in
`worker.mjs` streams the Google Drive file to the browser with the original
filename and `Content-Disposition: attachment`; it does not redirect the visitor.
The file is not stored in this repository or buffered in browser memory.

Source file: https://drive.google.com/file/d/1ViFZX1mBCk_Pmbyh4Zfs2Mbcj6rzQWiA/view

## Google Drive access

Enable **Anyone with the link → Viewer** and allow viewers to download the file.
The Worker makes anonymous requests and cannot access a private file. On
2026-12-12, both anonymous HEAD and GET probes redirected to Google sign-in;
a successful live download remains to be verified after sharing is enabled.

Google permission, quota and confirmation pages are rejected, never returned as
plugin files. `assets/js/plugin-download.js` checks availability with HEAD and
shows a localized status/error without navigating away from the page. On success,
the browser's native downloader makes the GET request. Browser settings may
prompt the visitor to choose a save location. Google availability and download
restrictions still apply.

## Local development and deployment

This route needs the Worker configured in `wrangler.jsonc`. Opening the HTML with
`file://` or a static-only server will not run the download handler.

```sh
npx wrangler dev
node --test tests/plugin-download.test.mjs
```

To publish an approved version to the configured Cloudflare Worker:

```sh
npx wrangler deploy
```

After deployment, check `/download/plugin` with HEAD for a successful response
and `Content-Disposition: attachment`, then click a download button in a private
browser window. When replacing the release with a new Drive file, update
`PLUGIN_FILE_ID` in `worker.mjs` and redeploy. All buttons keep the same URL.
