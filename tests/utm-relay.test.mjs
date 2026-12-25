import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workerMod = await import(path.join(root, 'dist', '_worker.js'));
const worker = workerMod.default;

function createMockD1() {
  const sqlite = new DatabaseSync(':memory:');
  function makeStatement(sql, bound = []) {
    return {
      _sql: sql,
      _bound: bound,
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        const row = sqlite.prepare(this._sql).get(...this._bound);
        return row === undefined ? null : row;
      },
      async all() {
        const results = sqlite.prepare(this._sql).all(...this._bound);
        return { results, success: true };
      },
      async run() {
        const info = sqlite.prepare(this._sql).run(...this._bound);
        return {
          success: true,
          meta: {
            changes: Number(info.changes || 0),
            last_row_id: Number(info.lastInsertRowid || 0),
          },
        };
      },
    };
  }
  return {
    prepare(sql) {
      return makeStatement(sql);
    },
    async batch(stmts) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of stmts) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

test('site & selftest /api/traffic and /api/leads relay UTM events and real-time leads to Brand Hub', async () => {
  const db = createMockD1();
  const captured = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    captured.push({
      url: String(url),
      method: init.method || 'GET',
      headers: init.headers || {},
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const env = { DB: db, SITE_DB: db };
    const waitList = [];
    const ctx = { waitUntil: (p) => waitList.push(p) };

    // 1. Website UTM pageview
    let res = await worker.fetch(
      new Request('https://www.fantasmearts.com/api/traffic', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 MicroMessenger/8.0',
          'cf-connecting-ip': '203.0.113.10',
        },
        body: JSON.stringify({
          id: 'v-site-1',
          kind: 'view',
          path: '/',
          seconds: 0,
          referrer: 'https://mp.weixin.qq.com/',
          utm: {
            utm_source: 'wechat_mp',
            utm_medium: 'qr',
            utm_campaign: 'CMP-NY2026',
            utm_content: 'POST-XMAS-W1',
          },
        }),
      }),
      env,
      ctx
    );
    assert.equal(res.status, 200);

    // 2. Selftest home (pageview), quiz (skipped), results (engage)
    for (const [id, screenPath] of [
      ['v-st-1', '/#home'],
      ['v-st-2', '/#quiz'],
      ['v-st-3', '/#results'],
    ]) {
      res = await worker.fetch(
        new Request('https://selftest.fantasmearts.com/api/traffic', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0',
            'cf-connecting-ip': '203.0.113.11',
          },
          body: JSON.stringify({
            id,
            kind: 'view',
            path: screenPath,
            seconds: 0,
            utm: {
              utm_source: 'xiaohongshu',
              utm_campaign: 'CMP-ST2026',
              utm_content: 'POST-DG-01',
            },
          }),
        }),
        env,
        ctx
      );
      assert.equal(res.status, 200);
    }

    // 3. Selftest lead submission
    res = await worker.fetch(
      new Request('https://selftest.fantasmearts.com/api/leads', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cf-connecting-ip': '203.0.113.11',
        },
        body: JSON.stringify({
          name: '林同学',
          contact: '13800138000',
          stage: '2027 Fall 本科',
          direction: '现代音乐制作',
          source: '3分钟自测',
          page: '/selftest/',
          question: '想了解伯克利作品集',
          utm: {
            utm_source: 'xiaohongshu',
            utm_medium: 'qr',
            utm_campaign: 'CMP-ST2026',
            utm_content: 'POST-DG-01',
          },
          landing: '/selftest/?utm_source=xiaohongshu',
        }),
      }),
      env,
      ctx
    );
    assert.equal(res.status, 200);

    await Promise.all(waitList);

    const events = captured.filter((c) => c.url === 'https://brand.fantasmearts.com/t/e');
    assert.equal(events.length, 3, 'should relay site pageview, selftest home pageview, and selftest results engage (skipping quiz)');
    assert.equal(events[0].headers['x-fq-source'], 'site');
    assert.equal(events[0].body.product, 'site');
    assert.equal(events[0].body.event_type, 'pageview');
    assert.equal(events[0].body.is_wechat, true);
    assert.equal(events[0].body.utm_content, 'POST-XMAS-W1');

    assert.equal(events[1].headers['x-fq-source'], 'selftest');
    assert.equal(events[1].body.product, 'selftest');
    assert.equal(events[1].body.event_type, 'pageview');
    assert.equal(events[2].body.product, 'selftest');
    assert.equal(events[2].body.event_type, 'engage');

    const leads = captured.filter((c) => c.url === 'https://brand.fantasmearts.com/t/lead');
    assert.equal(leads.length, 1);
    assert.equal(leads[0].headers['x-fq-source'], 'selftest');
    assert.equal(leads[0].body.lead_type, 'selftest_lead');
    assert.equal(leads[0].body.product, 'selftest');
    assert.equal(leads[0].body.name, '林同学');
    assert.equal(leads[0].body.utm_source, 'xiaohongshu');
    assert.equal(leads[0].body.utm_content, 'POST-DG-01');
  } finally {
    globalThis.fetch = origFetch;
  }
});
