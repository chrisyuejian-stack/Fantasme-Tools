import { HttpError, json, randomBytes, toHex } from './core/http.js';
import { ensureSchema } from './core/schema.js';
import { handleCoreApi, sessionUser } from './core/auth.js';
import { secOn, viewerWatermark } from './core/security.js';
import { cloudRoute } from './cloud/routes.js';
import { secPlanRoute } from './plan-engine/routes.js';
import { assistantClipRead, assistantRoute } from './ai/studio-legacy.js';
import { s2Route } from './ai/studio2.js';

const isPublic = (p) =>
  ['/login', '/login/', '/login/index.html', '/assets/logo.png', '/assets/fq-fonts.css', '/favicon.ico'].includes(p) ||
  p.startsWith('/vendor/');

const REQ_MIGRATED_HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>院校要求库已迁移 · 枫琴工具站</title>
<style>body{font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;background:#F7F4FA;color:#241B33;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px}.card{max-width:460px;background:#fff;border:1px solid #E4DDEA;border-radius:16px;padding:28px;text-align:center;box-shadow:0 8px 28px rgba(36,27,51,.07)}h2{margin:0 0 10px;color:#2B2040}p{color:#574D6A;line-height:1.7;margin:0 0 18px}a{display:inline-block;padding:8px 18px;border-radius:8px;background:#6E36B5;color:#fff;text-decoration:none;font-weight:600}</style>
</head>
<body><div class="card"><h2>院校要求库已迁移至申请系统</h2><p>本工具站已剥离院校要求库模块，请前往申请系统查看和编辑院校要求数据。</p><a href="/">返回枫琴工具站首页</a></div></body>
</html>`;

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

      if (url.pathname.startsWith('/api/cloud/')) return await cloudRoute(request, env, url);
      if (url.pathname.startsWith('/api/plan-engine/')) return await secPlanRoute(request, env, url);
      if (url.pathname.startsWith('/wx-clipboard/')) return await assistantClipRead(request, env, url);
      if (url.pathname.startsWith('/api/studio-ai/')) {
        await ensureSchema(env);
        return await assistantRoute(request, env, url);
      }
      if (url.pathname.startsWith('/api/studio2/')) {
        await ensureSchema(env);
        return await s2Route(request, env, url);
      }
      if (url.pathname.startsWith('/api/ai/') || url.pathname.startsWith('/api/data/') || url.pathname === '/api/req/query') {
        throw new HttpError(410, 'migrated', '院校要求库接口已迁移至申请系统。');
      }
      if (url.pathname.startsWith('/api/')) return await handleCoreApi(request, env, ctx, url);

      if (url.pathname === '/req' || url.pathname.startsWith('/req/')) {
        return new Response(REQ_MIGRATED_HTML, {
          status: 410,
          headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
        });
      }

      if (isPublic(url.pathname)) return env.ASSETS.fetch(request);

      const me = await sessionUser(request, env, ctx);
      if (!me) {
        const next = url.pathname + url.search;
        return new Response(null, {
          status: 302,
          headers: {
            location: '/login/' + (next && next !== '/' ? '?next=' + encodeURIComponent(next) : ''),
            'cache-control': 'no-store',
          },
        });
      }
      if (me.mustChange && !['/', '/index.html'].includes(url.pathname) && !url.pathname.startsWith('/assets/')) {
        return new Response(null, {
          status: 302,
          headers: { location: '/?changePassword=1', 'cache-control': 'no-store' },
        });
      }

      const p = url.pathname;
      const isTool = /^\/(plan|wx|offer)(\/|$)/.test(p);
      if (me.role === 'viewer' && isTool && !secOn(env.VIEWER_TOOLS)) {
        return new Response(
          '<!doctype html><meta charset="utf-8"><title>无权访问</title><body style="font-family:sans-serif;padding:60px;text-align:center"><h2>这个工具没有对只读账号开放</h2><p><a href="/">返回首页</a></p>',
          { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
        );
      }
      if (
        /(?:^|\/)(?:_worker\.js|.*\.map|.*\.zip|.*\.bak|.*\.sql|.*\.env)$/.test(p) ||
        p.startsWith('/scripts/') ||
        p.startsWith('/studio2-src/')
      ) {
        throw new HttpError(404, 'not_found', '文件不存在。');
      }

      let res = await env.ASSETS.fetch(request);
      const h = new Headers(res.headers);
      if (isTool && (res.headers.get('content-type') || '').includes('text/html')) {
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
      h.set('x-content-type-options', 'nosniff');
      h.set('referrer-policy', 'same-origin');
      h.set('x-frame-options', 'SAMEORIGIN');

      if (me.role === 'viewer') {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('text/html')) {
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
      }
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
    } catch (e) {
      if (e instanceof HttpError) return json({ code: e.code, message: e.message }, e.status);
      console.error('worker error', (e && e.stack) || e);
      return json({ code: 'internal', message: '服务器出错，请稍后重试。' }, 500);
    }
  },
};
