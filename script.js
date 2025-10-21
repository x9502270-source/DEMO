// Canvas Boxing — single file game logic
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });

  // UI elements
  const playerHealthBar = document.getElementById('playerHealth');
  const cpuHealthBar = document.getElementById('cpuHealth');
  const overlay = document.getElementById('overlay');
  const resultEl = document.getElementById('result');
  const restartBtn = document.getElementById('restartBtn');

  // Resize canvas to fit element size
  function resize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(800, Math.floor(rect.width * devicePixelRatio));
    canvas.height = Math.max(480, Math.floor(rect.height * devicePixelRatio));
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // Game state
  const arena = {
    width: canvas.width / devicePixelRatio,
    height: canvas.height / devicePixelRatio,
    groundY: null
  };

  function resetArena() {
    arena.width = canvas.width / devicePixelRatio;
    arena.height = canvas.height / devicePixelRatio;
    arena.groundY = arena.height * 0.75;
  }

  // Player and CPU definitions
  class Boxer {
    constructor(opts) {
      this.x = opts.x;
      this.y = opts.y;
      this.width = 46;
      this.height = 120;
      this.color = opts.color;
      this.shorts = opts.shorts;
      this.fistColor = opts.fistColor;
      this.facing = opts.facing; // 1 = right, -1 = left
      this.speed = 3.2;
      this.vy = 0;
      this.health = 100;
      this.maxHealth = 100;
      this.isPunching = false;
      this.punchTimer = 0;
      this.punchCooldown = 0;
      this.stunned = 0;
      this.blocking = false;
    }

    rect() {
      return {
        left: this.x - this.width/2,
        top: this.y - this.height,
        right: this.x + this.width/2,
        bottom: this.y
      };
    }
  }

  let player, cpu;

  function initPlayers() {
    player = new Boxer({
      x: arena.width * 0.25,
      y: arena.groundY,
      color: '#ffd9c7',
      shorts: '#b80000', // red shorts (user)
      fistColor: '#ff495c',
      facing: 1
    });

    cpu = new Boxer({
      x: arena.width * 0.75,
      y: arena.groundY,
      color: '#d7eeff',
      shorts: '#0066cc', // blue shorts (cpu)
      fistColor: '#2b86ff',
      facing: -1
    });
  }

  // Input handling (arrow keys + space)
  const input = {
    left: false,
    right: false,
    up: false,
    down: false,
    punch: false
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'ArrowLeft') input.left = true;
    if (e.key === 'ArrowRight') input.right = true;
    if (e.key === 'ArrowUp') input.up = true;
    if (e.key === 'ArrowDown') input.down = true;
    if (e.code === 'Space') {
      input.punch = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft') input.left = false;
    if (e.key === 'ArrowRight') input.right = false;
    if (e.key === 'ArrowUp') input.up = false;
    if (e.key === 'ArrowDown') input.down = false;
    if (e.code === 'Space') input.punch = false;
  });

  // Utility helpers
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Draw background — stadium / ring aesthetic
  function drawBackground() {
    const w = arena.width, h = arena.height;
    // gradient sky
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#071423');
    g.addColorStop(0.4, '#082934');
    g.addColorStop(1, '#041621');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // soft radial vignette
    const rg = ctx.createRadialGradient(w/2, h*0.2, 50, w/2, h*0.2, w*0.95);
    rg.addColorStop(0, 'rgba(255,255,255,0.03)');
    rg.addColorStop(0.6, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // crowd - simple repeated shapes
    ctx.save();
    ctx.translate(0, h*0.04);
    for (let i = 0; i < w; i += 20) {
      const alpha = 0.03 + Math.abs(Math.sin((i + performance.now()*0.02)/60)) * 0.06;
      ctx.fillStyle = `rgba(8,20,30,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(i, h*0.12 + (i%40)/10, 8, 8, 0, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.restore();

    // ring floor
    ctx.fillStyle = '#061a21';
    ctx.fillRect(0, arena.groundY, w, h - arena.groundY);

    // ring ropes (subtle)
    const ropeColors = ['rgba(255,255,255,0.06)','rgba(255,255,255,0.04)','rgba(255,255,255,0.03)'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = ropeColors[i];
      ctx.fillRect(0, arena.groundY - (i*10 + 48), w, 2);
    }

    // center glow
    const cg = ctx.createRadialGradient(w/2, arena.groundY - 50, 10, w/2, arena.groundY - 50, 300);
    cg.addColorStop(0, 'rgba(255,200,120,0.06)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, arena.groundY - 300, w, 300);
  }

  // Draw a boxer (stylized)
  function drawBoxer(b) {
    const r = b.rect();
    // shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(b.x, arena.groundY + 8, b.width * 0.9, 12, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();

    // body (torso)
    ctx.save();
    ctx.translate(b.x, b.y);
    // simple sway by facing
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, -b.height*0.55, b.width*0.7, b.height*0.45, 0, 0, Math.PI*2);
    ctx.fill();

    // shorts
    ctx.fillStyle = b.shorts;
    ctx.beginPath();
    ctx.rect(-b.width*0.6, -b.height*0.25, b.width*1.2, b.height*0.28);
    ctx.fill();

    // legs
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.rect(-b.width*0.45, -b.height*0.25 + 34, b.width*0.35, b.height*0.55);
    ctx.fill();
    ctx.beginPath();
    ctx.rect(b.width*0.1, -b.height*0.25 + 34, b.width*0.35, b.height*0.55);
    ctx.fill();

    // head
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, -b.height + 20, 22, 26, 0, 0, Math.PI*2);
    ctx.fill();

    // gloves - punching animation
    const punchProgress = b.punchTimer / 12; // 0..1 when punching
    const fistReach = b.isPunching ? lerp(18, 48, punchProgress) : 18;
    const armY = -b.height + 40;

    // left glove
    const leftArmX = -18;
    const rightArmX = 18;

    // depending on facing, leading glove is on one side
    const lead = b.facing === 1 ? rightArmX : leftArmX;
    const trail = b.facing === 1 ? leftArmX : rightArmX;

    // trail arm (not punching)
    ctx.fillStyle = b.fistColor;
    ctx.beginPath();
    ctx.ellipse(trail, armY + 20, 14, 14, 0, 0, Math.PI*2);
    ctx.fill();

    // lead arm (maybe punching)
    const leadFistX = lead + (b.isPunching ? b.facing * fistReach : 0);
    ctx.beginPath();
    ctx.ellipse(leadFistX, armY + 16 - (b.isPunching ? punchProgress*6 : 0), 16, 16, 0, 0, Math.PI*2);
    ctx.fill();

    // small wrist band
    ctx.fillStyle = '#222';
    ctx.fillRect(leadFistX - 6, armY + 24, 12, 3);

    ctx.restore();

    // small status overlay (optional)
    if (b.stunned > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,200,100,0.06)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - b.height - 20, 40, 20, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Handle punches collision using punch box in front of boxer
  function punchHit(attacker, defender) {
    if (!attacker.isPunching) return false;
    // punch box in front of attacker
    const reach = 38 + (attacker.punchTimer / 12) * 18;
    const box = {
      left: attacker.x + attacker.facing * 8,
      top: attacker.y - attacker.height + 10,
      right: attacker.x + attacker.facing * reach,
      bottom: attacker.y - 20
    };
    const d = defender.rect();
    // A quick AABB overlap
    if (box.left < d.right && box.right > d.left && box.top < d.bottom && box.bottom > d.top) {
      return true;
    }
    return false;
  }

  // CPU simple behavior
  const cpuState = {
    lastDecision: 0,
    punchChance: 0.02,
    moveTargetY: null
  };

  function updateCPU(dt) {
    // simple AI: try to match player's Y position and punch when close
    // Decision tick
    cpuState.lastDecision -= dt;
    if (cpuState.lastDecision <= 0) {
      cpuState.lastDecision = 0.12 + Math.random()*0.18;
      // target y near player
      cpuState.moveTargetY = clamp(player.y + (Math.random()*80 - 40), arena.groundY - cpu.height, arena.groundY);
      // punch probability increases when horizontally close
      const distX = Math.abs(cpu.x - player.x);
      cpuState.punchChance = distX < 140 ? 0.16 : 0.02;
    }

    // move toward target y and also bracket player x a bit
    const dx = (player.x - cpu.x) * 0.01;
    cpu.x += clamp(dx, -cpu.speed*0.6, cpu.speed*0.6);

    // vertical smoothing
    if (cpuState.moveTargetY) {
      cpu.y = lerp(cpu.y, cpuState.moveTargetY, 0.12);
    }

    // keep inside arena bounds (don't cross center too much)
    cpu.x = clamp(cpu.x, arena.width*0.55, arena.width - 60);

    // attempt punch
    if (!cpu.isPunching && cpu.punchCooldown <= 0 && Math.random() < cpuState.punchChance) {
      // only punch if more or less facing player and in range
      if (Math.abs(cpu.x - player.x) < 220) {
        startPunch(cpu);
      }
    }
  }

  // Kick off a punch for boxer
  function startPunch(b) {
    if (b.punchCooldown > 0) return;
    b.isPunching = true;
    b.punchTimer = 0;
    b.punchCooldown = 35; // frames
  }

  // Apply damage
  function applyHit(attacker, defender) {
    // Prevent multiple hits per punch by requiring punchTimer to be in small window
    // We'll use remaining hit window check elsewhere
    // small damage based on closeness and whether defender is stunned
    let base = 8 + Math.round(Math.random()*6);
    // critical when very close
    const dx = Math.abs(attacker.x - defender.x);
    if (dx < 40) base += 4;
    defender.health = clamp(defender.health - base, 0, defender.maxHealth);
    defender.stunned = 12; // frames of stun
    // small knockback
    defender.x += attacker.facing * 14;
  }

  // Update loop
  let last = performance.now();
  let running = true;
  let winner = null;

  function update(now) {
    const dt = Math.min(40, now - last) / 1000; // seconds clamped
    last = now;

    // Recompute arena dims occasionally if canvas changed
    resetArena();

    if (!running) {
      draw();
      requestAnimationFrame(update);
      return;
    }

    // Player movement (arrow keys)
    if (player.stunned <= 0) {
      if (input.left) player.x -= player.speed;
      if (input.right) player.x += player.speed;
      if (input.up) player.y -= 3.6;
      if (input.down) player.y += 3.6;
    } else {
      // slight forced drift while stunned
      player.x += (Math.random()-0.5)*0.5;
    }

    // bounds
    player.x = clamp(player.x, 40, arena.width*0.5 - 20);
    player.y = clamp(player.y, arena.groundY - player.height, arena.groundY);

    // punching
    if (input.punch && !player.isPunching && player.punchCooldown <= 0) {
      startPunch(player);
    }

    // decrement cooldowns / timers (frame based counts)
    [player, cpu].forEach(b => {
      if (b.punchCooldown > 0) b.punchCooldown -= 1;
      if (b.stunned > 0) b.stunned -= 1;
      if (b.isPunching) {
        b.punchTimer += 1;
        // hit check occurs near mid of punch (timer 6)
        if (Math.round(b.punchTimer) === 6) {
          // who is target?
          const defender = (b === player) ? cpu : player;
          if (punchHit(b, defender)) {
            applyHit(b, defender);
          }
        }
        // end of punch animation
        if (b.punchTimer > 12) {
          b.isPunching = false;
          b.punchTimer = 0;
        }
      }
    });

    // CPU behavior update
    updateCPU( (dt) );

    // CPU movement safety limits (can't go past center)
    cpu.x = clamp(cpu.x, arena.width*0.5 + 20, arena.width - 60);
    cpu.y = clamp(cpu.y, arena.groundY - cpu.height, arena.groundY);

    // update UI health bars
    playerHealthBar.style.background = `linear-gradient(90deg,#8b0000 ${Math.max(0, player.health)}%, rgba(255,255,255,0.03) 0%)`;
    playerHealthBar.style.width = '100%';
    playerHealthBar.style.setProperty('--player-h', player.health);

    cpuHealthBar.style.background = `linear-gradient(90deg,#003a88 ${cpu.health}%, rgba(255,255,255,0.03) 0%)`;
    cpuHealthBar.style.width = '100%';

    // check win / lose
    if (player.health <= 0 || cpu.health <= 0) {
      running = false;
      winner = player.health <= 0 ? 'CPU' : 'YOU';
      showResult(winner);
    }

    draw();
    requestAnimationFrame(update);
  }

  // Draw health bars filling visually (custom)
  function drawHealthBars() {
    const w = 140, h = 10;
    // left (player)
    const x = 20, y = 12;
    ctx.save();
    // background
    ctx.fillStyle = '#062024';
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    // fill
    ctx.fillStyle = '#d33d3d';
    ctx.roundRect(x, y, (player.health / player.maxHealth) * w, h, 4);
    ctx.fill();
    ctx.restore();

    // right (cpu)
    ctx.save();
    const rx = arena.width - w - 20;
    ctx.fillStyle = '#062024';
    ctx.roundRect(rx, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = '#0a66d9';
    ctx.roundRect(rx, y, (cpu.health / cpu.maxHealth) * w, h, 4);
    ctx.fill();
    ctx.restore();
  }

  // UI show result
  function showResult(w) {
    overlay.classList.remove('hidden');
    resultEl.textContent = w === 'YOU' ? 'You win! 🥊' : 'CPU wins';
  }

  restartBtn.addEventListener('click', () => {
    overlay.classList.add('hidden');
    restart();
  });

  // Restart game
  function restart() {
    resetArena();
    initPlayers();
    player.health = player.maxHealth = 100;
    cpu.health = cpu.maxHealth = 100;
    running = true;
    winner = null;
    last = performance.now();
    requestAnimationFrame(update);
  }

  // Canvas draw loop
  function draw() {
    // clear
    ctx.clearRect(0, 0, arena.width, arena.height);
    drawBackground();

    // ring center line
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.02)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(arena.width/2, arena.groundY - 220);
    ctx.lineTo(arena.width/2, arena.groundY + 120);
    ctx.stroke();
    ctx.restore();

    // draw players (the farther one first)
    if (cpu.x < player.x) {
      drawBoxer(cpu); drawBoxer(player);
    } else {
      drawBoxer(player); drawBoxer(cpu);
    }

    // show names and health bars on canvas too
    drawHealthBars();

    // instructions small
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = '12px system-ui';
    ctx.fillText('Arrow keys: move • Space: punch', 20, arena.height - 16);
    ctx.restore();
  }

  // small helper to draw rounded rect (polyfill)
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
      if (w < 2 * r) r = w / 2;
      if (h < 2 * r) r = h / 2;
      this.beginPath();
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }

  // initialize and start
  resetArena();
  initPlayers();
  last = performance.now();
  requestAnimationFrame(update);

  // tiny accessibility: focus so keyboard works
  window.focus();
})();