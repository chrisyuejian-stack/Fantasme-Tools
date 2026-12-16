import { HttpError, guardWrite, json, readJsonBody } from '../core/http.js';
import { ensureSchema } from '../core/schema.js';
import { sessionUser } from '../core/auth.js';
import { secEngineRate, secFields, secLimit, secOn, secTake } from '../core/security.js';
import { secPrivate } from './private.js';

export function secPlanSummary(s) {
  return {
    major: String(s?.student?.majorCN || '').slice(0, 120),
    stages: (s?.path?.stages || []).slice(0, 12).map((st, i) => ({
      title: String(st.title || '').slice(0, 80),
      segments: (st.segs || []).slice(0, 12).map((g) => ({ start: g.start, end: g.end, tag: g.tag })),
      periods: (s?.plan?.stages?.[i]?.periods || []).slice(0, 12).map((p) => ({
        title: p.title,
        start: p.start,
        end: p.end,
        weeks: p.weeks,
        mode: p.mode,
        groups: (p.groups || []).slice(0, 12).map((g) => ({
          name: g.name,
          courses: (g.courses || []).slice(0, 40).map((c) =>
            secFields(c, ['cn', 'en', 'mode', 'min', 'every', 'times', 'per', 'fixed', 'weeks'])
          ),
        })),
      })),
    })),
  };
}

export function secTemplates(candidates, major) {
  const terms = String(major || '').match(/[\u4e00-\u9fff]{2}|[a-z]{3,}/gi) || [];
  const all = secPrivate.presets
    .filter((x) => x.key !== 'blank')
    .map((x) => ({ title: x.name, ...secPlanSummary(x.make()) }));
  for (const x of (Array.isArray(candidates) ? candidates : []).slice(0, 80)) {
    const summary = secPlanSummary(x.data);
    if (summary.stages.length) all.push({ title: '本机相似方案 · ' + summary.major, ...summary });
  }
  return all
    .map((x) => {
      const hay = [
        x.major,
        ...x.stages.flatMap((s) => s.periods.flatMap((p) => p.groups.flatMap((g) => g.courses.map((c) => c.cn)))),
      ]
        .join(' ')
        .toLowerCase();
      return { ...x, score: terms.reduce((n, t) => n + Number(hay.includes(t.toLowerCase())), 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ score, ...x }) => x);
}

export async function secPlanRoute(request, env, url) {
  await ensureSchema(env);
  const user = await sessionUser(request, env);
  if (!user) throw new HttpError(401, 'unauthenticated', '请先登录。');
  if (user.mustChange) throw new HttpError(403, 'password_change_required', '请先修改初始密码。');
  if (user.role === 'viewer' && !secOn(env.VIEWER_TOOLS)) {
    throw new HttpError(403, 'permission_denied', '这个工具没有对只读账号开放。');
  }
  if (request.method !== 'POST') throw new HttpError(405, 'method', '不支持的操作。');
  guardWrite(request, url);
  if (url.pathname.endsWith('/metrics') && user.role === 'viewer') {
    await secTake(env.DB, user, 'metrics-minute', secLimit(env.VIEWER_METRICS_PER_MINUTE, 600), 1, 'minute');
    await secTake(env.DB, user, 'metrics-day', secLimit(env.VIEWER_METRICS_DAILY, 6000));
  } else {
    await secEngineRate(env, user);
  }

  const body = await readJsonBody(request, 600000);
  const action = url.pathname.slice('/api/plan-engine/'.length);
  if (action === 'course-names') {
    const courses = secPrivate.presets
      .flatMap((p) => p.make().plan.stages)
      .flatMap((s) => s.periods || [])
      .flatMap((p) => p.groups || [])
      .flatMap((g) => g.courses || [])
      .map((c) => ({ cn: c.cn, en: c.en }));
    return json({ courses });
  }
  if (action === 'preset') {
    const p = secPrivate.presets.find((x) => x.key === body.key);
    if (!p) throw new HttpError(404, 'not_found', '模版不存在。');
    return json({ data: p.make() });
  }
  if (action === 'metrics') {
    try {
      return json(secPrivate.metrics(body));
    } catch (_) {
      throw new HttpError(400, 'bad_request', '方案数据格式无效。');
    }
  }
  throw new HttpError(404, 'not_found', '接口不存在。');
}
