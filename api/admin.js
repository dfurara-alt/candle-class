// 관리자: 비밀번호 확인 + 문의 목록 + 상태 바꾸기 (+ 회원 목록)
const crypto = require('node:crypto');
const SB_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
const sbHeaders = () => ({
  apikey: SB_KEY,
  ...(String(SB_KEY).startsWith('eyJ') ? { Authorization: `Bearer ${SB_KEY}` } : {}),
  'Content-Type': 'application/json',
});
const same = (a, b) => {
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};
const STATUSES = ['새 문의', '연락함', '완료'];

// 틀린 비밀번호 막기: 같은 곳(IP)에서 15분에 5번, 사이트 전체로 1시간에 30번 틀리면 잠시 막는다
const IP_LIMIT = 5;
const IP_WINDOW_MIN = 15;
const ALL_LIMIT = 30;
const ALL_WINDOW_MIN = 60;
const since = (min) => new Date(Date.now() - min * 60 * 1000).toISOString();
const clientIp = (req) =>
  String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim().slice(0, 64);

async function countFails(filter) {
  const r = await fetch(`${SB_URL}/rest/v1/admin_attempts?select=id&${filter}&limit=100`, { headers: sbHeaders() });
  if (!r.ok) throw new Error('attempts');
  return (await r.json()).length;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const pass = process.env.ADMIN_PASSWORD;
  if (!pass) return res.status(500).json({ error: 'Vercel 환경변수에 ADMIN_PASSWORD를 넣고 Redeploy 해 주세요.' });
  if (!SB_URL || !SB_KEY) return res.status(500).json({ error: 'Supabase 연결 정보가 없어요.' });

  const ip = clientIp(req);
  const ipq = encodeURIComponent(ip);
  try {
    const [mine, all] = await Promise.all([
      countFails(`ip=eq.${ipq}&created_at=gte.${since(IP_WINDOW_MIN)}`),
      countFails(`created_at=gte.${since(ALL_WINDOW_MIN)}`),
    ]);
    if (mine >= IP_LIMIT) return res.status(429).json({ error: `비밀번호를 여러 번 틀렸어요. ${IP_WINDOW_MIN}분 뒤에 다시 시도해 주세요.` });
    if (all >= ALL_LIMIT) return res.status(429).json({ error: '틀린 비밀번호가 많이 들어와서 잠시 잠갔어요. 1시간 뒤에 다시 시도해 주세요.' });
  } catch {
    // 기록을 확인할 수 없으면 열어 주지 않는다
    return res.status(503).json({ error: '잠시 뒤 다시 시도해 주세요.' });
  }

  if (!same(req.headers['x-admin-password'] || '', pass)) {
    await fetch(`${SB_URL}/rest/v1/admin_attempts`, {
      method: 'POST', headers: { ...sbHeaders(), Prefer: 'return=minimal' }, body: JSON.stringify({ ip }),
    }).catch(() => {});
    // 하루 지난 기록은 정리
    fetch(`${SB_URL}/rest/v1/admin_attempts?created_at=lt.${since(24 * 60)}`, { method: 'DELETE', headers: sbHeaders() }).catch(() => {});
    return res.status(401).json({ error: '비밀번호가 맞지 않아요.' });
  }
  // 맞게 들어오면 이 곳의 틀린 기록은 지운다
  await fetch(`${SB_URL}/rest/v1/admin_attempts?ip=eq.${ipq}`, { method: 'DELETE', headers: sbHeaders() }).catch(() => {});

  if (req.method === 'GET') {
    if (req.query && req.query.view === 'members') {
      const r = await fetch(`${SB_URL}/auth/v1/admin/users?page=1&per_page=200`, { headers: sbHeaders() });
      if (!r.ok) return res.status(500).json({ error: '회원 목록을 불러오지 못했어요.' });
      const data = await r.json();
      const users = (data.users || []).map((u) => ({ email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at }));
      return res.status(200).json({ users });
    }
    const r = await fetch(`${SB_URL}/rest/v1/inquiries?select=*&order=created_at.desc&limit=500`, { headers: sbHeaders() });
    if (!r.ok) return res.status(500).json({ error: '불러오지 못했어요.' });
    return res.status(200).json({ rows: await r.json() });
  }
  if (req.method === 'PATCH') {
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
    const id = Number(b.id);
    if (!Number.isInteger(id) || !STATUSES.includes(b.status)) return res.status(400).json({ error: '잘못된 요청이에요.' });
    const r = await fetch(`${SB_URL}/rest/v1/inquiries?id=eq.${id}`, {
      method: 'PATCH', headers: { ...sbHeaders(), Prefer: 'return=minimal' },
      body: JSON.stringify({ status: b.status, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) return res.status(500).json({ error: '바꾸지 못했어요.' });
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: '지원하지 않는 요청이에요.' });
};
