/* The flipbook (Grok's session C, 2026-12-06): a manifest over the pictures already kept, played by
 * the still viewer with a playhead. Each frame shows from its own time until the next one's; the
 * changed boxes are drawn over the picture, never baked into it. */
(async () => {
  const $ = (id) => document.getElementById(id);
  const site = await fetch('site.json')
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  if (site.label) {
    $('strip').textContent = site.label;
    $('strip').className = `strip strip-${site.mode}`;
    $('strip').hidden = false;
  }
  const run = new URLSearchParams(location.search).get('run') || '';
  const launch = run.split('/')[0];
  const flip = await fetch(`records/${run}/flip.json`)
    .then((r) => (r.ok ? r.json() : undefined))
    .catch(() => undefined);
  if (!flip) {
    $('where').textContent = 'No pictures were kept for this run.';
    return;
  }
  const frames = flip.frames;
  const total = frames.reduce((a, f) => a + Math.max(1, f.dur), 0);
  $('head').max = String(frames.length - 1);
  $('bar').innerHTML = frames
    .map(
      (f, i) =>
        `<div data-i="${i}" style="height:${Math.max(4, Math.round(f.chg * 40))}px" title="step ${f.st ?? '?'}: ${Math.round(f.chg * 1000) / 10}%"></div>`,
    )
    .join('');
  const pics = new Map();
  const src = (img) => `records/${launch}/shots/${img}.png`;
  function show(i) {
    const f = frames[i];
    $('pic').src = src(f.img);
    $('head').value = String(i);
    $('where').textContent =
      `step ${f.st ?? '?'} · ${(f.t / 1000).toFixed(1)} s · changed ${!f.chg ? '0%' : f.chg < 0.001 ? 'under 0.1%' : `${Math.round(f.chg * 1000) / 10}%`} · ${i + 1} of ${frames.length}`;
    for (const b of document.querySelectorAll('#stage .box')) b.remove();
    const scale = () => $('pic').clientWidth / (flip.w || $('pic').naturalWidth || 1);
    $('pic').onload = () => {
      for (const b of f.boxes ?? []) {
        const d = document.createElement('div');
        d.className = 'box';
        const k = scale();
        Object.assign(d.style, {
          left: `${b[0] * k}px`,
          top: `${b[1] * k}px`,
          width: `${b[2] * k}px`,
          height: `${b[3] * k}px`,
        });
        $('stage').append(d);
      }
    };
    for (const d of document.querySelectorAll('#bar div'))
      d.classList.toggle('on', Number(d.dataset.i) === i);
    if (!pics.has(i + 1) && frames[i + 1]) {
      const im = new Image();
      im.src = src(frames[i + 1].img);
      pics.set(i + 1, im);
    }
  }
  $('head').addEventListener('input', () => show(Number($('head').value)));
  $('bar').addEventListener('click', (e) => e.target.dataset.i && show(Number(e.target.dataset.i)));
  let timer;
  $('play').addEventListener('click', () => {
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
      $('play').textContent = 'Play';
      return;
    }
    $('play').textContent = 'Pause';
    let i = Number($('head').value);
    const step = () => {
      show(i);
      const wait = Math.min(3000, Math.max(300, frames[i].dur));
      i = (i + 1) % frames.length;
      timer = setTimeout(step, wait);
    };
    step();
  });
  void total;
  show(0);
})();
