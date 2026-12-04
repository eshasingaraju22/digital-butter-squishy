(() => {
  'use strict';

  const canvas = document.querySelector('#butter');
  const ctx = canvas.getContext('2d');
  const countOutput = document.querySelector('#count');
  const softnessInput = document.querySelector('#softness');
  const softnessLabel = document.querySelector('#softness-label');
  const soundButton = document.querySelector('#sound');
  const soundLabel = document.querySelector('#sound-label');
  const milestoneBanner = document.querySelector('#milestone-banner');
  const milestoneTitle = document.querySelector('#milestone-title');
  const milestoneMessage = document.querySelector('#milestone-message');
  const sixtySeven = document.querySelector('#sixty-seven');
  const announcement = document.querySelector('#announcement');
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const read = (key, fallback) => {
    try { const value = localStorage.getItem(key); return value === null ? fallback : value; }
    catch { return fallback; }
  };
  const save = (key, value) => { try { localStorage.setItem(key, String(value)); } catch { /* Storage is optional. */ } };
  let count = Math.max(0, Math.floor(Number(read('butter-squishes', 0)) || 0));
  let softness = clamp(Number(read('butter-softness', 65)) || 0, 0, 100) / 100;
  let width = 1, height = 1, blockWidth = 1, blockHeight = 1;
  let activePointer = null, keyboardActive = false, pressed = false;
  let grabX = 0, grabY = 0, dragX = 0, dragY = 0;
  let pressure = 0, pressureVelocity = 0;
  let soundEnabled = false, audioContext, noiseBuffer;
  let frame = 0, lastTime = 0, lastSound = 0;
  let bannerTimer, takeoverTimer;
  const columns = 32, rows = 12;
  const vertices = [];
  const triangles = [];
  const texture = document.createElement('canvas');
  texture.width = 1600;
  texture.height = 520;
  const paint = texture.getContext('2d');

  // An original, self-contained butter illustration. The text is part of the
  // texture, so it stretches with the surface instead of floating above it.
  function makeTexture() {
    const p = paint;
    const x = 24, y = 24, w = 1552, h = 472, r = 42;
    const rounded = () => { p.beginPath(); p.roundRect(x, y, w, h, r); };
    p.clearRect(0, 0, texture.width, texture.height);
    rounded();
    const base = p.createLinearGradient(0, y, 0, y + h);
    base.addColorStop(0, '#fff3b4');
    base.addColorStop(.09, '#ffe9a0');
    base.addColorStop(.58, '#ffe69a');
    base.addColorStop(.9, '#f9dc83');
    base.addColorStop(1, '#dcb74f');
    p.fillStyle = base;
    p.fill();
    p.save();
    p.clip();
    const glow = p.createRadialGradient(380, 110, 25, 550, 170, 970);
    glow.addColorStop(0, '#fff9d38c');
    glow.addColorStop(.65, '#fff6bf22');
    glow.addColorStop(1, '#eac65c18');
    p.fillStyle = glow;
    p.fillRect(0, 0, 1600, 520);

    // Subtle deterministic mottling makes the surface feel soft and tactile.
    let seed = 73;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 150; i++) {
      const cx = random() * 1600, cy = random() * 520, radius = 15 + random() * 100;
      const spot = p.createRadialGradient(cx, cy, 0, cx, cy, radius);
      spot.addColorStop(0, i % 2 ? '#fffbd30e' : '#c3952706');
      spot.addColorStop(1, '#fff1a800');
      p.fillStyle = spot;
      p.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    const edge = p.createLinearGradient(x, 0, x + 30, 0);
    edge.addColorStop(0, '#d1ac5755'); edge.addColorStop(.4, '#ffffd977'); edge.addColorStop(1, '#fff1b000');
    p.fillStyle = edge; p.fillRect(x, y, 30, h);
    const rightEdge = p.createLinearGradient(x + w - 22, 0, x + w, 0);
    rightEdge.addColorStop(0, '#dbb45c00'); rightEdge.addColorStop(1, '#c59a4166');
    p.fillStyle = rightEdge; p.fillRect(x + w - 22, y, 22, h);
    p.lineWidth = 10; p.strokeStyle = '#fff9c756';
    p.beginPath(); p.moveTo(65, 35); p.bezierCurveTo(500, 22, 1100, 24, 1518, 38); p.stroke();
    p.lineWidth = 8; p.strokeStyle = '#c39a3e22';
    p.beginPath(); p.moveTo(60, 486); p.bezierCurveTo(550, 492, 1100, 492, 1540, 480); p.stroke();

    p.fillStyle = '#155080';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.save(); p.translate(935, 238); p.rotate(-.012);
    p.font = '800 43px Arial, sans-serif'; p.fillText('SALTED', 0, -119);
    p.scale(.87, 1.12); p.font = '900 171px Arial, sans-serif'; p.fillText('BUTTER', 0, 12); p.restore();
    p.save(); p.translate(377, 242); p.scale(.79, 1);
    p.font = '700 159px Arial, sans-serif'; p.fillText('4', -48, -4);
    p.font = '600 76px Arial, sans-serif'; p.fillText('oz.', 64, 26);
    p.font = '500 49px Arial, sans-serif'; p.fillText('NET WT. (113 G)', 0, 106);
    p.restore();
    p.restore();
    rounded(); p.strokeStyle = '#dcba6a55'; p.lineWidth = 2; p.stroke();
  }

  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      vertices.push({ u: col / columns, v: row / rows, dx: 0, dy: 0, vx: 0, vy: 0, x: 0, y: 0 });
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const a = row * (columns + 1) + col, b = a + 1, c = a + columns + 1, d = c + 1;
      triangles.push([a, b, c], [b, d, c]);
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    blockWidth = Math.min(width * .86, height * 2.6);
    blockHeight = blockWidth * texture.height / texture.width;
    draw();
    wake();
  }

  function drawTriangle(a, b, c) {
    const sx0 = a.u * texture.width, sy0 = a.v * texture.height;
    const sx1 = b.u * texture.width, sy1 = b.v * texture.height;
    const sx2 = c.u * texture.width, sy2 = c.v * texture.height;
    const determinant = sx0 * (sy1 - sy2) + sx1 * (sy2 - sy0) + sx2 * (sy0 - sy1);
    const xx = (a.x * (sy1 - sy2) + b.x * (sy2 - sy0) + c.x * (sy0 - sy1)) / determinant;
    const xy = (a.y * (sy1 - sy2) + b.y * (sy2 - sy0) + c.y * (sy0 - sy1)) / determinant;
    const yx = (a.x * (sx2 - sx1) + b.x * (sx0 - sx2) + c.x * (sx1 - sx0)) / determinant;
    const yy = (a.y * (sx2 - sx1) + b.y * (sx0 - sx2) + c.y * (sx1 - sx0)) / determinant;
    const tx = a.x - xx * sx0 - yx * sy0;
    const ty = a.y - xy * sx0 - yy * sy0;
    const centerX = (a.x + b.x + c.x) / 3, centerY = (a.y + b.y + c.y) / 3;
    ctx.save(); ctx.beginPath();
    // A tiny overlap prevents antialiasing seams between adjacent triangles.
    for (const [i, vertex] of [a, b, c].entries()) {
      const dx = vertex.x - centerX, dy = vertex.y - centerY;
      const length = Math.hypot(dx, dy) || 1;
      const px = vertex.x + dx / length * .65, py = vertex.y + dy / length * .65;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.clip(); ctx.transform(xx, xy, yx, yy, tx, ty);
    ctx.drawImage(texture, 0, 0); ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const cx = width / 2, cy = height / 2;
    ctx.save();
    ctx.translate(cx + dragX * pressure * .06, cy + blockHeight * .46);
    ctx.scale(blockWidth * (.49 + pressure * .025), blockHeight * (.10 - pressure * .015));
    const shadow = ctx.createRadialGradient(0, 0, .1, 0, 0, 1);
    shadow.addColorStop(0, '#8a621b28'); shadow.addColorStop(.65, '#9e77221a'); shadow.addColorStop(1, '#9e772200');
    ctx.fillStyle = shadow; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
    for (const vertex of vertices) {
      vertex.x = cx + (vertex.u - .5) * blockWidth + vertex.dx * blockWidth;
      vertex.y = cy + (vertex.v - .5) * blockHeight + vertex.dy * blockHeight;
    }
    for (const triangle of triangles) drawTriangle(...triangle.map(i => vertices[i]));

    if (pressure > .015) {
      // A faint concave shadow follows the fingertip on the deformed surface.
      const px = cx + grabX * blockWidth + dragX * .25;
      const py = cy + grabY * blockHeight + dragY * .25;
      const radius = blockHeight * .32;
      ctx.save();
      ctx.beginPath();
      const edge = [
        ...vertices.slice(0, columns + 1),
        ...Array.from({ length: rows }, (_, i) => vertices[(i + 1) * (columns + 1) + columns]),
        ...vertices.slice(rows * (columns + 1), (rows + 1) * (columns + 1)).reverse(),
        ...Array.from({ length: rows }, (_, i) => vertices[(rows - i) * (columns + 1)]),
      ];
      edge.forEach((v, i) => i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y));
      ctx.closePath(); ctx.clip();
      ctx.globalAlpha = clamp(pressure, 0, 1) * .8;
      const dent = ctx.createRadialGradient(px, py - radius * .1, 0, px, py, radius);
      dent.addColorStop(0, '#97712a21'); dent.addColorStop(.5, '#a47a2812'); dent.addColorStop(1, '#a47a2800');
      ctx.fillStyle = dent; ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2); ctx.restore();
    }
  }

  function animate(now) {
    frame = 0;
    if (document.hidden) { lastTime = 0; return; }
    const dt = Math.min(lastTime ? (now - lastTime) / 1000 : 1 / 60, 1 / 30);
    lastTime = now;
    const reduced = motionPreference.matches;
    const stiffness = reduced ? 220 : 185 - softness * 118;
    const damping = reduced ? 29 : 16 - softness * 5.8;
    const targetPressure = pressed ? 1 : 0;
    pressureVelocity += ((targetPressure - pressure) * stiffness - pressureVelocity * damping) * dt;
    pressure += pressureVelocity * dt;
    const strength = .3 + softness * .7;
    let energy = Math.abs(pressureVelocity) + Math.abs(targetPressure - pressure);
    for (const vertex of vertices) {
      const u = vertex.u - .5, v = vertex.v - .5;
      const distance = ((u - grabX) * 2) ** 2 + ((v - grabY) * .8) ** 2;
      const influence = Math.exp(-distance * 3.3);
      const amount = pressure * strength;
      let targetX = u * .115 * amount + (u - grabX) * influence * .10 * amount;
      let targetY = -v * .29 * amount + (grabY - v) * influence * .16 * amount;
      targetX += (dragX / blockWidth) * influence * pressure * .82;
      targetY += (dragY / blockHeight) * influence * pressure * .68;
      vertex.vx += ((targetX - vertex.dx) * stiffness * 1.6 - vertex.vx * damping * 1.2) * dt;
      vertex.vy += ((targetY - vertex.dy) * stiffness * 1.6 - vertex.vy * damping * 1.2) * dt;
      vertex.dx += vertex.vx * dt; vertex.dy += vertex.vy * dt;
      energy += Math.abs(vertex.vx) + Math.abs(vertex.vy);
    }
    draw();
    if (pressed || energy > .008) frame = requestAnimationFrame(animate);
    else { lastTime = 0; }
  }

  function wake() { if (!frame && !document.hidden) frame = requestAnimationFrame(animate); }

  function updateCount() {
    countOutput.value = count.toLocaleString();
    countOutput.textContent = count.toLocaleString();
    // Keep large saved totals within the counter's corner on small screens.
    countOutput.style.fontSize = count >= 10000 ? 'clamp(2.4rem, 6vw, 6rem)' : '';
    save('butter-squishes', count);
  }

  function clearCelebrations() {
    clearTimeout(bannerTimer);
    clearTimeout(takeoverTimer);
    milestoneBanner.hidden = true;
    sixtySeven.hidden = true;
  }

  function celebrateSquish() {
    if (count === 67) {
      clearCelebrations();
      sixtySeven.hidden = false;
      announcement.textContent = '67! A very important butter moment.';
      takeoverTimer = setTimeout(() => { sixtySeven.hidden = true; }, 2500);
      return;
    }
    if (count % 50 !== 0) return;
    clearTimeout(bannerTimer);
    milestoneTitle.textContent = `${count.toLocaleString()} squishes!`;
    milestoneMessage.textContent = [
      'you’re on a butter roll ♡',
      'a little softer, a little happier.',
      'butter days ahead ♡',
      'certified squish sweetheart.',
    ][(count / 50 - 1) % 4];
    milestoneBanner.hidden = false;
    bannerTimer = setTimeout(() => { milestoneBanner.hidden = true; }, 3500);
  }

  function begin(x, y) {
    pressed = true;
    grabX = clamp((x - width / 2) / blockWidth, -.45, .45);
    grabY = clamp((y - height / 2) / blockHeight, -.4, .4);
    dragX = 0; dragY = 0;
    count++; updateCount(); playSound(false); wake();
    celebrateSquish();
  }

  function release() {
    if (!pressed) return;
    pressed = false;
    playSound(true); wake();
  }

  function cancelInteraction() {
    const pointer = activePointer;
    activePointer = null; keyboardActive = false;
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    release();
  }

  function position(event) {
    const bounds = canvas.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  canvas.addEventListener('pointerdown', event => {
    if (activePointer !== null || keyboardActive || event.button !== 0) return;
    const p = position(event);
    const withinButter = Math.abs(p.x - width / 2) < blockWidth * .5 && Math.abs(p.y - height / 2) < blockHeight * .5;
    if (!withinButter) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    activePointer = event.pointerId;
    canvas.setPointerCapture(event.pointerId);
    begin(p.x, p.y);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== activePointer) return;
    const p = position(event);
    dragX = clamp(p.x - width / 2 - grabX * blockWidth, -blockWidth * .28, blockWidth * .28);
    dragY = clamp(p.y - height / 2 - grabY * blockHeight, -blockHeight * .65, blockHeight * .65);
    if (Math.hypot(event.movementX, event.movementY) > 5 && performance.now() - lastSound > 140) playSound(false, .45);
    wake();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => { if (event.pointerId === activePointer) cancelInteraction(); });
  }
  canvas.addEventListener('keydown', event => {
    if (![' ', 'Enter'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || keyboardActive || activePointer !== null) return;
    keyboardActive = true; begin(width / 2, height / 2);
  });
  canvas.addEventListener('keyup', event => {
    if ([' ', 'Enter'].includes(event.key) && keyboardActive) {
      event.preventDefault(); keyboardActive = false; release();
    }
  });
  // Assistive technologies may invoke click without a pointer or key event.
  canvas.addEventListener('click', event => {
    if (event.detail === 0 && !pressed && !keyboardActive) {
      begin(width / 2, height / 2); setTimeout(release, 180);
    }
  });
  canvas.addEventListener('blur', cancelInteraction);
  window.addEventListener('blur', cancelInteraction);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelInteraction(); cancelAnimationFrame(frame); frame = 0; lastTime = 0;
    } else wake();
  });

  function updateSoftness() {
    softness = Number(softnessInput.value) / 100;
    const label = softness < .3 ? 'firm' : softness < .75 ? 'soft' : 'extra squishy';
    softnessLabel.value = label; softnessLabel.textContent = label;
    softnessInput.setAttribute('aria-valuetext', label);
    softnessInput.style.background = `linear-gradient(to right, var(--pink) ${softness * 100}%, #d9bc6d ${softness * 100}%)`;
    save('butter-softness', Math.round(softness * 100));
    wake();
  }
  softnessInput.value = String(softness * 100);
  softnessInput.addEventListener('input', updateSoftness);

  function initializeAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio is unavailable');
    if (!audioContext) {
      audioContext = new Audio();
      noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * .6, audioContext.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let sample = 0;
      for (let i = 0; i < data.length; i++) {
        sample = (sample + (Math.random() * 2 - 1) * .08) / 1.02;
        data[i] = sample * 3;
      }
    }
    return audioContext.resume();
  }

  function playSound(releasing, volume = 1) {
    if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;
    const time = audioContext.currentTime;
    lastSound = performance.now();
    const duration = releasing ? .22 : .32 + softness * .12;
    const noise = audioContext.createBufferSource(); noise.buffer = noiseBuffer;
    const filter = audioContext.createBiquadFilter(); filter.type = 'lowpass'; filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(releasing ? 400 : 1100, time);
    filter.frequency.exponentialRampToValueAtTime(releasing ? 900 : 220, time + duration);
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime((releasing ? .10 : .19) * volume, time + .03);
    gain.gain.exponentialRampToValueAtTime(.001, time + duration);
    noise.connect(filter); filter.connect(gain); gain.connect(audioContext.destination);
    noise.start(time); noise.stop(time + duration);
    noise.onended = () => { noise.disconnect(); filter.disconnect(); gain.disconnect(); };
    const tone = audioContext.createOscillator(); tone.type = 'sine';
    const toneGain = audioContext.createGain();
    tone.frequency.setValueAtTime(releasing ? 110 : 170, time);
    tone.frequency.exponentialRampToValueAtTime(releasing ? 185 : 65, time + duration);
    toneGain.gain.setValueAtTime(.001, time);
    toneGain.gain.exponentialRampToValueAtTime(.075 * volume, time + .025);
    toneGain.gain.exponentialRampToValueAtTime(.001, time + duration);
    tone.connect(toneGain); toneGain.connect(audioContext.destination);
    tone.start(time); tone.stop(time + duration);
    tone.onended = () => { tone.disconnect(); toneGain.disconnect(); };
  }

  soundButton.addEventListener('click', async () => {
    try {
      const enabling = !soundEnabled;
      if (enabling) await initializeAudio();
      soundEnabled = enabling;
      soundButton.setAttribute('aria-pressed', String(soundEnabled));
      soundLabel.textContent = soundEnabled ? 'sound on' : 'sound off';
      announcement.textContent = soundEnabled ? 'Squish sounds on.' : 'Squish sounds off.';
      if (soundEnabled) playSound(false, .6);
    } catch {
      soundEnabled = false;
      soundButton.setAttribute('aria-pressed', 'false');
      soundLabel.textContent = 'unavailable';
      announcement.textContent = 'Sound is unavailable in this browser. You can still squish the butter.';
    }
  });

  document.querySelector('#reset').addEventListener('click', () => {
    cancelInteraction();
    count = 0; updateCount();
    pressure = 0; pressureVelocity = 0; dragX = 0; dragY = 0;
    for (const v of vertices) { v.dx = 0; v.dy = 0; v.vx = 0; v.vy = 0; }
    clearCelebrations();
    announcement.textContent = 'Fresh butter. Squish counter reset to zero.';
    wake();
  });

  makeTexture(); updateCount(); updateSoftness();
  new ResizeObserver(resize).observe(canvas);
  motionPreference.addEventListener('change', wake);
  resize();
})();
