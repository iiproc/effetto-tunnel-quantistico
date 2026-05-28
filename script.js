/*
  Simulatore dell'effetto tunnel quantistico
  Unità normalizzate: hbar = 1. I coefficienti T e R usano la soluzione
  stazionaria esatta della barriera rettangolare 1D.
*/

const hbar = 1;
const canvas = document.getElementById('simulationCanvas');
const ctx = canvas.getContext('2d');

const ui = {
  energy: document.getElementById('energy'),
  barrierHeight: document.getElementById('barrierHeight'),
  barrierWidth: document.getElementById('barrierWidth'),
  mass: document.getElementById('mass'),
  speed: document.getElementById('speed'),
  playBtn: document.getElementById('playBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  resetBtn: document.getElementById('resetBtn'),
  dynamicMessage: document.getElementById('dynamicMessage'),
  outputs: {
    energy: document.getElementById('energyOut'),
    barrierHeight: document.getElementById('barrierHeightOut'),
    barrierWidth: document.getElementById('barrierWidthOut'),
    mass: document.getElementById('massOut'),
    speed: document.getElementById('speedOut'),
    regime: document.getElementById('regimeOut'),
    transmission: document.getElementById('transmissionOut'),
    reflection: document.getElementById('reflectionOut'),
    wavelength: document.getElementById('wavelengthOut'),
    kappa: document.getElementById('kappaOut'),
    transmissionBar: document.getElementById('transmissionBar'),
    reflectionBar: document.getElementById('reflectionBar')
  }
};

const presets = {
  electron: { energy: 4.2, barrierHeight: 6.0, barrierWidth: 1.25, mass: 1.0 },
  proton: { energy: 4.8, barrierHeight: 7.4, barrierWidth: 1.05, mass: 4.2 },
  alpha: { energy: 5.6, barrierHeight: 8.2, barrierWidth: 0.85, mass: 7.0 }
};

const state = {
  running: true,
  time: 0,
  lastFrame: performance.now(),
  params: readParams(),
  physics: null
};

function readParams() {
  return {
    E: Number(ui.energy.value),
    V0: Number(ui.barrierHeight.value),
    a: Number(ui.barrierWidth.value),
    m: Number(ui.mass.value),
    speed: Number(ui.speed.value)
  };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function calculatePhysics(params) {
  const { E, V0, a, m } = params;
  const safeE = Math.max(E, 0.0001);
  const k = Math.sqrt(2 * m * safeE) / hbar;
  const wavelength = (2 * Math.PI) / k;

  let kappa = 0;
  let q = 0;
  let T;

  if (Math.abs(E - V0) < 1e-6) {
    // Limite continuo della soluzione esatta quando E tende a V0.
    T = 1 / (1 + (m * V0 * a * a) / (2 * hbar * hbar));
  } else if (E < V0) {
    kappa = Math.sqrt(2 * m * (V0 - E)) / hbar;
    const z = kappa * a;
    if (z > 50) {
      // Forma asintotica stabile: evita overflow di sinh(z)^2.
      T = (16 * E * (V0 - E) / (V0 * V0)) * Math.exp(-2 * z);
    } else {
      const sinh = Math.sinh(z);
      T = 1 / (1 + (V0 * V0 * sinh * sinh) / (4 * E * (V0 - E)));
    }
  } else {
    q = Math.sqrt(2 * m * (E - V0)) / hbar;
    const sin = Math.sin(q * a);
    T = 1 / (1 + (V0 * V0 * sin * sin) / (4 * E * (E - V0)));
  }

  const R = clamp(1 - T, 0, 1);
  const regime = E < V0 ? 'E < V₀' : (E > V0 ? 'E > V₀' : 'E = V₀');

  return { k, q, wavelength, kappa, T: clamp(T, 0, 1), R, regime };
}

function formatPercent(value) {
  const pct = value * 100;
  if (pct > 0 && pct < 0.01) return '<0.01%';
  return `${pct.toFixed(2)}%`;
}

function updateUI() {
  state.params = readParams();
  state.physics = calculatePhysics(state.params);
  const p = state.params;
  const ph = state.physics;

  ui.outputs.energy.textContent = p.E.toFixed(2);
  ui.outputs.barrierHeight.textContent = p.V0.toFixed(2);
  ui.outputs.barrierWidth.textContent = p.a.toFixed(2);
  ui.outputs.mass.textContent = p.m.toFixed(2);
  ui.outputs.speed.textContent = `${p.speed.toFixed(2)}×`;
  ui.outputs.regime.textContent = ph.regime;
  ui.outputs.transmission.textContent = formatPercent(ph.T);
  ui.outputs.reflection.textContent = formatPercent(ph.R);
  ui.outputs.wavelength.textContent = `${ph.wavelength.toFixed(3)} u`;
  ui.outputs.kappa.textContent = p.E < p.V0 ? `${ph.kappa.toFixed(3)} u⁻¹` : '0 (onda propagante)';
  ui.outputs.transmissionBar.style.width = `${ph.T * 100}%`;
  ui.outputs.reflectionBar.style.width = `${ph.R * 100}%`;

  ui.dynamicMessage.textContent = buildDynamicMessage(p, ph);
  draw();
}

function buildDynamicMessage(p, ph) {
  if (p.E < p.V0) {
    if (ph.T < 0.0001) return 'È corretto: aumentando V₀ aumenta V₀−E, quindi l’onda dentro la barriera decade più in fretta e T diventa quasi zero.';
    return 'Anche se E è sotto V₀, una piccola parte dell’onda può superare la barriera.';
  }
  if (p.E > p.V0) return 'Qui E è maggiore di V₀: la particella passa quasi come nel caso classico.';
  return 'Caso limite: E è uguale a V₀.';
}

function resetSimulation() {
  state.time = 0;
  state.lastFrame = performance.now();
  draw();
}

function worldToCanvasX(x) {
  const pad = 60;
  return pad + (x / 10) * (canvas.width - pad * 2);
}

function energyToCanvasY(value, maxEnergy) {
  const top = 46;
  const bottom = canvas.height - 64;
  return bottom - (value / maxEnergy) * (bottom - top);
}

function drawGrid(plot, maxEnergy) {
  ctx.save();
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 1;
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(51, 65, 85, 0.75)';

  for (let i = 0; i <= 10; i++) {
    const x = worldToCanvasX(i);
    ctx.beginPath();
    ctx.moveTo(x, plot.top);
    ctx.lineTo(x, plot.bottom);
    ctx.stroke();
    if (i % 2 === 0) ctx.fillText(String(i), x - 4, plot.bottom + 25);
  }

  for (let i = 0; i <= 5; i++) {
    const val = (maxEnergy / 5) * i;
    const y = energyToCanvasY(val, maxEnergy);
    ctx.beginPath();
    ctx.moveTo(plot.left, y);
    ctx.lineTo(plot.right, y);
    ctx.stroke();
    ctx.fillText(val.toFixed(1), 18, y + 4);
  }

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(plot.left, plot.top);
  ctx.lineTo(plot.left, plot.bottom);
  ctx.lineTo(plot.right, plot.bottom);
  ctx.stroke();

  ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
  ctx.fillText('posizione x', plot.right - 78, plot.bottom + 45);
  ctx.save();
  ctx.translate(18, plot.top + 118);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('energia / potenziale', 0, 0);
  ctx.restore();
  ctx.restore();
}

function drawBarrier(plot, p, maxEnergy) {
  const start = 4.7;
  const end = start + p.a;
  const x1 = worldToCanvasX(start);
  const x2 = worldToCanvasX(end);
  const yV = energyToCanvasY(p.V0, maxEnergy);

  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(x1, yV, x2 - x1, plot.bottom - yV);
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x1, yV, x2 - x1, plot.bottom - yV);

  // Potenziale rettangolare V(x)
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(plot.left, plot.bottom);
  ctx.lineTo(x1, plot.bottom);
  ctx.lineTo(x1, yV);
  ctx.lineTo(x2, yV);
  ctx.lineTo(x2, plot.bottom);
  ctx.lineTo(plot.right, plot.bottom);
  ctx.stroke();

  ctx.fillStyle = '#7c2d12';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('V₀', x1 + 8, yV - 9);
  return { start, end, x1, x2 };
}

function drawEnergyLine(plot, p, maxEnergy) {
  const yE = energyToCanvasY(p.E, maxEnergy);
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(plot.left, yE);
  ctx.lineTo(plot.right, yE);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#111827';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('E', plot.right - 20, yE - 8);
  ctx.restore();
}

function gaussian(x, center, sigma) {
  return Math.exp(-Math.pow(x - center, 2) / (2 * sigma * sigma));
}

function drawWave(plot, p, ph, barrier) {
  const cycle = (state.time * 0.22 * p.speed) % 1;
  const incidentCenter = -1.2 + cycle * 7.4;
  const hasHit = incidentCenter > barrier.start;
  const splitProgress = clamp((incidentCenter - barrier.start) / 1.15, 0, 1);
  const reflectedCenter = barrier.start - splitProgress * 4.6;
  const transmittedCenter = barrier.end + splitProgress * 4.5;
  // La funzione d'onda è disegnata su un asse separato dalla scala energetica:
  // alzare E cambia numero d'onda/lunghezza d'onda e T, non la quota della particella.
  const baseline = plot.top + (plot.bottom - plot.top) * 0.68;
  const sigma = 0.42;
  const phase = state.time * 3.2 * p.speed;
  const ampScale = 46;

  function yFromAmplitude(amp) {
    return baseline - amp * ampScale;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';

  const drawSegment = (from, to, center, amplitude, direction, color, decayInside = false) => {
    ctx.beginPath();
    for (let px = 0; px <= 520; px++) {
      const x = from + (to - from) * (px / 520);
      let envelope = gaussian(x, center, sigma);
      if (decayInside && p.E < p.V0) envelope *= Math.exp(-ph.kappa * Math.max(0, x - barrier.start));
      const localK = (x >= barrier.start && x <= barrier.end && p.E > p.V0 && ph.q > 0) ? ph.q : ph.k;
      const carrier = Math.cos(direction * localK * x * 2.2 - phase);
      const amp = envelope * carrier * amplitude;
      const cx = worldToCanvasX(x);
      const cy = yFromAmplitude(amp);
      if (px === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  // Onda incidente: si attenua quando la scissione è completa.
  drawSegment(0, Math.min(barrier.start + 0.4, 10), incidentCenter, 1 - splitProgress * 0.34, 1, '#2563eb');

  if (hasHit) {
    drawSegment(0, barrier.start + 0.05, reflectedCenter, Math.sqrt(ph.R) * splitProgress, -1, '#7c3aed');

    const barrierAmplitude = p.E < p.V0 ? 0.75 : 0.55;
    drawSegment(barrier.start, barrier.end, barrier.start + 0.18, barrierAmplitude * splitProgress, 1, '#0891b2', true);

    const transmittedAmp = Math.sqrt(ph.T) * splitProgress;
    if (transmittedAmp > 0.004) {
      drawSegment(barrier.end, 10, transmittedCenter, transmittedAmp, 1, '#0284c7');
    }
  }

  // Linea baseline della funzione d'onda.
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.left, baseline);
  ctx.lineTo(plot.right, baseline);
  ctx.stroke();
  ctx.restore();
}

function drawProbabilityBadges(p, ph) {
  const badge = 'Barriera rettangolare';
  const line = p.E < p.V0
    ? `T = ${formatPercent(ph.T)}   R = ${formatPercent(ph.R)}`
    : `Sopra barriera: T = ${formatPercent(ph.T)}`;

  ctx.save();
  ctx.font = '700 14px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.strokeStyle = '#cbd5e1';
  roundRect(ctx, canvas.width - 280, 22, 238, 62, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.fillText(badge, canvas.width - 262, 47);
  ctx.fillStyle = '#475569';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(line, canvas.width - 262, 70);
  ctx.restore();
}

function roundRect(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

function draw() {
  const p = state.params;
  const ph = state.physics || calculatePhysics(p);
  const maxEnergy = Math.max(12, p.V0 + 1.5, p.E + 1.5);
  const plot = { left: 60, right: canvas.width - 54, top: 46, bottom: canvas.height - 64 };

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawGrid(plot, maxEnergy);
  const barrier = drawBarrier(plot, p, maxEnergy);
  drawEnergyLine(plot, p, maxEnergy);
  drawWave(plot, p, ph, barrier);
  drawProbabilityBadges(p, ph);
}

function animate(now) {
  const dt = Math.min(0.05, (now - state.lastFrame) / 1000);
  state.lastFrame = now;
  if (state.running) {
    state.time += dt;
    draw();
  }
  requestAnimationFrame(animate);
}

function applyPreset(name) {
  const preset = presets[name];
  if (!preset) return;
  ui.energy.value = preset.energy;
  ui.barrierHeight.value = preset.barrierHeight;
  ui.barrierWidth.value = preset.barrierWidth;
  ui.mass.value = preset.mass;
  document.querySelectorAll('.preset').forEach(btn => btn.classList.toggle('active', btn.dataset.preset === name));
  resetSimulation();
  updateUI();
}

[ui.energy, ui.barrierHeight, ui.barrierWidth, ui.mass, ui.speed].forEach(input => {
  input.addEventListener('input', updateUI);
  input.addEventListener('change', updateUI);
});

ui.playBtn.addEventListener('click', () => {
  state.running = true;
  state.lastFrame = performance.now();
});

ui.pauseBtn.addEventListener('click', () => {
  state.running = false;
});

ui.resetBtn.addEventListener('click', resetSimulation);

document.querySelectorAll('.preset').forEach(button => {
  button.addEventListener('click', () => applyPreset(button.dataset.preset));
});

updateUI();
requestAnimationFrame(animate);
