import { HttpError, json, randomBytes, toHex } from './core/http.js';
import { ensureSchema } from './core/schema.js';
import { handleCoreApi, sessionUser } from './core/auth.js';
import { secOn, viewerWatermark } from './core/security.js';
import { cloudRoute } from './cloud/routes.js';
import { secPlanRoute } from './plan-engine/routes.js';
import { assistantClipRead, assistantRoute } from './ai/studio-legacy.js';
import { s2Route } from './ai/studio2.js';
import {
  handlePublicMedia,
  handlePublicSiteApi,
  handleSiteAdminApi,
  renderCampusPageIfCustom,
} from './site/routes.js';
import { handleSeoRoutes } from './site/seo.js';

const PUBLIC_SITE_API = new Set(['/api/config', '/api/campuses', '/api/selftest-config', '/api/leads', '/api/traffic']);
const SEO_PATHS = new Set(['/robots.txt', '/sitemap.xml', '/llms.txt', '/llms-full.txt']);

const REQ_MIGRATED_HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>院校要求库已迁移 · 枫琴工具站</title>
<style>body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#F7F4FA;color:#241B33;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{max-width:460px;background:#fff;border:1px solid #E4DDEA;border-radius:16px;padding:28px;text-align:center;box-shadow:0 8px 28px rgba(36,27,51,.07)}h2{margin:0 0 10px;color:#2B2040}p{color:#574D6A;line-height:1.7;margin:0 0 18px}a{display:inline-block;padding:8px 18px;border-radius:8px;background:#6E36B5;color:#fff;text-decoration:none;font-weight:600}</style>
</head>
<body><div class="card"><h2>院校要求库已迁移至申请系统</h2><p>本工具站已剥离院校要求库模块，请前往申请系统查看和编辑院校要求数据。</p><a href="/tools/">返回枫琴工具箱</a></div></body>
</html>`;

const SEC_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

function isSelftestHost(hostname, env) {
  const h = hostname.toLowerCase();
  const custom = String(env.SELFTEST_HOST || '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  if (custom.includes(h)) return true;
  return h.split('.')[0] === 'selftest';
}

async function fetchHtmlAsset(env, url, request, cleanPath, htmlPath) {
  const init = { method: request.method, headers: request.headers };
  const primary = await env.ASSETS.fetch(new Request(new URL(cleanPath, url.origin), init));
  if (primary.ok) return primary;
  if (primary.status === 404 || (primary.status >= 300 && primary.status < 400)) {
    const fallback = await env.ASSETS.fetch(new Request(new URL(htmlPath, url.origin), init));
    if (fallback.ok) return fallback;
  }
  return primary;
}

async function serveSelftest(request, env, url) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('Method Not Allowed', { status: 405, headers: SEC_HEADERS });
  }
  const res = await fetchHtmlAsset(env, url, request, '/selftest/', '/selftest/index.html');
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SEC_HEADERS)) h.set(k, v);
  h.set('cache-control', 'public, max-age=300');
  return new Response(request.method === 'HEAD' ? null : res.body, { status: res.status, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      const decoded = decodeURIComponent(url.pathname);
      if (decoded.includes('\\') || decoded.includes('\0') || /%[0-9a-f]{2}/i.test(decoded)) {
        throw new HttpError(400, 'bad_path', '无效路径。');
      }
      const canonical = new URL(decoded, url.origin).pathname;
      if (canonical !== url.pathname) {
        url.pathname = canonical;
        request = new Request(url.href, request);
      }

      const p = url.pathname;

      // 1. Block internal/sensitive file paths
      if (
        /(?:^|\/)(?:_worker\.js|.*\.map|.*\.zip|.*\.bak|.*\.sql|.*\.env)$/.test(p) ||
        p.startsWith('/scripts/') ||
        p.startsWith('/studio2-src/')
      ) {
        throw new HttpError(404, 'not_found', '文件不存在。');
      }

      // 2. Public Website & Selftest APIs
      if (PUBLIC_SITE_API.has(p)) return await handlePublicSiteApi(request, env, ctx, url);
      if (p.startsWith('/media/')) return await handlePublicMedia(request, env, decodeURIComponent(p.slice(7)));

      // 2.5. Dynamic SEO & AI Search Discovery (/robots.txt, /sitemap.xml, /llms.txt, /llms-full.txt)
      if (SEO_PATHS.has(p) && ['GET', 'HEAD'].includes(request.method)) {
        const seoRes = await handleSeoRoutes(request, env, url, { isSelftest: isSelftestHost(url.hostname, env) });
        if (seoRes) return seoRes;
      }

      // 3. Dedicated selftest subdomain (selftest.fantasmearts.com)
      if (isSelftestHost(url.hostname, env)) {
        if (p === '/' || p === '/index.html' || p === '/selftest' || p === '/selftest/') {
          return await serveSelftest(request, env, url);
        }
        if (p.startsWith('/assets/')) return env.ASSETS.fetch(request);
        return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...SEC_HEADERS } });
      }

      // 4. Shared Website Admin APIs
      if (p.startsWith('/api/admin/')) return await handleSiteAdminApi(request, env, ctx, url);

      // 5. Tools & Staff APIs
      if (p.startsWith('/api/cloud/')) return await cloudRoute(request, env, url);
      if (p.startsWith('/api/plan-engine/')) return await secPlanRoute(request, env, url);
      if (p.startsWith('/wx-clipboard/')) return await assistantClipRead(request, env, url);
      if (p.startsWith('/api/studio-ai/')) {
        await ensureSchema(env);
        return await assistantRoute(request, env, url);
      }
      if (p.startsWith('/api/studio2/')) {
        await ensureSchema(env);
        return await s2Route(request, env, url);
      }
      if (p.startsWith('/api/ai/') || p.startsWith('/api/data/') || p === '/api/req/query') {
        throw new HttpError(410, 'migrated', '院校要求库接口已迁移至申请系统。');
      }
      if (p.startsWith('/api/')) return await handleCoreApi(request, env, ctx, url);

      // 6. Migrated / removed legacy paths
      if (p === '/req' || p.startsWith('/req/')) {
        return new Response(REQ_MIGRATED_HTML, {
          status: 410,
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'x-robots-tag': 'noindex, nofollow',
          },
        });
      }
      if (p === '/edu' || p.startsWith('/edu/') || p === '/apply' || p.startsWith('/apply/')) {
        throw new HttpError(404, 'not_found', '页面不存在。');
      }

      // 7. Selftest on main domain (/selftest or /selftest/)
      if (p === '/selftest' || p === '/selftest/' || p === '/selftest/index.html') {
        return await serveSelftest(request, env, url);
      }

      // 8. Admin page (/admin -> /admin/)
      if (p === '/admin') return Response.redirect(url.origin + '/admin/', 301);
      if (p.startsWith('/admin/')) {
        const res = await env.ASSETS.fetch(request);
        const h = new Headers(res.headers);
        h.set('cache-control', 'no-store');
        h.set('x-robots-tag', 'noindex, nofollow');
        h.set('x-frame-options', 'DENY');
        h.set('x-content-type-options', 'nosniff');
        return new Response(res.body, { status: res.status, headers: h });
      }

      // 9. Protected Staff Tools Portal (/tools/) and Tool Apps (/plan/, /offer/, /wx/)
      if (p === '/tools' || p === '/plan' || p === '/wx' || p === '/offer') {
        return Response.redirect(url.origin + p + '/', 301);
      }
      const isToolsPortal = p === '/tools/' || p === '/tools/index.html';
      const isToolApp = /^\/(plan|wx|offer)(\/|$)/.test(p);

      if (isToolsPortal || isToolApp) {
        const me = await sessionUser(request, env, ctx);
        if (!me) {
          const next = url.pathname + url.search;
          return new Response(null, {
            status: 302,
            headers: {
              location: '/login/?next=' + encodeURIComponent(next),
              'cache-control': 'no-store',
              'x-robots-tag': 'noindex, nofollow',
            },
          });
        }
        if (me.mustChange && !isToolsPortal) {
          return new Response(null, {
            status: 302,
            headers: {
              location: '/tools/?changePassword=1',
              'cache-control': 'no-store',
              'x-robots-tag': 'noindex, nofollow',
            },
          });
        }
        if (me.role === 'viewer' && isToolApp && !secOn(env.VIEWER_TOOLS)) {
          return new Response(
            '<!doctype html><meta charset="utf-8"><title>无权访问</title><body style="font-family:sans-serif;padding:60px;text-align:center"><h2>这个工具没有对只读账号开放</h2><p><a href="/tools/">返回工具箱</a></p>',
            {
              status: 403,
              headers: {
                'content-type': 'text/html; charset=utf-8',
                'cache-control': 'no-store',
                'x-robots-tag': 'noindex, nofollow',
              },
            }
          );
        }

        let res = await env.ASSETS.fetch(request);
        const h = new Headers(res.headers);
        if (isToolApp && (res.headers.get('content-type') || '').includes('text/html')) {
          const nonce = toHex(randomBytes(16));
          const html = await res.text();
          res = new Response(html.replaceAll('__FQ_SCRIPT_NONCE__', nonce), { status: res.status, headers: res.headers });
          h.delete('content-length');
          h.delete('etag');
          h.set(
            'content-security-policy',
            `script-src 'self' 'nonce-${nonce}'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'`
          );
        }
        h.set('cache-control', 'private, no-store');
        h.set('x-robots-tag', 'noindex, nofollow');
        h.set('x-content-type-options', 'nosniff');
        h.set('referrer-policy', 'same-origin');
        h.set('x-frame-options', 'SAMEORIGIN');

        if (me.role === 'viewer' && (res.headers.get('content-type') || '').includes('text/html')) {
          const html = await res.text();
          const wm = viewerWatermark(me);
          const end = html.toLowerCase().lastIndexOf('</body>');
          const out = end < 0 ? html + wm : html.slice(0, end) + wm + html.slice(end);
          h.delete('content-length');
          h.delete('etag');
          h.delete('last-modified');
          h.set('content-type', 'text/html; charset=utf-8');
          return new Response(out, { status: res.status, statusText: res.statusText, headers: h });
        }
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
      }

      // 10. Public Official Website pages, login page, and static assets
      let assetReq = request;
      if (p === '/campus' || p === '/campus.html') {
        const res = await fetchHtmlAsset(env, url, request, '/campus', '/campus.html');
        if (res.ok) {
          const html = await renderCampusPageIfCustom(env, await res.text());
          const h = new Headers(res.headers);
          h.delete('content-length');
          h.delete('etag');
          h.set('cache-control', 'public, max-age=60');
          for (const [k, v] of Object.entries(SEC_HEADERS)) h.set(k, v);
          return new Response(request.method === 'HEAD' ? null : html, { status: res.status, headers: h });
        }
        return res;
      }

      let res = await env.ASSETS.fetch(assetReq);
      if (res.status === 404 && !p.startsWith('/assets/') && !p.startsWith('/vendor/') && !p.includes('.')) {
        // Support Cloudflare Pages clean URLs (e.g. /programs -> /programs.html, /schools/rcm -> /schools/rcm.html)
        const htmlTry = await env.ASSETS.fetch(new Request(new URL(p + '.html', url.origin), request));
        if (htmlTry.ok) res = htmlTry;
      }
      if (p === '/portal' || p === '/portal.html' || p === '/login' || p.startsWith('/login/')) {
        const h = new Headers(res.headers);
        h.set('x-robots-tag', 'noindex, nofollow');
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
      }
      return res;
    } catch (e) {
      if (e instanceof HttpError) return json({ code: e.code, message: e.message }, e.status);
      console.error('worker error', (e && e.stack) || e);
      return json({ code: 'internal', message: '服务器出错，请稍后重试。' }, 500);
    }
  },
};
