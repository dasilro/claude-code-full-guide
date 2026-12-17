'use strict';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const W = 800;
const H = 600;

// ── Input ─────────────────────────────────────────────────────────────────────
const keys = {};
const justPressed = {};

function pressed(code) {
  const val = justPressed[code];
  justPressed[code] = false;
  return val;
}

const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

window.addEventListener('keydown', e => {
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  if (!e.repeat) justPressed[e.code] = true;
  keys[e.code] = true;
});

window.addEventListener('keyup', e => {
  keys[e.code] = false;
});

// Avoid stuck keys when the window loses focus
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

// ── Utils ─────────────────────────────────────────────────────────────────────
const wrap  = (v, max) => ((v % max) + max) % max;
const dist  = (a, b)   => Math.hypot(a.x - b.x, a.y - b.y);
const rand  = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));

// ── Bullet ────────────────────────────────────────────────────────────────────
class Bullet {
  constructor(x, y, angle) {
    this.x = x;
    this.y = y;
    const SPEED = 520;
    this.vx = Math.cos(angle) * SPEED;
    this.vy = Math.sin(angle) * SPEED;
    this.ttl  = 1.1;
    this.radius = 2;
    this.dead = false;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── Asteroid ──────────────────────────────────────────────────────────────────
const RADII  = [0, 16, 30, 50];   // per size 1, 2, 3
const SPEEDS = [0, 85, 55, 32];   // base speed per size
const POINTS = [0, 100, 50, 20];  // points per size

class Asteroid {
  constructor(x, y, size = 3) {
    this.x    = x;
    this.y    = y;
    this.size = size;
    this.radius = RADII[size];
    this.dead = false;

    const angle = rand(0, Math.PI * 2);
    const speed = SPEEDS[size] + rand(-15, 15);
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.rotSpeed = rand(-1.2, 1.2);
    this.rot = rand(0, Math.PI * 2);

    // Irregular polygon
    const n = randInt(8, 13);
    this.verts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = this.radius * rand(0.6, 1.0);
      this.verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }

  update(dt) {
    this.x   = wrap(this.x + this.vx * dt, W);
    this.y   = wrap(this.y + this.vy * dt, H);
    this.rot += this.rotSpeed * dt;
  }

  split() {
    if (this.size <= 1) return [];
    return [
      new Asteroid(this.x, this.y, this.size - 1),
      new Asteroid(this.x, this.y, this.size - 1),
    ];
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';
    ctx.beginPath();
    ctx.moveTo(this.verts[0][0], this.verts[0][1]);
    for (let i = 1; i < this.verts.length; i++)
      ctx.lineTo(this.verts[i][0], this.verts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

// ── Ship ──────────────────────────────────────────────────────────────────────
class Ship {
  constructor() { this.reset(); }

  reset() {
    this.x      = W / 2;
    this.y      = H / 2;
    this.angle  = -Math.PI / 2;
    this.vx     = 0;
    this.vy     = 0;
    this.radius = 12;
    this.thrusting     = false;
    this.invincible    = 3;
    this.shootCooldown = 0;
    this.tripleShot    = 0;   // seconds left of Triple Shot
    this.shield        = 0;   // seconds left of shield
    this.slow          = 0;   // seconds left of Slow Motion
    this.hyper         = 0;   // seconds left of Hyper Speed
    this.dead          = false;
  }

  update(dt) {
    if (this.dead) return;
    if (this.invincible    > 0) this.invincible    -= dt;
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    if (this.tripleShot    > 0) this.tripleShot    -= dt;
    if (this.shield        > 0) this.shield        -= dt;
    if (this.slow          > 0) this.slow          -= dt;
    if (this.hyper         > 0) this.hyper         -= dt;

    // Hyper Speed: much higher acceleration (and so top speed) plus faster turning
    const boost  = this.hyper > 0;
    const ROT   = boost ? 5 : 3.5;   // rad/s
    const THRUST = boost ? 700 : 260;  // px/s²
    const DRAG   = 0.987;

    if (keys['ArrowLeft'])  this.angle -= ROT * dt;
    if (keys['ArrowRight']) this.angle += ROT * dt;

    this.thrusting = !!keys['ArrowUp'];
    if (this.thrusting) {
      this.vx += Math.cos(this.angle) * THRUST * dt;
      this.vy += Math.sin(this.angle) * THRUST * dt;
    }

    this.vx *= DRAG;
    this.vy *= DRAG;
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
  }

  tryShoot() {
    if (this.shootCooldown > 0 || this.dead) return [];
    this.shootCooldown = 0.2;
    const NOSE = 21;
    const ox = this.x + Math.cos(this.angle) * NOSE;
    const oy = this.y + Math.sin(this.angle) * NOSE;
    if (this.tripleShot > 0) {
      return [-TRIPLE_SPREAD, 0, TRIPLE_SPREAD]
        .map(d => new Bullet(ox, oy, this.angle + d));
    }
    return [new Bullet(ox, oy, this.angle)];
  }

  draw() {
    if (this.dead) return;

    // Energy circle (blinks during the last 1.5 s)
    if (this.shield > 0 && (this.shield > 1.5 || Math.floor(this.shield * 8) % 2 === 1)) {
      ctx.strokeStyle = '#4f4';
      ctx.lineWidth   = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 24, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Blink while invincible after respawn
    if (this.invincible > 0 && Math.floor(this.invincible * 8) % 2 === 0) return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth   = 1.5;
    ctx.lineJoin    = 'round';

    // Classic silhouette: triangle with a rear notch
    ctx.beginPath();
    ctx.moveTo( 20,  0);   // nose
    ctx.lineTo(-12, -9);   // left wing
    ctx.lineTo( -7,  0);   // rear notch
    ctx.lineTo(-12,  9);   // right wing
    ctx.closePath();
    ctx.stroke();

    // Thruster flame
    if (this.thrusting && Math.random() > 0.35) {
      ctx.beginPath();
      ctx.moveTo(-8, -4);
      ctx.lineTo(-8 - rand(6, 14), 0);
      ctx.lineTo(-8,  4);
      ctx.strokeStyle = 'rgba(255, 130, 0, 0.85)';
      ctx.stroke();
    }

    ctx.restore();
  }
}

// ── Particles (explosion) ────────────────────────────────────────────────────
class Particle {
  constructor(x, y) {
    this.x  = x;
    this.y  = y;
    const angle = rand(0, Math.PI * 2);
    const speed = rand(30, 130);
    this.vx   = Math.cos(angle) * speed;
    this.vy   = Math.sin(angle) * speed;
    this.life = rand(0.4, 1.1);
    this.ttl  = this.life;
    this.dead = false;
  }

  update(dt) {
    this.x  += this.vx * dt;
    this.y  += this.vy * dt;
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    const alpha = this.ttl / this.life;
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x - this.vx * 0.05, this.y - this.vy * 0.05);
    ctx.stroke();
  }
}

// ── Power-ups (Triple Shot, Shield, Slow Motion, Bomb) ─────────────────────────────────────────────────
const TRIPLE_DURATION = 8;     // effect duration in seconds
const TRIPLE_SPREAD   = 0.2;   // angle between bullets in radians
const POWERUP_CHANCE  = 0.15;  // chance per destroyed asteroid

const SHIELD_DURATION = 5;     // shield duration in seconds
const SLOW_DURATION   = 6;     // slow motion duration in seconds
const HYPER_DURATION  = 8;     // hyper speed duration in seconds
const HYPER_CHANCE    = 0.12;  // chance per destroyed asteroid (max once per level)
const SLOW_FACTOR     = 0.5;   // asteroid speed multiplier while active
const BOMB_CHANCE     = 0.1;   // chance per destroyed asteroid (exactly one bomb per level)
const POWERUP_TYPES = {
  triple: { color: '#0ff', label: '3' },
  shield: { color: '#4f4', label: 'S' },
  slow:   { color: '#f8f', label: 'SLW' },
  bomb:   { color: '#fa0', label: 'B' },
  hyper:  { color: '#ff0', label: 'H' },
};

class PowerUp {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    const angle = rand(0, Math.PI * 2);
    this.vx = Math.cos(angle) * 30;
    this.vy = Math.sin(angle) * 30;
    this.radius = 10;
    this.ttl  = 8;
    this.dead = false;
  }

  update(dt) {
    this.x = wrap(this.x + this.vx * dt, W);
    this.y = wrap(this.y + this.vy * dt, H);
    this.ttl -= dt;
    if (this.ttl <= 0) this.dead = true;
  }

  draw() {
    // Blink during the last 2 s
    if (this.ttl < 2 && Math.floor(this.ttl * 6) % 2 === 0) return;
    const { color, label } = POWERUP_TYPES[this.type];
    ctx.strokeStyle = color;
    ctx.fillStyle   = color;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = label.length > 2 ? 'bold 9px monospace' : 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, this.x, this.y + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

// ── Game state ──────────────────────────────────────────────────────────
let ship, bullets, asteroids, particles, powerUps;
let tripleSpawned, shieldSpawned, slowSpawned, bombSpawned, hyperSpawned;   // each power-up spawns once per level
let levelHits, levelTotal;          // hits this level / max possible (7 per initial asteroid)
let score, lives, level;
let state;      // 'playing' | 'dead' | 'gameover'
let deadTimer;

function spawnAsteroids(count) {
  levelHits  = 0;
  levelTotal = count * 7;   // a large asteroid yields 1 + 2 + 4 hits
  const SAFE_DIST = 130;
  for (let i = 0; i < count; i++) {
    let x, y;
    do {
      x = rand(0, W);
      y = rand(0, H);
    } while (Math.hypot(x - W / 2, y - H / 2) < SAFE_DIST);
    asteroids.push(new Asteroid(x, y, 3));
  }
}

function initGame() {
  ship          = new Ship();
  bullets   = [];
  asteroids = [];
  particles = [];
  powerUps  = [];
  tripleSpawned = false;
  shieldSpawned = false;
  slowSpawned = false;
  bombSpawned = false;
  hyperSpawned = false;
  score  = 0;
  lives  = 3;
  level  = 1;
  state  = 'playing';
  spawnAsteroids(4);
}

function nextLevel() {
  level++;
  bullets   = [];
  particles = [];
  powerUps  = [];
  tripleSpawned = false;
  shieldSpawned = false;
  slowSpawned = false;
  bombSpawned = false;
  hyperSpawned = false;
  ship.reset();
  spawnAsteroids(3 + level);
}

function explode(x, y, count = 8) {
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y));
}

// Decides whether a destroyed asteroid drops a power-up.
// The shield is guaranteed: forced once half of the level's hits are reached.
function maybeSpawnPowerUp(a) {
  levelHits++;
  if (!shieldSpawned && (levelHits >= levelTotal * 0.5 || Math.random() < 0.1)) {
    powerUps.push(new PowerUp(a.x, a.y, 'shield'));
    shieldSpawned = true;
    return;
  }
  // Slow motion is also guaranteed: forced once 75% of the level's hits are reached
  if (!slowSpawned && (levelHits >= levelTotal * 0.75 || Math.random() < 0.08)) {
    powerUps.push(new PowerUp(a.x, a.y, 'slow'));
    slowSpawned = true;
    return;
  }
  // The bomb is guaranteed once per level: forced at 90% of the level's hits
  if (!bombSpawned && (levelHits >= levelTotal * 0.9 || Math.random() < BOMB_CHANCE)) {
    powerUps.push(new PowerUp(a.x, a.y, 'bomb'));
    bombSpawned = true;
    return;
  }
  if (!hyperSpawned && Math.random() < HYPER_CHANCE) {
    powerUps.push(new PowerUp(a.x, a.y, 'hyper'));
    hyperSpawned = true;
    return;
  }
  if (!tripleSpawned && Math.random() < POWERUP_CHANCE) {
    powerUps.push(new PowerUp(a.x, a.y, 'triple'));
    tripleSpawned = true;
  }
}

// Bomb (activates on pickup): destroys every asteroid on screen (no splitting) and awards their points
function detonateBomb() {
  for (const a of asteroids) {
    score += POINTS[a.size];
    explode(a.x, a.y, a.size * 5);
  }
  asteroids = [];
}

function collectPowerUp(p) {
  if (p.dead) return;
  p.dead = true;
  if (p.type === 'triple') ship.tripleShot = TRIPLE_DURATION;
  else if (p.type === 'shield') ship.shield = SHIELD_DURATION;
  else if (p.type === 'slow') ship.slow = SLOW_DURATION;
  else if (p.type === 'bomb') detonateBomb();
  else if (p.type === 'hyper') ship.hyper = HYPER_DURATION;
}

function killShip() {
  explode(ship.x, ship.y, 14);
  ship.dead = true;
  lives--;
  if (lives <= 0) {
    state = 'gameover';
  } else {
    state     = 'dead';
    deadTimer = 2;
  }
}

// ── Update ────────────────────────────────────────────────────────────────────
function update(dt) {
  if (state === 'gameover') {
    if (pressed('Space')) initGame();
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    return;
  }

  if (state === 'dead') {
    deadTimer -= dt;
    particles.forEach(p => p.update(dt));
    particles = particles.filter(p => !p.dead);
    asteroids.forEach(a => a.update(dt));
    powerUps.forEach(p => p.update(dt));
    powerUps = powerUps.filter(p => !p.dead);
    if (deadTimer <= 0) { state = 'playing'; ship.reset(); }
    return;
  }

  // Shoot
  if (pressed('Space')) {
    bullets.push(...ship.tryShoot());
  }

  ship.update(dt);
  bullets.forEach(b => b.update(dt));
  const adt = ship.slow > 0 ? dt * SLOW_FACTOR : dt;   // asteroids slowed, ship unaffected
  asteroids.forEach(a => a.update(adt));
  particles.forEach(p => p.update(dt));
  powerUps.forEach(p => p.update(dt));

  bullets   = bullets.filter(b => !b.dead);
  particles = particles.filter(p => !p.dead);

  // Ship vs power-up (touching it collects it)
  for (const p of powerUps) {
    if (!ship.dead && dist(ship, p) < ship.radius + p.radius) collectPowerUp(p);
  }
  // Bullet vs power-up (shooting it also collects it)
  for (const b of bullets) {
    for (const p of powerUps) {
      if (!p.dead && !b.dead && dist(b, p) < p.radius + b.radius) {
        b.dead = true;
        collectPowerUp(p);
      }
    }
  }
  powerUps  = powerUps.filter(p => !p.dead);
  bullets   = bullets.filter(b => !b.dead);

  // Bullet vs asteroid
  const newAsteroids = [];
  for (const b of bullets) {
    for (const a of asteroids) {
      if (!a.dead && !b.dead && dist(b, a) < a.radius) {
        b.dead = true;
        a.dead = true;
        score += POINTS[a.size];
        explode(a.x, a.y, a.size * 5);
        newAsteroids.push(...a.split());
        maybeSpawnPowerUp(a);
      }
    }
  }
  asteroids = asteroids.filter(a => !a.dead).concat(newAsteroids);
  bullets   = bullets.filter(b => !b.dead);

  // Ship vs asteroid
  if (ship.invincible <= 0) {
    const hit = asteroids.find(a => dist(ship, a) < ship.radius + a.radius * 0.82);
    if (hit) {
      if (ship.shield > 0) {
        // The shield absorbs the hit and destroys the asteroid
        ship.shield     = 0;
        ship.invincible = 1;   // keeps the fragments from killing the ship
        hit.dead = true;
        maybeSpawnPowerUp(hit);
        score += POINTS[hit.size];
        explode(hit.x, hit.y, hit.size * 5);
        asteroids = asteroids.filter(a => !a.dead).concat(hit.split());
      } else {
        killShip();
      }
    }
  }

  // Level cleared
  if (asteroids.length === 0) nextLevel();
}

// ── Draw ──────────────────────────────────────────────────────────────────────
function drawLifeIcon(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-Math.PI / 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth   = 1.2;
  ctx.lineJoin    = 'round';
  ctx.beginPath();
  ctx.moveTo( 9,  0);
  ctx.lineTo(-6, -5);
  ctx.lineTo(-3,  0);
  ctx.lineTo(-6,  5);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawHUD() {
  ctx.fillStyle = '#fff';
  ctx.font = '15px monospace';

  ctx.textAlign = 'left';
  ctx.fillText(`SCORE  ${score}`, 14, 26);

  ctx.textAlign = 'center';
  ctx.fillText(`LEVEL ${level}`, W / 2, 26);

  for (let i = 0; i < lives; i++)
    drawLifeIcon(W - 16 - i * 22, 18);

  ctx.textAlign = 'left';
  let hudY = 46;
  if (ship.tripleShot > 0) {
    ctx.fillStyle = '#0ff';
    ctx.fillText(`TRIPLE  ${Math.ceil(ship.tripleShot)}s`, 14, hudY);
    hudY += 20;
  }
  if (ship.shield > 0) {
    ctx.fillStyle = '#4f4';
    ctx.fillText(`SHIELD  ${Math.ceil(ship.shield)}s`, 14, hudY);
    hudY += 20;
  }
  if (ship.slow > 0) {
    ctx.fillStyle = '#f8f';
    ctx.fillText(`SLOW  ${Math.ceil(ship.slow)}s`, 14, hudY);
    hudY += 20;
  }
  if (ship.hyper > 0) {
    ctx.fillStyle = '#ff0';
    ctx.fillText(`HYPER  ${Math.ceil(ship.hyper)}s`, 14, hudY);
  }

}

function drawOverlay(title, sub) {
  ctx.textAlign   = 'center';
  ctx.fillStyle   = '#fff';
  ctx.font        = 'bold 46px monospace';
  ctx.fillText(title, W / 2, H / 2 - 18);
  ctx.font        = '18px monospace';
  ctx.fillStyle   = 'rgba(255,255,255,0.65)';
  ctx.fillText(sub, W / 2, H / 2 + 22);
}

function draw() {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  particles.forEach(p => p.draw());
  asteroids.forEach(a => a.draw());
  bullets.forEach(b => b.draw());
  powerUps.forEach(p => p.draw());
  ship.draw();

  drawHUD();

  if (state === 'gameover')
    drawOverlay('GAME OVER', `PUNTAJE: ${score}   —   ESPACIO PARA REINICIAR`);
}

// ── Main loop ────────────────────────────────────────────────────────────
let lastTime = null;

function loop(ts) {
  const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, 0.05);
  lastTime = ts;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

initGame();
requestAnimationFrame(loop);
