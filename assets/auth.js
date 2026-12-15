// 회원가입·로그인·회원 페이지 공통 — 공개 키만 쓴다(서버 키 없음)
const TOKEN_KEY = 'memberToken';
let cfg = null;

async function authConfig() {
  if (cfg) return cfg;
  const r = await fetch('/api/auth-config');
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || '잠시 뒤 다시 시도해 주세요.');
  cfg = data;
  return cfg;
}

async function authCall(path, body, token) {
  const { url, key } = await authConfig();
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(url + path, { method: 'POST', headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}

function showMsg(el, text, ok) {
  el.textContent = text;
  el.className = 'msg ' + (ok ? 'msg-ok' : 'msg-err');
  el.hidden = false;
}

function busy(btn, on, label) {
  btn.disabled = on;
  if (label) btn.textContent = label;
}

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// 회원가입
const signup = document.getElementById('signup-form');
if (signup) {
  const msg = document.getElementById('msg');
  signup.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = signup.email.value.trim();
    const password = signup.password.value;
    const consent = document.getElementById('s-consent').checked;
    if (!validEmail(email)) return showMsg(msg, '이메일 주소를 확인해 주세요.', false);
    if (password.length < 8) return showMsg(msg, '비밀번호는 8자 이상으로 정해 주세요.', false);
    if (!consent) return showMsg(msg, '개인정보 수집·이용에 동의해 주세요.', false);
    const btn = signup.querySelector('button[type="submit"]');
    busy(btn, true, '가입하는 중…');
    try {
      const { ok, data } = await authCall('/auth/v1/signup', {
        email, password, data: { consent: true, consent_at: new Date().toISOString() },
      });
      if (!ok) {
        const t = String(data.msg || data.error_description || data.message || '');
        if (/already|registered|exists/i.test(t)) throw new Error('이미 가입된 이메일이에요. 로그인해 주세요.');
        if (/rate|limit/i.test(t)) throw new Error('잠시 뒤 다시 시도해 주세요.');
        if (/password/i.test(t)) throw new Error('비밀번호를 더 길고 어렵게 정해 주세요.');
        throw new Error('가입하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      }
      signup.reset();
      if (data.access_token) {
        sessionStorage.setItem(TOKEN_KEY, data.access_token);
        location.href = '/members.html';
      } else {
        showMsg(msg, '확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.', true);
      }
    } catch (err) {
      showMsg(msg, err.message, false);
    } finally {
      busy(btn, false, '회원가입');
    }
  });
}

// 로그인
const login = document.getElementById('login-form');
if (login) {
  const msg = document.getElementById('msg');
  login.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = login.email.value.trim();
    const password = login.password.value;
    if (!email || !password) return showMsg(msg, '이메일과 비밀번호를 입력해 주세요.', false);
    const btn = login.querySelector('button[type="submit"]');
    busy(btn, true, '로그인하는 중…');
    try {
      const { ok, data } = await authCall('/auth/v1/token?grant_type=password', { email, password });
      if (!ok || !data.access_token) {
        const t = String(data.msg || data.error_description || data.error_code || '');
        if (/confirm/i.test(t)) throw new Error('메일의 확인 링크를 먼저 눌러 주세요.');
        throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
      }
      sessionStorage.setItem(TOKEN_KEY, data.access_token);
      location.href = '/members.html';
    } catch (err) {
      login.password.value = '';
      showMsg(msg, err.message, false);
    } finally {
      busy(btn, false, '로그인');
    }
  });

  const forgot = document.getElementById('forgot');
  forgot.addEventListener('click', async () => {
    const email = login.email.value.trim();
    if (!validEmail(email)) return showMsg(msg, '위 칸에 이메일을 먼저 적고 눌러 주세요.', false);
    try { await authCall('/auth/v1/recover', { email }); } catch {}
    showMsg(msg, '메일을 확인해 주세요. 가입된 이메일이면 비밀번호를 다시 정하는 링크가 가요.', true);
  });
}

// 회원 전용 페이지
const members = document.getElementById('members');
if (members) {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) location.replace('/login.html');
  else {
    fetch('/api/members', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => {
        if (r.status === 401) { sessionStorage.removeItem(TOKEN_KEY); location.replace('/login.html'); return; }
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || '불러오지 못했어요.');
        document.getElementById('m-email').textContent = data.email;
        document.getElementById('m-content').textContent = data.content;
        members.hidden = false;
      })
      .catch((err) => showMsg(document.getElementById('msg'), err.message, false));
  }
  document.getElementById('logout').addEventListener('click', async () => {
    try { await authCall('/auth/v1/logout', null, token); } catch {}
    sessionStorage.removeItem(TOKEN_KEY);
    location.href = '/';
  });
}
