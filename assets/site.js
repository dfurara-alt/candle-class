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
