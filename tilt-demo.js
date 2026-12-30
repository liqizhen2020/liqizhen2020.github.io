(() => {
  const canvas = document.getElementById('tilt-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('demo-stage');
  const statusEl = document.getElementById('demo-status');
  const resetBtn = document.getElementById('demo-reset');
  const leftBtn = document.getElementById('demo-left');
  const rightBtn = document.getElementById('demo-right');

  const W = 400;
  const H = 430;
  const BAR_LEN = 334;
  const BALL_R = 15;
  const WALL_PAD = 18;
  const MIN_Y = 74;
  const MAX_Y = 382;
  const INK = '#291e33';

  const STAGES = [
    {
      name: 'Stage 1 / 3 · First Tilt',
      goal: { x: 282, y: 128, r: 24 },
      traps: [{ x: 164, y: 246, r: 19, amp: 0, speed: 0 }],
    },
    {
      name: 'Stage 2 / 3 · Thread the Gap',
      goal: { x: 118, y: 112, r: 23 },
      traps: [
        { x: 192, y: 256, r: 19, amp: 0, speed: 0 },
        { x: 268, y: 174, r: 19, amp: 0, speed: 0 },
      ],
    },
    {
      name: 'Stage 3 / 3 · Moving Trap',
      goal: { x: 200, y: 102, r: 23 },
      traps: [
        { x: 200, y: 204, r: 19, amp: 72, speed: 1.5 },
        { x: 110, y: 292, r: 18, amp: 0, speed: 0 },
        { x: 292, y: 292, r: 18, amp: 0, speed: 0 },
      ],
    },
  ];

  let stageIndex = 0;
  let leftY = 342;
  let rightY = 342;
  let ballX = W / 2;
  let ballY = 342 - BALL_R - 6;
  let ballVX = 0;
  let ballVY = 0;
  let spin = 0;
  let state = 'play'; // play | win | fail
  let dragging = false;
  let lastPointerX = 0;
  let heldDir = 0;
  let clock = 0;
  let winTimer = 0;
  let sparkles = [];

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function loadStage(idx, message) {
    stageIndex = (idx + STAGES.length) % STAGES.length;
    leftY = 344;
    rightY = 344;
    ballX = W / 2;
    ballY = leftY - BALL_R - 6;
    ballVX = 0;
    ballVY = 0;
    spin = 0;
    state = 'play';
    winTimer = 0;
    sparkles = [];
    if (stageEl) stageEl.textContent = STAGES[stageIndex].name;
    setStatus(message || 'Drag left or right to climb');
  }

  function applySwipe(dx) {
    if (state !== 'play') return;
    const gain = 0.85;
    if (dx < 0) leftY -= Math.abs(dx) * gain;
    else if (dx > 0) rightY -= Math.abs(dx) * gain;
    const maxDiff = BAR_LEN * 0.72;
    const diff = leftY - rightY;
    if (diff > maxDiff) leftY = rightY + maxDiff;
    if (diff < -maxDiff) rightY = leftY + maxDiff;
    leftY = Math.max(MIN_Y, Math.min(MAX_Y, leftY));
    rightY = Math.max(MIN_Y, Math.min(MAX_Y, rightY));
  }

  function barEndpoints() {
    const dy = rightY - leftY;
    const clamped = Math.max(-BAR_LEN * 0.85, Math.min(BAR_LEN * 0.85, dy));
    const halfDx = Math.sqrt(Math.max(100, BAR_LEN * BAR_LEN - clamped * clamped)) / 2;
    const midX = W / 2;
    return {
      x1: midX - halfDx,
      y1: leftY,
      x2: midX + halfDx,
      y2: rightY,
    };
  }

  function spawnSparkles(x, y, color) {
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.3;
      const spd = 70 + Math.random() * 120;
      sparkles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.7 + Math.random() * 0.35,
        color,
      });
    }
  }

  function step(dt) {
    clock += dt;
    const stage = STAGES[stageIndex];

    if (heldDir !== 0 && state === 'play') {
      applySwipe(heldDir * 240 * dt);
    }

    if (state === 'play') {
      // Gravity
      ballVY += 960 * dt;

      // Subtle hole magnetism (matches real game feel)
      const gdx = stage.goal.x - ballX;
      const gdy = stage.goal.y - ballY;
      const gDist = Math.hypot(gdx, gdy);
      if (gDist > 1 && gDist < stage.goal.r * 3.0) {
        const pull = (1 - gDist / (stage.goal.r * 3.0)) * 520;
        ballVX += (gdx / gDist) * pull * dt;
        ballVY += (gdy / gDist) * pull * dt;
      }

      ballX += ballVX * dt;
      ballY += ballVY * dt;

      // Bar collision (segment projection)
      const b = barEndpoints();
      const bx = b.x2 - b.x1;
      const by = b.y2 - b.y1;
      const lenSq = bx * bx + by * by;
      const t = Math.max(0, Math.min(1, ((ballX - b.x1) * bx + (ballY - b.y1) * by) / lenSq));
      const cx = b.x1 + bx * t;
      const cy = b.y1 + by * t;
      let nx = ballX - cx;
      let ny = ballY - cy;
      let dist = Math.hypot(nx, ny);
      const minDist = BALL_R + 5;

      if (dist < minDist) {
        if (dist < 0.001) {
          const len = Math.sqrt(lenSq);
          nx = by / len;
          ny = -bx / len;
          dist = 1;
        } else {
          nx /= dist;
          ny /= dist;
        }
        // Keep ball on upper side when resting on bar
        if (ny > 0.35 && ballY < cy + 4) {
          const len = Math.sqrt(lenSq);
          nx = by / len;
          ny = -bx / len;
        }
        ballX = cx + nx * minDist;
        ballY = cy + ny * minDist;

        const vn = ballVX * nx + ballVY * ny;
        if (vn < 0) {
          ballVX -= 1.05 * vn * nx;
          ballVY -= 1.05 * vn * ny;
        }
        // Gentle roll damping
        ballVX *= Math.max(0, 1 - 0.55 * dt);
      }

      // Side walls
      if (ballX < WALL_PAD + BALL_R) {
        ballX = WALL_PAD + BALL_R;
        ballVX = Math.abs(ballVX) * 0.25;
      } else if (ballX > W - WALL_PAD - BALL_R) {
        ballX = W - WALL_PAD - BALL_R;
        ballVX = -Math.abs(ballVX) * 0.25;
      }
      if (ballY < BALL_R + 12) {
        ballY = BALL_R + 12;
        if (ballVY < 0) ballVY = 0;
      }

      spin += (ballVX * dt) / BALL_R;

      // Check goal hole
      if (Math.hypot(stage.goal.x - ballX, stage.goal.y - ballY) < stage.goal.r * 0.88) {
        state = 'win';
        winTimer = 1.25;
        ballX = stage.goal.x;
        ballY = stage.goal.y;
        spawnSparkles(stage.goal.x, stage.goal.y, '#ffcb43');
        setStatus(stageIndex === STAGES.length - 1 ? 'Summit reached! Looping...' : 'In the gold hole! Next stage...');
      }

      // Check traps
      for (const trap of stage.traps) {
        const tx = trap.x + Math.sin(clock * trap.speed) * trap.amp;
        if (Math.hypot(tx - ballX, trap.y - ballY) < trap.r * 0.78) {
          state = 'fail';
          winTimer = 1.0;
          ballX = tx;
          ballY = trap.y;
          spawnSparkles(tx, trap.y, '#e494d0');
          setStatus('In a hole! Resetting...');
          break;
        }
      }

      // Dropped below screen
      if (ballY > H + BALL_R * 2) {
        state = 'fail';
        winTimer = 0.8;
        setStatus('Ball dropped! Level the bar');
      }
    } else {
      winTimer -= dt;
      if (winTimer <= 0) {
        if (state === 'win') loadStage(stageIndex + 1, 'Drag left or right to climb');
        else loadStage(stageIndex, 'Try again — swipe gently!');
      }
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
      s.life -= dt;
      if (s.life <= 0) sparkles.splice(i, 1);
    }
  }

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Warm storybook sky backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (stageIndex === 0) {
      bg.addColorStop(0, '#522541');
      bg.addColorStop(0.55, '#c45b4b');
      bg.addColorStop(1, '#ff9d57');
    } else if (stageIndex === 1) {
      bg.addColorStop(0, '#204447');
      bg.addColorStop(0.58, '#66a584');
      bg.addColorStop(1, '#b8e3a8');
    } else {
      bg.addColorStop(0, '#171530');
      bg.addColorStop(0.6, '#3c2e6b');
      bg.addColorStop(1, '#6850a1');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle rocky side silhouettes
    ctx.fillStyle = 'rgba(32, 18, 44, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(18, 0); ctx.lineTo(11, 130); ctx.lineTo(22, 270); ctx.lineTo(10, H); ctx.lineTo(0, H);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, 0); ctx.lineTo(W - 18, 0); ctx.lineTo(W - 11, 150); ctx.lineTo(W - 22, 290); ctx.lineTo(W - 10, H); ctx.lineTo(W, H);
    ctx.closePath(); ctx.fill();

    const stage = STAGES[stageIndex];

    // Golden goal hole with gentle glow
    const gx = stage.goal.x;
    const gy = stage.goal.y;
    const gr = stage.goal.r;
    const glow = ctx.createRadialGradient(gx, gy, gr * 0.6, gx, gy, gr * 2.5);
    glow.addColorStop(0, 'rgba(255, 224, 110, 0.55)');
    glow.addColorStop(1, 'rgba(255, 224, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(gx, gy, gr * 2.5, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#ffd250';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(gx, gy, gr + 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#2e120e';
    ctx.beginPath(); ctx.arc(gx, gy, gr - 2, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#fff096';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(gx, gy, gr - 5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();

    // Traps
    for (const trap of stage.traps) {
      const tx = trap.x + Math.sin(clock * trap.speed) * trap.amp;
      if (trap.amp > 0) {
        ctx.strokeStyle = 'rgba(228, 148, 208, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(trap.x - trap.amp, trap.y);
        ctx.lineTo(trap.x + trap.amp, trap.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#20142a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(tx, trap.y, trap.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#0e0816';
      ctx.beginPath(); ctx.arc(tx, trap.y + 2, trap.r * 0.72, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = '#e494d0';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(tx, trap.y, trap.r - 3, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
    }

    // Golden tilt bar + mint & coral knobs
    const b = barEndpoints();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = '#f5c86e';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = '#ffebb4';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1 - 2); ctx.lineTo(b.x2, b.y2 - 2); ctx.stroke();
    ctx.restore();

    // Knobs
    const drawKnob = (x, y, color) => {
      ctx.fillStyle = color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(x - 3.5, y - 3.5, 3, 0, Math.PI * 2); ctx.fill();
    };
    drawKnob(b.x1, b.y1, '#4cd7e5');
    drawKnob(b.x2, b.y2, '#fa5567');

    // Ball
    if (state !== 'fail' || winTimer > 0.5) {
      const scale = state === 'win' ? Math.max(0.2, winTimer / 1.25) : 1;
      ctx.save();
      ctx.translate(ballX, ballY);
      ctx.scale(scale, scale);

      ctx.fillStyle = '#fa5567';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Rotating spots
      ctx.fillStyle = 'rgba(168, 58, 78, 0.55)';
      for (let i = 0; i < 3; i++) {
        const a = spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cute eyes + smile
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-4.5, -2, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4.5, -2, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 1.5, 4.2, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();

      // Gloss highlight
      ctx.fillStyle = 'rgba(255, 240, 240, 0.88)';
      ctx.beginPath(); ctx.arc(-6, -6.5, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Sparkles
    for (const s of sparkles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 1.4));
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Pointer controls
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastPointerX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPointerX;
    lastPointerX = e.clientX;
    applySwipe(dx * 1.4);
  });
  const endDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Hold buttons for easy clicking
  function bindHold(btn, dir) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); heldDir = dir; });
    btn.addEventListener('pointerup', () => { heldDir = 0; });
    btn.addEventListener('pointerleave', () => { heldDir = 0; });
    btn.addEventListener('pointercancel', () => { heldDir = 0; });
  }
  bindHold(leftBtn, -1);
  bindHold(rightBtn, 1);

  if (resetBtn) {
    resetBtn.addEventListener('click', () => loadStage(stageIndex, 'Level bar — ready!'));
  }

  loadStage(0);

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - prev) / 1000);
    prev = now;
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
