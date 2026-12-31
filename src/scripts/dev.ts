import { watch } from 'node:fs';
import { resolve, sep } from 'node:path';
import { renderContent } from './render';

const ROOT = resolve(import.meta.dirname, '../..'),
    PORT = Number(process.env.PORT) || 3000,
    ORIGIN = `http://localhost:${PORT}`,
    ALLOWED_ASSET_DIRS = ['assets', 'dist'],
    encoder = new TextEncoder();
type Client = ReadableStreamDefaultController<Uint8Array>;

function getRepoSlug(pkg: PackageJSON): string {
    const match = pkg.repository?.url.match(/github\.com[/:]([^/]+\/[^/.]+?)(?:\.git)?$/);
    return match ? match[1] : '';
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function rewriteAssetUrls(content: string, repoSlug: string): string {
    if (!repoSlug) return content;

    const re = new RegExp(`https://cdn\\.jsdelivr\\.net/gh/${escapeRegExp(repoSlug)}@[^/"'\\s)]+/`, 'g');

    return content.replace(re, `${ORIGIN}/__local/repo/`);
}

function fallbackShell(itchUrl: string): string {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mock Preview - ${itchUrl}</title>
  <style>
    body { margin: 0; background: #15141b; color: #e7e9e8; font-family: "Zen Kaku Gothic New", Lato, sans-serif; }
    a { color: #eaeaea; }
    .user_page { background: #15141b; }
    .user_links { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; padding: 1rem; }
  </style>
</head>
<body class="locale_en user_layout_widget layout_widget responsive">
  <div id="wrapper" class="user_page_wrap">
    <div class="inner_column user_page has_banner">
      <div id="profile_header" class="header">
        <div class="text_header"><h1>${itchUrl}</h1></div>
      </div>
      <div class="user_links">
        <span class="link_group"><a href="${itchUrl}">${itchUrl}</a></span>
      </div>
      <div class="profile_content">
        <div class="user_profile formatted"></div>
      </div>
      <div class="game_column"><div class="user_game_grid"></div></div>
      <div class="collections"></div>
    </div>
  </div>
</body>
</html>`;
}

function liveReloadScript(built: boolean): string {
    return `<script>
(() => {
  const src = new EventSource("${ORIGIN}/__local/events");
  src.addEventListener("css", () => {
    const link = document.getElementById("__dev_css");
    if (link) {
      link.href = "${ORIGIN}/__local/css?built=${built ? '1' : '0'}&t=" + Date.now();
    }
  });
  src.addEventListener("reload", () => location.reload());
})();
</script>`;
}

async function readLocalFiles(built: boolean, repoSlug: string): Promise<{ css: string; html: string }> {
    const cssPath = resolve(ROOT, built ? 'dist/test.css' : 'src/styles.css'),
        htmlPath = resolve(ROOT, built ? 'dist/content.html' : 'src/content.html'),
        cssRaw = await Bun.file(cssPath).text(),
        htmlRaw = built ? await Bun.file(htmlPath).text() : renderContent();
    return {
        css: rewriteAssetUrls(cssRaw, repoSlug),
        html: rewriteAssetUrls(htmlRaw, repoSlug),
    };
}

async function serveRepoFile(relPath: string): Promise<Response> {
    const normalized = decodeURIComponent(relPath).replace(/^\/+/, '');
    const topDir = normalized.split('/')[0];

    if (!ALLOWED_ASSET_DIRS.includes(topDir)) {
        return new Response('Forbidden', { status: 403 });
    }

    const fullPath = resolve(ROOT, normalized);
    if (!fullPath.startsWith(resolve(ROOT, topDir) + sep)) {
        return new Response('Forbidden', { status: 403 });
    }

    const file = Bun.file(fullPath);
    if (!(await file.exists())) {
        return new Response('Not found', { status: 404 });
    }

    return new Response(file, {
        headers: {
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*',
        },
    });
}

(async () => {
    const pkg = (await Bun.file(resolve(ROOT, 'package.json')).json()) as PackageJSON,
        itchUrl = `https://${pkg.itchUsername}.itch.io`,
        repoSlug = getRepoSlug(pkg),
        clients = new Set<Client>();
    let cachedShell: string | null = null;

    async function getPageShell(forceRefresh = false): Promise<string> {
        if (cachedShell && !forceRefresh) return cachedShell;

        const fetchUrl = forceRefresh ? `${itchUrl}/?_cb=${Date.now()}` : `${itchUrl}/`;
        console.log(`${forceRefresh ? '[refresh] ' : ''}Fetching "${fetchUrl}"...`);

        try {
            const res = await fetch(fetchUrl, {
                cache: 'no-store',
                headers: {
                    'Cache-Control': 'no-cache',
                    Pragma: 'no-cache',
                    'User-Agent':
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36',
                },
            });

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const html = await res.text();
            if (!html.includes('user_profile')) {
                throw new Error('Response does not look like an itch.io profile page');
            }

            cachedShell = html;
            console.log(`Cached live shell from ${itchUrl}/ (${html.length} bytes)`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            console.warn(
                `Could not fetch ${itchUrl}/ (${msg}); ${cachedShell ? 'keeping previous cached shell.' : 'using minimal fallback shell.'}`,
            );
            if (!cachedShell) {
                cachedShell = fallbackShell(itchUrl);
            }
        }

        return cachedShell;
    }

    function broadcast(event: 'css' | 'reload'): void {
        const payload = encoder.encode(`event: ${event}\ndata: ${Date.now()}\n\n`);
        for (const controller of clients) {
            try {
                controller.enqueue(payload);
            } catch {
                clients.delete(controller);
            }
        }
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingReload = false;

    function scheduleUpdate(filename: string | null): void {
        if (filename && !filename.endsWith('.css')) {
            pendingReload = true;
        }

        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            const event = pendingReload ? 'reload' : 'css';
            pendingReload = false;
            console.log(`[watch] ${filename ?? 'file changed'} -> ${event}`);
            broadcast(event);
        }, 80);
    }

    const watchers: ReturnType<typeof watch>[] = [];
    for (const dir of ['src', 'assets', 'dist']) {
        try {
            watchers.push(
                watch(resolve(ROOT, dir), { recursive: true }, (_event, filename) => {
                    scheduleUpdate(filename);
                }),
            );
        } catch {
            // Directory may not exist yet; ignore.
        }
    }

    await getPageShell();

    const server = Bun.serve({
        port: PORT,
        idleTimeout: 0,
        async fetch(req) {
            const url = new URL(req.url);

            if (url.pathname === '/__local/events') {
                let controllerRef: Client | null = null;
                const stream = new ReadableStream<Uint8Array>({
                    start(controller) {
                        controllerRef = controller;
                        clients.add(controller);
                        controller.enqueue(encoder.encode(': connected\n\n'));
                    },
                    cancel() {
                        if (controllerRef) clients.delete(controllerRef);
                    },
                });

                return new Response(stream, {
                    headers: {
                        'Content-Type': 'text/event-stream',
                        'Cache-Control': 'no-cache',
                        Connection: 'keep-alive',
                    },
                });
            }

            if (url.pathname === '/__local/css') {
                const built = url.searchParams.get('built') === '1';
                const { css } = await readLocalFiles(built, repoSlug);
                return new Response(css, {
                    headers: {
                        'Content-Type': 'text/css; charset=utf-8',
                        'Cache-Control': 'no-store',
                    },
                });
            }

            if (url.pathname.startsWith('/__local/repo/')) {
                return serveRepoFile(url.pathname.slice('/__local/repo/'.length));
            }

            if (url.pathname !== '/') {
                return new Response('Not found', { status: 404 });
            }

            const built = url.searchParams.get('built') === '1',
                refresh = url.searchParams.has('refresh');
            if (refresh) {
                await getPageShell(true);
                broadcast('reload');
                const nextUrl = built ? '/?built=1' : '/';
                return new Response(null, {
                    status: 302,
                    headers: {
                        Location: nextUrl,
                        'Cache-Control': 'no-store',
                    },
                });
            }

            const shell = await getPageShell(),
                { html: localHtml } = await readLocalFiles(built, repoSlug),
                injectedHead =
                    `<link id="__dev_css" rel="stylesheet" href="${ORIGIN}/__local/css?built=${built ? '1' : '0'}&t=${Date.now()}">` +
                    liveReloadScript(built);
            const transformed = new HTMLRewriter()
                .on('head', {
                    element(el) {
                        el.prepend(`<base href="${itchUrl}/">`, { html: true });
                        el.append(injectedHead, { html: true });
                    },
                })
                .on('#custom_css', {
                    element(el) {
                        el.remove();
                    },
                })
                .on('.user_profile.formatted', {
                    element(el) {
                        el.setInnerContent(localHtml, { html: true });
                    },
                })
                .transform(shell);

            return new Response(transformed, {
                headers: {
                    'Content-Type': 'text/html; charset=utf-8',
                    'Cache-Control': 'no-store',
                },
            });
        },
    });

    console.log(`
Live preview running at ${ORIGIN}/
  - Default mode : src/styles.css + src/content.html (hot-reload)
  - Built mode   : ${ORIGIN}/?built=1 (dist/test.css + dist/content.html)
  - Refresh shell: ${ORIGIN}/?refresh=1 (re-fetch ${itchUrl}/)
  - Local assets : rewritten from ${repoSlug || '<none>'} -> ${ORIGIN}/__local/repo/

Press Ctrl+C to stop.
`);

    process.on('SIGINT', () => {
        for (const w of watchers) w.close();
        server.stop(true);
        process.exit(0);
    });
})();
