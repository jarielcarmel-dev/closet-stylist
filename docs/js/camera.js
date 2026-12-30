// צילום עם מדריך עמידה. כל התמונות באותו יחס 3:4, כדי שאפשר יהיה להרכיב אותן זו על זו
import { h, toast } from './ui.js';

// רשת 3x3 כמו במצלמת האייפון
export function guideSvg() {
  const lines = [1, 2].map((i) => `<line x1="${i * 100}" x2="${i * 100}" y1="0" y2="400"/><line x1="0" x2="300" y1="${(i * 400) / 3}" y2="${(i * 400) / 3}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400" preserveAspectRatio="none" stroke="#fff" stroke-opacity=".65" stroke-width="1" vector-effect="non-scaling-stroke">${lines}</svg>`;
}

/** פותח מצלמה עם מדריך. מחזיר data URL, או null אם סגרו. ghost: תמונה קודמת ליישור */
export function capture({ ghost } = {}) {
  return new Promise((resolve) => {
    let stream;
    let facing = 'user';
    let timer;
    let result = null;
    const video = h('video', { muted: true, playsInline: true, autoplay: true });
    const guide = h('div', { class: 'guide' });
    guide.innerHTML = guideSvg();
    const ghostImg = ghost && h('img', { class: 'ghost-photo', src: ghost, alt: '' });
    const stage = h('div', { class: 'camera-stage' }, video, ghostImg, guide);
    const countdown = h('b', { class: 'countdown' });
    stage.append(countdown);
    const delay = h('select', { 'aria-label': 'טיימר' }, [3, 10].map((s) => h('option', { value: s, selected: s === 10 }, `${s} שניות`)));
    const shoot = h('button', { class: 'primary', type: 'button', disabled: true }, 'צילום');
    const modal = h('dialog', { class: 'camera' },
      stage,
      h('p', { class: 'small' }, 'הטלפון יציב בגובה המותניים. עומדים בעמודה האמצעית, המותניים במרכז המסך, וכל הגוף בתוך התמונה.'),
      h('div', { class: 'row' }, delay, shoot,
        h('button', { type: 'button', onclick: () => { facing = facing === 'user' ? 'environment' : 'user'; start(); } }, 'החלף מצלמה'),
        h('button', { type: 'button', onclick: () => modal.close() }, 'ביטול')));

    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      stop();
      shoot.disabled = true;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1920 } } });
        if (!modal.open) return stop();
        video.srcObject = stream;
        // במצלמה קדמית מציגים כמו מראה, אבל שומרים תמונה רגילה
        stage.classList.toggle('mirror', facing === 'user');
        await video.play();
        shoot.disabled = false;
      } catch {
        toast('אין גישה למצלמה. אפשר לצלם באייפון לפי הקווים ולבחור מהגלריה.');
      }
    }
    shoot.addEventListener('click', () => {
      let left = Number(delay.value);
      shoot.disabled = true;
      countdown.textContent = left;
      timer = setInterval(() => {
        left -= 1;
        countdown.textContent = left || '';
        if (left) return;
        clearInterval(timer);
        // חיתוך מרכזי ל-3:4, זהה למה שרואים על המסך
        const { videoWidth: vw, videoHeight: vh } = video;
        const width = Math.min(vw, vh * 0.75);
        const height = width / 0.75;
        const canvas = h('canvas', { width: 900, height: 1200 });
        canvas.getContext('2d').drawImage(video, (vw - width) / 2, (vh - height) / 2, width, height, 0, 0, 900, 1200);
        result = canvas.toDataURL('image/jpeg', 0.85);
        modal.close();
      }, 1000);
    });
    modal.addEventListener('close', () => { clearInterval(timer); stop(); modal.remove(); resolve(result); });
    document.body.append(modal);
    modal.showModal();
    start();
  });
}
