// 사이트 설정 — 정해지면 여기만 고치면 된다.
// 카카오톡 채널 주소(예: https://pf.kakao.com/_xxxx/chat). 아직 미정이라 비워 둠.
const KAKAO_CHANNEL_URL = '';

// "카카오톡 상담" 버튼: 채널 주소가 있으면 카카오톡으로, 없으면 문의 폼으로 안내
document.querySelectorAll('[data-kakao]').forEach((btn) => {
  if (KAKAO_CHANNEL_URL) {
    btn.href = KAKAO_CHANNEL_URL;
    btn.target = '_blank';
    btn.rel = 'noopener';
    return;
  }
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const note = document.getElementById('kakao-note');
    if (note) note.hidden = false;
    const form = document.getElementById('inquiry');
    if (form) {
      form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      const first = form.querySelector('input[name="name"]');
      if (first) setTimeout(() => first.focus({ preventScroll: true }), 500);
    }
  });
});

// 문의 폼 보내기
const form = document.getElementById('inquiry-form');
if (form) {
  const msg = document.getElementById('form-msg');
  const show = (text, ok) => {
    msg.textContent = text;
    msg.className = 'msg ' + (ok ? 'msg-ok' : 'msg-err');
    msg.hidden = false;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const contact = form.contact.value.trim();
    const consent = form.querySelector('#f-consent').checked;
    if (!name || !contact) return show('이름과 연락처를 적어 주세요', false);
    if (!consent) return show('개인정보 수집·이용에 동의해 주세요', false);
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = '보내는 중…';
    try {
      const r = await fetch('/api/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, contact, message: form.message.value, website: form.website.value, consent }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.');
      form.reset();
      show('문의가 접수됐어요. 확인 후 연락드릴게요.', true);
    } catch (err) {
      show(err.message || '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.', false);
    } finally {
      btn.disabled = false;
      btn.textContent = '문의 보내기';
    }
  });
}
