/* papercraft-3d.js — Handcrafted Pop-Up Book Papercraft Mode Toggle for Three.js Islands
 * Built faithfully following xikhar/papercraft (SKILL.md, look.md, paper-ui.md, paper-sound.js).
 * Preserves 100% of the original realistic 3D scene and adds a live toggle button:
 *   🏝️ 擬真島嶼  <-->  📖 紙雕立體書
 */

const STORAGE_KEY = 'srl_papercraft_mode';

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Lightweight Procedural Web Audio Paper Foley (warm < 1.5 kHz) ---------- */
class PaperFlapAudio {
  constructor() {
    this.ctx = null;
    this.lastAt = 0;
  }
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch {}
  }
  flap({ up = true, size = 0.65, seed = 11 } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastAt < 0.35) return;
    this.lastAt = now;
    try {
      const sr = this.ctx.sampleRate;
      const dur = (up ? 0.14 : 0.17) + size * 0.06;
      const n = Math.floor(dur * sr);
      const buf = this.ctx.createBuffer(1, n, sr);
      const ch = buf.getChannelData(0);
      const rng = mulberry32(seed);
      let lp = 0;
      const a = 0.16;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const env = up
          ? Math.sin(Math.min(1, t / 0.008) * Math.PI * 0.5) * Math.exp(-t * (13 - size * 3))
          : Math.sin(Math.min(1, t / 0.015) * Math.PI * 0.5) * Math.exp(-t * 10);
        const raw = (rng() * 2 - 1);
        lp += a * (raw - lp);
        // Add subtle paper fibre crackle near onset & stop
        const burst = (Math.abs(t - dur * 0.45) < 0.012 && rng() > 0.72) ? (rng() * 2 - 1) * 0.42 : 0;
        ch[i] = (lp * 0.9 + burst) * env;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = up ? 980 - size * 240 : 720 - size * 180;
      bp.Q.value = 0.75;

      const lp2 = this.ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.value = up ? 1480 : 1120;

      const gain = this.ctx.createGain();
      gain.gain.value = up ? 0.24 : 0.15;

      src.connect(bp);
      bp.connect(lp2);
      lp2.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
    } catch {}
  }
}

/* ---------- Procedural Fibrous Cardstock & Vintage Sea Atlas Canvas Textures ---------- */
function makeCardstockTexture(THREE, size = 384) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const rng = mulberry32(20261228);
  const u = size / 100;

  // Base neutral cream heightfield (works cleanly as bumpMap)
  g.fillStyle = '#ddd3c0';
  g.fillRect(0, 0, size, size);

  // Soft radial paper pulp clouds
  for (let i = 0; i < 60; i++) {
    const x = rng() * size, y = rng() * size, r = (8 + rng() * 20) * u;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() > 0.48;
    gr.addColorStop(0, light ? 'rgba(252,246,234,0.22)' : 'rgba(176,150,116,0.18)');
    gr.addColorStop(1, 'rgba(221,211,192,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  }

  // Short quiet curved fibres
  const fibres = Math.round((size * size) / 480);
  g.lineCap = 'round';
  for (let i = 0; i < fibres; i++) {
    const x = rng() * size, y = rng() * size;
    const len = (0.7 + rng() * 1.9) * u;
    const ang = rng() * Math.PI * 2;
    const bx = x + Math.cos(ang) * len;
    const by = y + Math.sin(ang) * len;
    const bend = (rng() - 0.5) * 0.6 * len;
    const mx = (x + bx) * 0.5 - Math.sin(ang) * bend;
    const my = (y + by) * 0.5 + Math.cos(ang) * bend;
    g.strokeStyle = rng() < 0.55
      ? `rgba(254,250,242,${(0.22 + rng() * 0.28).toFixed(2)})`
      : `rgba(148,118,82,${(0.14 + rng() * 0.18).toFixed(2)})`;
    g.lineWidth = (0.06 + rng() * 0.08) * u;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(mx, my, bx, by);
    g.stroke();
  }

  // Fine mineral specks
  for (let i = 0; i < Math.round(fibres / 3); i++) {
    g.fillStyle = `rgba(110,78,48,${(0.06 + rng() * 0.14).toFixed(2)})`;
    g.fillRect(rng() * size, rng() * size, 0.14 * u, 0.14 * u);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 2.4);
  tex.needsUpdate = true;
  return tex;
}

function makeSeaAtlasTexture(THREE, size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const rng = mulberry32(9502);
  const cx = size / 2, cy = size / 2;

  // Matte muted vintage sea-chart paper ground (low saturation, calm paper teal-cream)
  const bg = g.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.52);
  bg.addColorStop(0, '#d8e7e2');
  bg.addColorStop(0.58, '#c2dad6');
  bg.addColorStop(1, '#a9c6c4');
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);

  // Subtle pulp washes
  for (let i = 0; i < 75; i++) {
    const x = rng() * size, y = rng() * size, r = 35 + rng() * 110;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng() > 0.5 ? 'rgba(248,242,226,0.14)' : 'rgba(114,148,145,0.11)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  }

  // Delicate hand-inked nautical graticule (latitude / longitude rings + rhumb lines)
  g.save();
  g.strokeStyle = 'rgba(90, 58, 40, 0.14)';
  g.lineWidth = 1.4;
  for (let r = 110; r <= 470; r += 90) {
    g.beginPath();
    g.setLineDash(r % 180 === 0 ? [] : [8, 7]);
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.setLineDash([]);
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62);
    g.lineTo(cx + Math.cos(a) * 490, cy + Math.sin(a) * 490);
    g.stroke();
  }

  // Hand-drawn stylized paper sea wave scallops
  g.strokeStyle = 'rgba(72, 108, 108, 0.25)';
  g.lineWidth = 2.0;
  g.lineCap = 'round';
  for (let i = 0; i < 120; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 70 + rng() * 390;
    const wx = cx + Math.cos(ang) * rad;
    const wy = cy + Math.sin(ang) * rad;
    g.beginPath();
    g.arc(wx, wy, 10, Math.PI * 0.18, Math.PI * 0.82);
    g.stroke();
    g.beginPath();
    g.arc(wx + 16, wy, 10, Math.PI * 0.18, Math.PI * 0.82);
    g.stroke();
  }

  // Vintage 8-point paper compass rose in lower-right sea margin
  const rx = cx + 225, ry = cy + 215;
  g.save();
  g.translate(rx, ry);
  for (let k = 0; k < 8; k++) {
    g.save();
    g.rotate((k * Math.PI) / 4);
    g.beginPath();
    g.moveTo(0, -42);
    g.lineTo(8, 0);
    g.lineTo(0, -8);
    g.closePath();
    g.fillStyle = k === 0 ? 'rgba(164, 81, 47, 0.65)' : 'rgba(90, 58, 40, 0.36)';
    g.fill();
    g.beginPath();
    g.moveTo(0, -42);
    g.lineTo(-8, 0);
    g.lineTo(0, -8);
    g.closePath();
    g.fillStyle = 'rgba(251, 246, 234, 0.55)';
    g.fill();
    g.restore();
  }
  g.strokeStyle = 'rgba(90, 58, 40, 0.42)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(0, 0, 44, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Subtle Pop-Up Book Center-Fold Spine Crease
  const spine = g.createLinearGradient(cx - 26, 0, cx + 26, 0);
  spine.addColorStop(0, 'rgba(90,58,40,0)');
  spine.addColorStop(0.45, 'rgba(90,58,40,0.12)');
  spine.addColorStop(0.5, 'rgba(251,246,234,0.22)');
  spine.addColorStop(0.55, 'rgba(90,58,40,0.10)');
  spine.addColorStop(1, 'rgba(90,58,40,0)');
  g.fillStyle = spine;
  g.fillRect(cx - 26, 0, 52, size);

  // Quiet cardstock fibres over printed atlas
  for (let i = 0; i < 650; i++) {
    const x = rng() * size, y = rng() * size, l = 6 + rng() * 14, a = rng() * Math.PI * 2;
    g.strokeStyle = rng() > 0.5 ? 'rgba(252,248,238,0.20)' : 'rgba(116,92,66,0.12)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/* ---------- Scoped Handcrafted Paper UI CSS (from references/paper-ui.md) ---------- */
function injectPaperUICss() {
  if (document.getElementById('papercraft-3d-style')) return;
  const st = document.createElement('style');
  st.id = 'papercraft-3d-style';
  st.textContent = `
:root {
  --pc-paper-tile: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='256' height='256'%3E%3Cfilter id='f'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.88 .62' numOctaves='2' seed='7' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .24 0 0 0 0 .15 .32 0 0 0 -.14'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23f)'/%3E%3C/svg%3E");
  --pc-ink: #5a3a28;
  --pc-ink-soft: #7b5742;
  --pc-page: #efe0c2;
  --pc-card: #f4ead6;
  --pc-core: #fbf6ea;
  --pc-edge: #d8c29a;
  --pc-accent: #a4512f;
  --pc-teal: #4c8684;
  --pc-cut: inset 1px 1px 0 rgba(251,246,234,0.82), 0 0 0 1px rgba(74,44,34,0.72), 1px 1px 0 1px rgba(74,44,34,0.68);
  --pc-contact: 2px 3px 2px rgba(74,44,34,0.34);
  --pc-cast: 7px 10px 18px rgba(74,44,34,0.18);
  --pc-up: linear(0, .14, .44, .76, .98, 1.09, 1.11, 1.07, 1.02, .99, 1);
}

.pc-toggle-btn {
  display: inline-flex !important;
  align-items: center;
  gap: 6px;
  font-weight: 800 !important;
  cursor: pointer;
  transition: transform .12s ease, box-shadow .12s ease !important;
}
.pc-toggle-btn.pc-on {
  background: #a4512f !important;
  color: #fbf6ea !important;
  border-color: #5a3a28 !important;
  box-shadow: var(--pc-cut), 1px 2px 0 #7b3a1e, var(--pc-contact) !important;
}

.pc-replay-btn {
  position: absolute;
  right: 14px;
  top: 14px;
  z-index: 12;
  display: none;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border: 0;
  border-radius: 3px 5px 4px 5px;
  background: var(--pc-paper-tile), var(--pc-card);
  color: var(--pc-ink);
  font: 700 12.5px/1.1 "LXGW WenKai TC", "Noto Serif TC", Georgia, serif;
  box-shadow: var(--pc-cut), 1px 2px 0 var(--pc-edge), var(--pc-contact), var(--pc-cast);
  cursor: pointer;
  transition: transform .08s, box-shadow .08s;
}
.pc-replay-btn:hover { transform: translateY(-1px); }
.pc-replay-btn:active {
  transform: translate(1px, 2px);
  box-shadow: var(--pc-cut), 0 0 0 var(--pc-edge), 1px 1px 1px rgba(74,44,34,0.45);
}
html[data-papercraft="1"] .pc-replay-btn { display: inline-flex; }

/* Full Handcrafted Cardstock UI Theme when data-papercraft="1" */
html[data-papercraft="1"] body {
  background: var(--pc-paper-tile), var(--pc-page) !important;
  color: var(--pc-ink) !important;
  font-family: "LXGW WenKai TC", "Noto Serif TC", Georgia, "Microsoft JhengHei", serif !important;
}
html[data-papercraft="1"] h1,
html[data-papercraft="1"] h2,
html[data-papercraft="1"] h3,
html[data-papercraft="1"] strong {
  color: var(--pc-ink) !important;
}
html[data-papercraft="1"] p,
html[data-papercraft="1"] .muted,
html[data-papercraft="1"] .eyebrow,
html[data-papercraft="1"] .kicker {
  color: var(--pc-ink-soft) !important;
}

html[data-papercraft="1"] .topbar,
html[data-papercraft="1"] .hero,
html[data-papercraft="1"] .hero-copy,
html[data-papercraft="1"] .toolbar,
html[data-papercraft="1"] .island-links,
html[data-papercraft="1"] .encounter-card,
html[data-papercraft="1"] .feedback-section,
html[data-papercraft="1"] .progress-strip,
html[data-papercraft="1"] .progress-card,
html[data-papercraft="1"] .content-grid,
html[data-papercraft="1"] .quick-list,
html[data-papercraft="1"] .feature-strip,
html[data-papercraft="1"] .settings,
html[data-papercraft="1"] .guide-section,
html[data-papercraft="1"] .island-card,
html[data-papercraft="1"] .list-panel,
html[data-papercraft="1"] .exam-panel,
html[data-papercraft="1"] .comment-panel,
html[data-papercraft="1"] .collection-panel,
html[data-papercraft="1"] .album-panel,
html[data-papercraft="1"] .drawer,
html[data-papercraft="1"] .panel-card,
html[data-papercraft="1"] .modal .panel,
html[data-papercraft="1"] .photo-card,
html[data-papercraft="1"] .certificate-card,
html[data-papercraft="1"] .certificate,
html[data-papercraft="1"] .visitor-editor,
html[data-papercraft="1"] .album-panel,
html[data-papercraft="1"] footer {
  background: var(--pc-paper-tile), var(--pc-card) !important;
  color: var(--pc-ink) !important;
  border: 0 !important;
  border-radius: 4px 6px 5px 6px !important;
  box-shadow: var(--pc-cut), 1px 2px 0 var(--pc-edge), var(--pc-contact), var(--pc-cast) !important;
}

html[data-papercraft="1"] button:not(.pc-toggle-btn):not(.drawer-close):not(.close-btn):not(.close):not(.walker),
html[data-papercraft="1"] .tool-btn:not(.pc-toggle-btn),
html[data-papercraft="1"] .island-links a {
  background: var(--pc-paper-tile), var(--pc-core) !important;
  color: var(--pc-ink) !important;
  border: 0 !important;
  border-radius: 3px 4px 3px 5px !important;
  box-shadow: var(--pc-cut), 1px 2px 0 var(--pc-edge), 2px 2px 2px rgba(74,44,34,0.3) !important;
  transition: transform .08s, box-shadow .08s !important;
}
html[data-papercraft="1"] button.primary:not(.pc-toggle-btn),
html[data-papercraft="1"] .tool-btn.primary:not(.pc-toggle-btn),
html[data-papercraft="1"] a.tool-btn.primary {
  background: var(--pc-accent) !important;
  color: var(--pc-core) !important;
  box-shadow: var(--pc-cut), 1px 2px 0 #7b3a1e, 2px 2px 2px rgba(74,44,34,0.38) !important;
}
html[data-papercraft="1"] button:active,
html[data-papercraft="1"] .tool-btn:active,
html[data-papercraft="1"] .island-links a:active {
  transform: translate(1px, 2px) !important;
  box-shadow: var(--pc-cut), 0 0 0 var(--pc-edge), 1px 1px 1px rgba(74,44,34,0.42) !important;
}
html[data-papercraft="1"] button:focus-visible,
html[data-papercraft="1"] a:focus-visible {
  outline: 2px dashed var(--pc-ink) !important;
  outline-offset: 3px !important;
}

/* Pop-Up Book Stage Frame + Macro Tilt-Shift Soft-Focus Bands & Warm Vignette */
html[data-papercraft="1"] .scene-wrap,
html[data-papercraft="1"] .stage-wrap {
  position: relative !important;
  background: var(--pc-paper-tile), #e4d4b4 !important;
  border: 0 !important;
  border-radius: 6px 8px 7px 6px !important;
  padding: 10px !important;
  box-shadow: var(--pc-cut), 2px 4px 0 var(--pc-edge), 3px 5px 4px rgba(74,44,34,0.38), 12px 16px 28px rgba(74,44,34,0.22) !important;
}
html[data-papercraft="1"] .scene-wrap::after,
html[data-papercraft="1"] .stage-wrap::after {
  content: "";
  position: absolute;
  inset: 10px;
  pointer-events: none;
  z-index: 4;
  border-radius: 4px;
  box-shadow:
    inset 0 0 0 2px rgba(90, 58, 40, 0.55),
    inset 0 0 0 5px rgba(251, 246, 234, 0.45),
    inset 0 0 42px rgba(90, 58, 40, 0.24);
  background:
    linear-gradient(to bottom, rgba(239,224,194,0.22) 0%, transparent 16%, transparent 82%, rgba(90,58,40,0.18) 100%);
}
html[data-papercraft="1"] .scene-hint,
html[data-papercraft="1"] .stage-hint {
  background: rgba(244, 234, 214, 0.9) !important;
  color: var(--pc-ink) !important;
  border: 1px solid rgba(90, 58, 40, 0.42) !important;
  box-shadow: 2px 3px 4px rgba(74, 44, 34, 0.22) !important;
}
html[data-papercraft="1"] .island-label,
html[data-papercraft="1"] .island-tag {
  background: var(--pc-card) !important;
  color: var(--pc-ink) !important;
  border: 1px solid rgba(90, 58, 40, 0.65) !important;
  box-shadow: inset 1px 1px 0 rgba(251,246,234,0.8), 2px 3px 5px rgba(74,44,34,0.32) !important;
  border-radius: 3px 4px 3px 4px !important;
}
`;
  document.head.appendChild(st);
}

/* ---------- Color Translation: Natural -> Warm Muted Storybook Paper Palette ---------- */
function toPaperColor(THREE, origColor, hashSeed) {
  const c = origColor.clone();
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);

  // Pull saturated video-game green toward muted paper moss/sage (look.md sec. 7)
  if (hsl.h > 0.20 && hsl.h < 0.46 && hsl.s > 0.35) {
    hsl.s *= 0.68;
    hsl.l = Math.min(0.76, hsl.l * 0.97 + 0.03);
  } else {
    hsl.s = Math.min(0.68, hsl.s * 0.84);
  }

  // Per-sheet seeded tone variation (+-5%, look.md sec. 2)
  const shift = (((hashSeed % 100) / 100) - 0.5) * 0.08;
  hsl.l = Math.max(0.14, Math.min(0.88, hsl.l + shift));
  c.setHSL(hsl.h, hsl.s, hsl.l);

  // Warm paper cream shift so pure whites become cream #f4ead6 and darks warm umber
  const cream = new THREE.Color(0xf4ead6);
  const umber = new THREE.Color(0x4a2e1d);
  if (hsl.l > 0.82) c.lerp(cream, 0.42);
  else if (hsl.l < 0.20) c.lerp(umber, 0.35);
  else c.lerp(cream, 0.12);
  return c;
}

/* ---------- Damped Pop-Up Hinge Spring Curve (SKILL.md Law 10: ~11% overshoot, ~1.05s) ---------- */
function hingeSpring(u) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return 1 - Math.exp(-5.8 * u) * (Math.cos(10.8 * u) + 0.52 * Math.sin(10.8 * u));
}

/* ---------- Main Attacher API ---------- */
export function attachPapercraftMode(cfg) {
  const {
    THREE,
    scene,
    renderer,
    islandGroups = [],
    waterMesh = null,
    lights = {},
    sceneWrapSelector = '.scene-wrap',
    toolbarSelector = '.toolbar',
    insertBeforeSelector = null,
    buttonClass = 'tool-btn',
    onToast = null,
  } = cfg;

  if (!THREE || !scene) return null;

  injectPaperUICss();
  upgradeOrigamiOtterMascots();
  const sfx = new PaperFlapAudio();
  const unlockOnce = () => sfx.unlock();
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // Cache textures lazily on first Papercraft activation
  let paperBumpTex = null;
  let seaAtlasTex = null;
  let paperEdgeMat = null;
  const origMatCache = new WeakMap();
  const edgeLines = [];
  const hingePivots = [];
  let cachedOceanOrig = null;
  let cachedLightsOrig = null;
  let cachedSceneBg = null;
  let cachedSceneFog = null;
  let cachedToneExp = renderer ? renderer.toneMappingExposure : 1.0;

  // Build non-destructive hinge pivots for above-ground standing landmarks on each island
  islandGroups.forEach((ig, idx) => {
    const pivot = new THREE.Group();
    pivot.name = 'papercraft-hinge-' + idx;
    const toMove = [];
    ig.children.forEach((ch) => {
      // Keep base terrain discs (shoal, foam ring, cliff, sand, grass) flat on sea page
      const gType = ch.geometry ? ch.geometry.type || '' : '';
      const isBaseDisc = ch.isMesh && ch.position.y <= 0.04 && (gType.includes('Cylinder') || gType.includes('Ring'));
      if (!isBaseDisc) {
        toMove.push(ch);
      }
    });
    if (toMove.length) {
      toMove.forEach((ch) => pivot.add(ch));
      ig.add(pivot);
      hingePivots.push({ pivot, delay: idx * 0.085 });
    }
  });

  // Ensure every mesh has cached original material props + optional die-cut edge overlay
  let prepared = false;
  function preparePapercraftAssets() {
    if (prepared) return;
    prepared = true;
    paperBumpTex = makeCardstockTexture(THREE, 384);
    seaAtlasTex = makeSeaAtlasTexture(THREE, 1024);
    paperEdgeMat = new THREE.LineBasicMaterial({
      color: 0x5a3a28,
      transparent: true,
      opacity: 0.56,
    });

    // Identify ocean mesh
    const oceanObj = waterMesh && waterMesh.mesh ? waterMesh.mesh : waterMesh;

    let meshIdx = 0;
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      if (obj === oceanObj) return;
      if (obj.userData && obj.userData.__isPaperEdge) return;

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!origMatCache.has(m)) {
          const seed = hashStr((obj.name || 'm') + ':' + (++meshIdx) + ':' + (m.color ? m.color.getHexString() : '0'));
          origMatCache.set(m, {
            color: m.color ? m.color.clone() : null,
            paperColor: m.color ? toPaperColor(THREE, m.color, seed) : null,
            roughness: m.roughness,
            metalness: m.metalness,
            bumpMap: m.bumpMap,
            bumpScale: m.bumpScale,
            flatShading: m.flatShading,
            emissiveIntensity: m.emissiveIntensity,
          });
        }
      });

      // Add crisp hand-cut dark-brown crease edges to solid architectural / terrain geometry
      const geo = obj.geometry;
      if (geo && geo.attributes && geo.attributes.position) {
        const vCount = geo.attributes.position.count;
        const isTransparent = !Array.isArray(obj.material) && obj.material.transparent && obj.material.opacity < 0.72;
        if (vCount >= 8 && vCount <= 420 && !isTransparent) {
          try {
            const eg = new THREE.EdgesGeometry(geo, 24);
            const lines = new THREE.LineSegments(eg, paperEdgeMat);
            lines.visible = false;
            lines.userData.__isPaperEdge = true;
            obj.add(lines);
            edgeLines.push(lines);
          } catch {}
        }
      }
    });

    if (oceanObj && oceanObj.material) {
      const om = oceanObj.material;
      cachedOceanOrig = {
        color: om.color ? om.color.clone() : null,
        map: om.map || null,
        roughness: om.roughness,
        metalness: om.metalness,
        flatShading: om.flatShading,
      };
    }

    cachedSceneBg = scene.background ? scene.background.clone() : null;
    cachedSceneFog = scene.fog ? { color: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far } : null;
    cachedLightsOrig = {};
    ['sun', 'hemi', 'fill', 'rim'].forEach((k) => {
      if (lights[k]) {
        cachedLightsOrig[k] = {
          color: lights[k].color ? lights[k].color.clone() : null,
          groundColor: lights[k].groundColor ? lights[k].groundColor.clone() : null,
          intensity: lights[k].intensity,
          pos: lights[k].position ? lights[k].position.clone() : null,
        };
      }
    });
  }

  // Hinge fold-up animation runner
  let foldRaf = 0;
  function playPopupFoldAnimation() {
    cancelAnimationFrame(foldRaf);
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !hingePivots.length) {
      hingePivots.forEach(({ pivot }) => { pivot.rotation.x = 0; });
      return;
    }
    const start = performance.now();
    const dur = 1.05;
    hingePivots.forEach(({ pivot }) => { pivot.rotation.x = -1.48; });

    function step(now) {
      const elapsed = (now - start) / 1000;
      let anyActive = false;
      hingePivots.forEach(({ pivot, delay }) => {
        const u = (elapsed - delay) / dur;
        if (u < 1) anyActive = true;
        const s = hingeSpring(Math.max(0, Math.min(1, u)));
        pivot.rotation.x = -1.48 * (1 - s);
      });
      if (anyActive) {
        foldRaf = requestAnimationFrame(step);
      } else {
        hingePivots.forEach(({ pivot }) => { pivot.rotation.x = 0; });
      }
    }
    foldRaf = requestAnimationFrame(step);
  }

  let isPaper = false;
  let toggleBtn = null;

  function applyMode(enable, { animate = true, playSound = true } = {}) {
    preparePapercraftAssets();
    isPaper = !!enable;
    document.documentElement.dataset.papercraft = isPaper ? '1' : '0';
    try { localStorage.setItem(STORAGE_KEY, isPaper ? '1' : '0'); } catch {}

    const oceanObj = waterMesh && waterMesh.mesh ? waterMesh.mesh : waterMesh;

    // 1. Update all mesh materials (dead-matte fibrous cardstock vs original realistic)
    scene.traverse((obj) => {
      if (!obj.isMesh || !obj.material || obj === oceanObj) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        const orig = origMatCache.get(m);
        if (!orig) return;
        if (isPaper) {
          if (orig.paperColor && m.color) m.color.copy(orig.paperColor);
          if ('roughness' in m) m.roughness = 0.98;
          if ('metalness' in m) m.metalness = 0.0;
          if ('bumpMap' in m && !orig.bumpMap) {
            m.bumpMap = paperBumpTex;
            m.bumpScale = 0.032;
          }
          if ('flatShading' in m) m.flatShading = true;
          m.needsUpdate = true;
        } else {
          if (orig.color && m.color) m.color.copy(orig.color);
          if ('roughness' in m) m.roughness = orig.roughness;
          if ('metalness' in m) m.metalness = orig.metalness;
          if ('bumpMap' in m) {
            m.bumpMap = orig.bumpMap;
            m.bumpScale = orig.bumpScale;
          }
          if ('flatShading' in m) m.flatShading = orig.flatShading;
          m.needsUpdate = true;
        }
      });
    });

    // 2. Toggle cut-edge crease lines
    edgeLines.forEach((l) => { l.visible = isPaper; });

    // 3. Swap ocean disc to Vintage Hand-Printed Atlas Sea Page (or restore live water)
    if (oceanObj && oceanObj.material && cachedOceanOrig) {
      const om = oceanObj.material;
      if (isPaper) {
        om.map = seaAtlasTex;
        if (om.color) om.color.setHex(0xffffff);
        if ('roughness' in om) om.roughness = 0.99;
        if ('metalness' in om) om.metalness = 0.0;
        if ('flatShading' in om) om.flatShading = false;
        om.needsUpdate = true;
      } else {
        om.map = cachedOceanOrig.map;
        if (om.color && cachedOceanOrig.color) om.color.copy(cachedOceanOrig.color);
        if ('roughness' in om) om.roughness = cachedOceanOrig.roughness;
        if ('metalness' in om) om.metalness = cachedOceanOrig.metalness;
        if ('flatShading' in om) om.flatShading = cachedOceanOrig.flatShading;
        om.needsUpdate = true;
      }
    }

    // 4. Warm studio papercraft lighting (warm side-key + frontal fill + cream paper backdrop)
    if (isPaper) {
      if (scene.background) scene.background.setHex(0xe9dcc2);
      else scene.background = new THREE.Color(0xe9dcc2);
      if (scene.fog) scene.fog.color.setHex(0xe4d4b4);
      if (lights.sun) {
        lights.sun.color.setHex(0xffdcb2);
        lights.sun.intensity = Math.max(1.55, (cachedLightsOrig.sun?.intensity || 1.4) * 1.08);
      }
      if (lights.hemi) {
        lights.hemi.color.setHex(0xfff0da);
        if (lights.hemi.groundColor) lights.hemi.groundColor.setHex(0xb39a78);
        lights.hemi.intensity = 0.92;
      }
      if (lights.fill) {
        lights.fill.color.setHex(0xf2dcc2);
        lights.fill.intensity = 0.65;
      }
      if (renderer) renderer.toneMappingExposure = 1.02;
    } else {
      if (cachedSceneBg) scene.background = cachedSceneBg.clone();
      else scene.background = null;
      if (scene.fog && cachedSceneFog) scene.fog.color.copy(cachedSceneFog.color);
      if (cachedLightsOrig) {
        ['sun', 'hemi', 'fill', 'rim'].forEach((k) => {
          const o = cachedLightsOrig[k];
          if (o && lights[k]) {
            if (o.color) lights[k].color.copy(o.color);
            if (o.groundColor && lights[k].groundColor) lights[k].groundColor.copy(o.groundColor);
            lights[k].intensity = o.intensity;
          }
        });
      }
      if (renderer) renderer.toneMappingExposure = cachedToneExp;
    }

    // 5. Update button UI & trigger springy fold-up animation + paper sound
    if (toggleBtn) {
      toggleBtn.classList.toggle('pc-on', isPaper);
      toggleBtn.setAttribute('aria-pressed', isPaper ? 'true' : 'false');
      toggleBtn.textContent = isPaper ? '🏝️ 切回擬真島嶼' : '📖 紙雕立體書';
    }

    if (isPaper && animate) {
      playPopupFoldAnimation();
    } else if (!isPaper) {
      cancelAnimationFrame(foldRaf);
      hingePivots.forEach(({ pivot }) => { pivot.rotation.x = 0; });
    }

    if (playSound) {
      sfx.flap({ up: isPaper, size: 0.85, seed: isPaper ? 101 : 202 });
    }
    if (onToast && playSound) {
      onToast(isPaper ? '📖 已切換為「立體紙雕書模式」！可點右上角重播展開動畫' : '🏝️ 已切回「擬真 3D 島嶼模式」');
    }
  }

  // Mount toggle button into toolbar
  const tb = document.querySelector(toolbarSelector);
  if (tb && !document.getElementById('papercraftToggleBtn')) {
    toggleBtn = document.createElement('button');
    toggleBtn.id = 'papercraftToggleBtn';
    toggleBtn.type = 'button';
    toggleBtn.className = `${buttonClass} pc-toggle-btn`.trim();
    toggleBtn.textContent = '📖 紙雕立體書';
    toggleBtn.title = '在「擬真 3D 島嶼」與「立體紙雕書風格」之間自由切換';
    toggleBtn.onclick = () => {
      sfx.unlock();
      applyMode(!isPaper, { animate: true, playSound: true });
    };
    const beforeEl = insertBeforeSelector ? tb.querySelector(insertBeforeSelector) : null;
    if (beforeEl) tb.insertBefore(toggleBtn, beforeEl);
    else tb.appendChild(toggleBtn);
  }

  // Mount "Replay Pop-Up Fold" mini-button inside scene wrap
  const sw = document.querySelector(sceneWrapSelector);
  if (sw && !sw.querySelector('.pc-replay-btn')) {
    const rb = document.createElement('button');
    rb.type = 'button';
    rb.className = 'pc-replay-btn';
    rb.textContent = '📖 重新展開立體書';
    rb.onclick = () => {
      sfx.unlock();
      sfx.flap({ up: true, size: 0.9, seed: Math.floor(Math.random() * 9999) });
      playPopupFoldAnimation();
    };
    sw.appendChild(rb);
  }

  // Soft paper flap sound when clicking islands in Papercraft Mode
  if (renderer && renderer.domElement) {
    renderer.domElement.addEventListener('pointerup', () => {
      if (isPaper) sfx.flap({ up: true, size: 0.4, seed: Date.now() & 65535 });
    });
  }

  // Restore saved preference or honor ?style=papercraft URL param (default remains realistic 3D!)
  const sp = new URLSearchParams(location.search);
  const urlMode = sp.get('style');
  let saved = false;
  try { saved = localStorage.getItem(STORAGE_KEY) === '1'; } catch {}
  if (urlMode === 'papercraft' || (urlMode !== 'realistic' && saved)) {
    applyMode(true, { animate: true, playSound: false });
  }

  return {
    setPapercraft: (v) => applyMode(v, { animate: true, playSound: true }),
    isPapercraft: () => isPaper,
    replayFold: playPopupFoldAnimation,
  };
}

/* ---------- Handcrafted Origami Teacher Otter (2D SVG + 3D Folded Paper Model) ---------- */
export function getOrigamiOtterSVG(cls = 'origami-otter-svg', headOnly = false) {
  const vb = headOnly ? '36 28 168 128' : '12 24 206 248';
  const tail = headOnly ? '' : `
    <polygon points="154,218 208,196 198,236 150,240" fill="#8b5a40" stroke="#5a3a28" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="154,218 208,196 178,224" fill="#a87354" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="178,224 208,196 198,236" fill="#734832" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>`;
  const body = headOnly ? '' : `
    <polygon points="56,254 120,242 184,254 156,266 84,266" fill="#5a3a28" opacity="0.16"/>
    <polygon points="74,150 120,138 166,150 184,244 120,254 56,244" fill="#2e8571" stroke="#5a3a28" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="74,150 100,192 56,244" fill="#46a38d" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="166,150 184,244 140,192" fill="#216858" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="56,244 100,192 120,254" fill="#35947e" stroke="#5a3a28" stroke-width="1.9" stroke-linejoin="round"/>
    <polygon points="184,244 140,192 120,254" fill="#1e5e4f" stroke="#5a3a28" stroke-width="1.9" stroke-linejoin="round"/>
    <polygon points="100,150 120,144 140,150 144,228 120,242 96,228" fill="#f5e7cc" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="100,150 120,186 96,228" fill="#fbf4e4" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="140,150 144,228 120,186" fill="#e6d3b1" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="84,148 106,152 100,188 76,172" fill="#256f5e" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="156,148 134,152 140,188 164,172" fill="#1b5447" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="120,156 104,149 107,164" fill="#c9614a" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="120,156 136,149 133,164" fill="#a44834" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="120,152 125,156 120,161 115,156" fill="#e5a93c" stroke="#5a3a28" stroke-width="1.6"/>
    <g transform="translate(120,196)">
      <polygon points="0,-16 5,-5 16,0 5,5 0,16 -5,5 -16,0 -5,-5" fill="#e5a93c" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
      <polygon points="0,-16 5,-5 0,0 -5,-5" fill="#f5cf72"/>
      <polygon points="16,0 5,5 0,0 5,-5" fill="#c78825"/>
    </g>
    <polygon points="74,154 44,186 58,208 88,184" fill="#9c674a" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="74,154 44,186 68,184" fill="#ba8563" stroke="#5a3a28" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="166,154 196,186 182,208 152,184" fill="#7c4e37" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="166,154 196,186 172,184" fill="#966346" stroke="#5a3a28" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="76,246 98,244 104,258 68,258" fill="#8b5a40" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="142,244 164,246 172,258 136,258" fill="#734832" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <g transform="translate(18,176) rotate(-10)">
      <polygon points="4,22 46,22 39,34 11,34" fill="#efe0c2" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="11,22 25,4 39,22" fill="#fbf6ea" stroke="#5a3a28" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="25,4 39,22 25,22" fill="#dfccb0" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
      <polygon points="25,22 46,22 39,34 25,34" fill="#d8c29a" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
    </g>`;

  return `<svg class="${cls}" viewBox="${vb}" role="img" aria-label="摺紙風格阿特老師" style="display:block;width:100%;height:100%;filter:drop-shadow(1px 3px 3px rgba(74,44,34,0.28))">${tail}${body}
    <polygon points="62,84 44,72 48,54 66,48 82,56" fill="#8d5b40" stroke="#5a3a28" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="48,54 66,48 64,66 44,72" fill="#a87354" stroke="#5a3a28" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="64,66 76,58 64,78 52,70" fill="#deb08a" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="178,84 196,72 192,54 174,48 158,56" fill="#734731" stroke="#5a3a28" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="192,54 174,48 176,66 196,72" fill="#8d5b40" stroke="#5a3a28" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="176,66 164,58 176,78 188,70" fill="#cca07a" stroke="#5a3a28" stroke-width="1.5" stroke-linejoin="round"/>
    <polygon points="120,34 162,48 182,88 172,130 120,148 68,130 58,88 78,48" fill="#a87354" stroke="#5a3a28" stroke-width="2.8" stroke-linejoin="round"/>
    <polygon points="120,34 78,48 120,76" fill="#c7926e" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="120,34 162,48 120,76" fill="#b37c5a" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="78,48 58,88 94,92 120,76" fill="#bd8764" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="162,48 182,88 146,92 120,76" fill="#8f5d42" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="58,88 68,130 96,124 94,92" fill="#a46e50" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="182,88 172,130 144,124 146,92" fill="#7c4e36" stroke="#5a3a28" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="120,94 152,112 144,136 120,148 96,136 88,112" fill="#f5e7cc" stroke="#5a3a28" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="120,94 88,112 120,124" fill="#fbf5e8" stroke="#5a3a28" stroke-width="1.4" stroke-linejoin="round"/>
    <polygon points="120,94 152,112 120,124" fill="#ead8b7" stroke="#5a3a28" stroke-width="1.4" stroke-linejoin="round"/>
    <polygon points="88,112 96,136 120,148 120,124" fill="#f1e1c2" stroke="#5a3a28" stroke-width="1.4" stroke-linejoin="round"/>
    <polygon points="152,112 144,136 120,148 120,124" fill="#dec9a4" stroke="#5a3a28" stroke-width="1.4" stroke-linejoin="round"/>
    <polyline points="62,86 79,50 119,36" fill="none" stroke="#fbf6ea" stroke-width="2.2" stroke-linecap="round" opacity="0.78"/>
    <polygon points="109,106 131,106 120,118" fill="#4a2c1d" stroke="#361e13" stroke-width="1.5" stroke-linejoin="round"/>
    <polyline points="108,128 120,134 132,128" fill="none" stroke="#5a3a28" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="120" y1="118" x2="120" y2="133" stroke="#5a3a28" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="72" y1="114" x2="94" y2="117" stroke="#5a3a28" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="74" y1="125" x2="95" y2="124" stroke="#5a3a28" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="168" y1="114" x2="146" y2="117" stroke="#5a3a28" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="166" y1="125" x2="145" y2="124" stroke="#5a3a28" stroke-width="1.8" stroke-linecap="round"/>
    <polygon points="75,85 88,76 106,78 112,92 103,104 83,104 74,94" fill="#fbf6ea" fill-opacity="0.48" stroke="#3a2820" stroke-width="3.2" stroke-linejoin="round"/>
    <polygon points="165,85 152,76 134,78 128,92 137,104 157,104 166,94" fill="#fbf6ea" fill-opacity="0.48" stroke="#3a2820" stroke-width="3.2" stroke-linejoin="round"/>
    <line x1="112" y1="88" x2="128" y2="88" stroke="#3a2820" stroke-width="3.2"/>
    <line x1="60" y1="88" x2="74" y2="89" stroke="#3a2820" stroke-width="2.8"/>
    <line x1="180" y1="88" x2="166" y2="89" stroke="#3a2820" stroke-width="2.8"/>
    <polygon points="94,85 100,91 94,97 88,91" fill="#321f17"/>
    <polygon points="92,88 95,88 93,91" fill="#fbf6ea"/>
    <polygon points="146,85 152,91 146,97 140,91" fill="#321f17"/>
    <polygon points="144,88 147,88 145,91" fill="#fbf6ea"/>
  </svg>`;
}

export function buildOrigamiOtter3D(THREE, scale = 1) {
  const g = new THREE.Group();
  g.name = 'origami-otter-3d';
  const foldLineMat = new THREE.LineBasicMaterial({ color: 0x4a2c1d, transparent: true, opacity: 0.65 });
  const piece = (geo, hex, roughness = 0.96) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.0, flatShading: true }));
    m.castShadow = true;
    m.receiveShadow = true;
    try {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 16), foldLineMat);
      e.userData.__isPaperEdge = true;
      m.add(e);
    } catch {}
    return m;
  };

  // Faceted hexagonal origami explorer vest torso
  const vest = piece(new THREE.CylinderGeometry(0.18, 0.28, 0.44, 6), 0x2e8571);
  vest.position.y = 0.24;
  g.add(vest);

  // Cream origami shirt diamond panel + golden origami star badge
  const shirt = piece(new THREE.ConeGeometry(0.13, 0.34, 4), 0xf5e7cc);
  shirt.position.set(0, 0.26, 0.14);
  shirt.rotation.x = Math.PI;
  shirt.scale.set(0.95, 1, 0.45);
  g.add(shirt);

  const star = piece(new THREE.OctahedronGeometry(0.065, 0), 0xe5a93c);
  star.position.set(0, 0.27, 0.22);
  star.scale.set(1, 1, 0.35);
  g.add(star);

  // Terracotta origami bowtie
  [-0.06, 0.06].forEach((bx) => {
    const bow = piece(new THREE.ConeGeometry(0.048, 0.09, 3), 0xc9614a);
    bow.position.set(bx, 0.43, 0.19);
    bow.rotation.z = bx < 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(bow);
  });

  // Faceted origami dodecahedron otter head
  const head = piece(new THREE.DodecahedronGeometry(0.24, 0), 0xa87354);
  head.position.set(0, 0.64, 0);
  head.scale.set(1.06, 0.96, 0.96);
  g.add(head);

  // Folded pentagonal low side otter ears
  [-0.22, 0.22].forEach((ex) => {
    const ear = piece(new THREE.ConeGeometry(0.08, 0.12, 5), 0x8d5b40);
    ear.position.set(ex, 0.77, -0.02);
    ear.rotation.z = ex < 0 ? 0.58 : -0.58;
    g.add(ear);
  });

  // Cream folded prism snout + dark chocolate pyramid nose
  const snout = piece(new THREE.ConeGeometry(0.13, 0.14, 4), 0xf5e7cc);
  snout.position.set(0, 0.58, 0.21);
  snout.rotation.x = Math.PI / 2;
  snout.rotation.z = Math.PI / 4;
  g.add(snout);

  const nose = piece(new THREE.ConeGeometry(0.042, 0.055, 3), 0x4a2c1d);
  nose.position.set(0, 0.60, 0.28);
  nose.rotation.x = Math.PI / 2;
  g.add(nose);

  // Hexagonal Origami Explorer Glasses (left + right ring + bridge)
  [-0.095, 0.095].forEach((gx) => {
    const rim = piece(new THREE.TorusGeometry(0.072, 0.016, 4, 6), 0x3a2820, 0.85);
    rim.position.set(gx, 0.66, 0.22);
    g.add(rim);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.062, 6),
      new THREE.MeshStandardMaterial({ color: 0xfbf6ea, transparent: true, opacity: 0.45, roughness: 0.6, side: THREE.DoubleSide })
    );
    lens.position.set(gx, 0.66, 0.222);
    g.add(lens);
  });
  const bridge = piece(new THREE.BoxGeometry(0.06, 0.018, 0.018), 0x3a2820);
  bridge.position.set(0, 0.665, 0.22);
  g.add(bridge);

  // Folded triangular flipper arms & rudder tail
  [-0.26, 0.26].forEach((ax) => {
    const arm = piece(new THREE.ConeGeometry(0.075, 0.24, 3), 0x9c674a);
    arm.position.set(ax, 0.28, 0.04);
    arm.rotation.z = ax < 0 ? 0.65 : -0.65;
    g.add(arm);
  });
  const tail = piece(new THREE.ConeGeometry(0.11, 0.34, 4), 0x8b5a40);
  tail.position.set(0, 0.14, -0.28);
  tail.rotation.x = -1.15;
  g.add(tail);

  g.scale.setScalar(scale);
  return g;
}

export function upgradeOrigamiOtterMascots() {
  if (!document.getElementById('origami-otter-style')) {
    const st = document.createElement('style');
    st.id = 'origami-otter-style';
    st.textContent = `
      .brand .mascot.origami-ready, .otter-face.origami-ready, .encounter-icon.origami-ready {
        display: inline-flex !important; align-items: center; justify-content: center;
        padding: 2px !important; overflow: visible !important;
      }
      .brand .mascot.origami-ready { width: 48px !important; height: 48px !important; }
      .otter-face.origami-ready { width: 58px !important; height: 64px !important; background: transparent !important; }
      .encounter-icon.origami-ready { width: 66px !important; height: 74px !important; background: transparent !important; }
      .hero-copy .mascot.origami-ready { display: inline-flex; align-items: center; gap: 8px; }
      .hero-copy .mascot.origami-ready .origami-badge-wrap { width: 52px; height: 58px; display: inline-block; }
      #otter-walker.origami-ready {
        width: 72px !important; height: auto !important; padding: 0 !important;
        background: transparent !important; border: 0 !important;
      }
      #otter-walker.origami-ready .origami-walker-card {
        width: 66px; height: 76px; display: block; margin: 0 auto;
        animation: origamiBob 2.4s ease-in-out infinite;
      }
      @keyframes origamiBob { 0%,100% { transform: translateY(0) rotate(-1.5deg); } 50% { transform: translateY(-4px) rotate(1.5deg); } }
      #photoCharacter.origami-ready {
        background: transparent !important; border: 0 !important; box-shadow: none !important;
        width: 126px !important; height: 152px !important; display: flex !important; align-items: flex-end; justify-content: center;
      }
      #photoCharacter.origami-ready > :not(.origami-otter-svg) { display: none !important; }
    `;
    document.head.appendChild(st);
  }

  // 1. otter-ai-col hero bubble & encounter card
  document.querySelectorAll('.otter-face').forEach((el) => {
    if (!el.classList.contains('origami-ready')) {
      el.classList.add('origami-ready');
      el.innerHTML = getOrigamiOtterSVG('origami-otter-svg', false);
    }
  });
  document.querySelectorAll('.encounter-icon').forEach((el) => {
    if (!el.classList.contains('origami-ready')) {
      el.classList.add('origami-ready');
      el.innerHTML = getOrigamiOtterSVG('origami-otter-svg', false);
    }
  });

  // 2. otter-ai-col walking character sprite on 3D canvas
  const walker = document.getElementById('otter-walker');
  if (walker && !walker.classList.contains('origami-ready')) {
    walker.classList.add('origami-ready');
    walker.innerHTML = `<span class="origami-walker-card">${getOrigamiOtterSVG('origami-otter-svg', false)}</span><span class="walker-name">摺紙阿特老師</span>`;
  }

  // 3. Transport / Homeostasis / Coordination topbar mascot & photo studio character
  document.querySelectorAll('.brand .mascot').forEach((el) => {
    if (!el.classList.contains('origami-ready')) {
      el.classList.add('origami-ready');
      el.innerHTML = getOrigamiOtterSVG('origami-otter-svg', true);
    }
  });
  const photoChar = document.getElementById('photoCharacter');
  if (photoChar && !photoChar.classList.contains('origami-ready')) {
    photoChar.classList.add('origami-ready');
    photoChar.insertAdjacentHTML('beforeend', getOrigamiOtterSVG('origami-otter-svg', false));
  }

  // 4. Nutrition island hero mascot
  document.querySelectorAll('.hero-copy .mascot').forEach((el) => {
    if (!el.classList.contains('origami-ready')) {
      el.classList.add('origami-ready');
      el.innerHTML = `<span class="origami-badge-wrap">${getOrigamiOtterSVG('origami-otter-svg', false)}</span><span>阿特</span>`;
    }
  });
}

