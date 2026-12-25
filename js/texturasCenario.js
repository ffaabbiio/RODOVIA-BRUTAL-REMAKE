import * as T from 'three';
import { nivel, ajustarMapa } from './qualidade.js';

const cachePBR = new Map();
const cacheSprite = new Map();
const cachePlaca = new Map();

function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function resolucao() {
  return nivel === 0 ? 256 : 512;
}

function criarCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function configurarTextura(canvas, srgb, rx, ry, wrap = T.RepeatWrapping) {
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (wrap === T.RepeatWrapping) tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = [2, 4, 8, 12][nivel] || 4;
  try {
    ajustarMapa(tex);
  } catch (e) {
    console.warn('Falha ao ajustar textura procedural', e);
  }
  tex.needsUpdate = true;
  return tex;
}

function criarConjuntoPBR(chave, desenhador, rx = 1, ry = 1) {
  const id = `${chave}:${rx}:${ry}`;
  if (cachePBR.has(id)) return cachePBR.get(id);
  const sz = resolucao();
  const cCor = criarCanvas(sz);
  const cRough = criarCanvas(sz);
  const cBump = criarCanvas(sz);
  desenhador(
    cCor.getContext('2d'),
    cRough.getContext('2d'),
    cBump.getContext('2d'),
    sz
  );
  const conjunto = {
    map: configurarTextura(cCor, true, rx, ry),
    roughnessMap: configurarTextura(cRough, false, rx, ry),
    bumpMap: configurarTextura(cBump, false, rx, ry)
  };
  cachePBR.set(id, conjunto);
  return conjunto;
}

function cinza(ctx, x, y, w, h, v) {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  ctx.fillStyle = `rgb(${n},${n},${n})`;
  ctx.fillRect(x, y, w, h);
}

export function obterReboco(rx = 1, ry = 1) {
  return criarConjuntoPBR('reboco', (cor, rough, bump, s) => {
    const rnd = prng(101);
    cor.fillStyle = '#efeae0';
    cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(218,218,218)';
    rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)';
    bump.fillRect(0, 0, s, s);
    // Manchas suaves de intempérie e textura mineral
    for (let i = 0; i < 420; i++) {
      const x = rnd() * s, y = rnd() * s, r = (0.01 + rnd() * 0.06) * s;
      const d = (rnd() - 0.5) * 18;
      const a = 0.06 + rnd() * 0.08;
      cor.fillStyle = d > 0 ? `rgba(255,252,245,${a})` : `rgba(170,158,142,${a})`;
      cor.beginPath(); cor.arc(x, y, r, 0, Math.PI * 2); cor.fill();
      const rv = 205 + Math.round((rnd() - 0.5) * 35);
      rough.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
      rough.beginPath(); rough.arc(x, y, r, 0, Math.PI * 2); rough.fill();
      const bv = 128 + Math.round((rnd() - 0.5) * 60);
      bump.fillStyle = `rgba(${bv},${bv},${bv},0.28)`;
      bump.beginPath(); bump.arc(x, y, r * 0.45, 0, Math.PI * 2); bump.fill();
    }
    // Granulação fina
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * s, y = rnd() * s;
      const v = 100 + rnd() * 56;
      bump.fillStyle = `rgba(${v|0},${v|0},${v|0},0.35)`;
      bump.fillRect(x, y, 2, 2);
    }
  }, rx, ry);
}

export function obterTelha(rx = 2, ry = 2) {
  return criarConjuntoPBR('telha', (cor, rough, bump, s) => {
    const rnd = prng(202);
    cor.fillStyle = '#8f3f25';
    cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(205,205,205)';
    rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(90,90,90)';
    bump.fillRect(0, 0, s, s);
    const cols = 12, rows = 10;
    const cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw, y = r * rh;
        const shift = (rnd() - 0.5) * 26;
        const cr = Math.min(255, Math.max(80, 168 + shift));
        const cg = Math.min(255, Math.max(40, 76 + shift * 0.55));
        const cb = Math.min(255, Math.max(25, 44 + shift * 0.35));
        const grad = cor.createLinearGradient(x, y, x + cw, y);
        grad.addColorStop(0, `rgb(${(cr*0.65)|0},${(cg*0.65)|0},${(cb*0.65)|0})`);
        grad.addColorStop(0.5, `rgb(${cr|0},${cg|0},${cb|0})`);
        grad.addColorStop(1, `rgb(${(cr*0.58)|0},${(cg*0.58)|0},${(cb*0.58)|0})`);
        cor.fillStyle = grad;
        cor.fillRect(x, y, cw, rh);
        cor.fillStyle = 'rgba(35,14,8,0.45)';
        cor.fillRect(x, y + rh - 3, cw, 3);
        const bg = bump.createLinearGradient(x, y, x + cw, y);
        bg.addColorStop(0, 'rgb(40,40,40)');
        bg.addColorStop(0.5, 'rgb(235,235,235)');
        bg.addColorStop(1, 'rgb(40,40,40)');
        bump.fillStyle = bg;
        bump.fillRect(x, y, cw, rh - 2);
        cinza(rough, x, y, cw, rh, 180 + rnd() * 48);
      }
    }
  }, rx, ry);
}

export function obterMadeira(rx = 1, ry = 1) {
  return criarConjuntoPBR('madeira', (cor, rough, bump, s) => {
    const rnd = prng(303);
    cor.fillStyle = '#6c4529';
    cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(210,210,210)';
    rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(120,120,120)';
    bump.fillRect(0, 0, s, s);
    const tabuas = 6, th = s / tabuas;
    for (let i = 0; i < tabuas; i++) {
      const y = i * th;
      const d = (rnd() - 0.5) * 28;
      cor.fillStyle = `rgb(${(112+d)|0},${(72+d*0.7)|0},${(43+d*0.5)|0})`;
      cor.fillRect(0, y, s, th - 2);
      cor.fillStyle = 'rgba(30,16,8,0.65)';
      cor.fillRect(0, y + th - 2, s, 2);
      cinza(rough, 0, y, s, th - 2, 185 + rnd() * 45);
      // Veios longitudinais
      for (let v = 0; v < 26; v++) {
        const vy = y + rnd() * (th - 3);
        cor.strokeStyle = rnd() > 0.5 ? 'rgba(55,32,16,0.28)' : 'rgba(158,108,68,0.22)';
        cor.lineWidth = 1 + rnd() * 1.8;
        cor.beginPath();
        cor.moveTo(0, vy);
        cor.bezierCurveTo(s * 0.33, vy + (rnd() - 0.5) * 8, s * 0.66, vy + (rnd() - 0.5) * 8, s, vy);
        cor.stroke();
        const bv = 90 + Math.round(rnd() * 85);
        bump.strokeStyle = `rgb(${bv},${bv},${bv})`;
        bump.lineWidth = 1.5;
        bump.beginPath();
        bump.moveTo(0, vy);
        bump.lineTo(s, vy + (rnd() - 0.5) * 4);
        bump.stroke();
      }
    }
  }, rx, ry);
}

export function obterConcreto(rx = 2, ry = 1) {
  return criarConjuntoPBR('concreto', (cor, rough, bump, s) => {
    const rnd = prng(404);
    cor.fillStyle = '#9aa0a4';
    cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(222,222,222)';
    rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)';
    bump.fillRect(0, 0, s, s);
    // Painéis de concreto aparente e juntas
    const cols = 4, rows = 4, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = 148 + (rnd() - 0.5) * 24;
        cor.fillStyle = `rgb(${v|0},${(v+3)|0},${(v+5)|0})`;
        cor.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
        cor.fillStyle = 'rgba(55,60,64,0.55)';
        cor.fillRect(c * cw, r * rh, 2, rh);
        cor.fillRect(c * cw, r * rh, cw, 2);
        cinza(bump, c * cw, r * rh, 2, rh, 40);
        cinza(bump, c * cw, r * rh, cw, 2, 40);
        cinza(rough, c * cw + 2, r * rh + 2, cw - 4, rh - 4, 200 + rnd() * 40);
        // Furos de fôrma
        cor.fillStyle = 'rgba(60,64,68,0.4)';
        for (const [fx, fy] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
          cor.beginPath(); cor.arc(c * cw + fx * cw, r * rh + fy * rh, 2.5, 0, Math.PI * 2); cor.fill();
        }
      }
    }
    // Escorridos verticais de chuva
    for (let i = 0; i < 65; i++) {
      const x = rnd() * s, h = (0.15 + rnd() * 0.55) * s, w = 2 + rnd() * 8;
      const g = cor.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(72,76,74,0.18)');
      g.addColorStop(1, 'rgba(72,76,74,0)');
      cor.fillStyle = g;
      cor.fillRect(x, 0, w, h);
    }
    for (let i = 0; i < 2400; i++) {
      const bv = 95 + rnd() * 65;
      bump.fillStyle = `rgba(${bv|0},${bv|0},${bv|0},0.35)`;
      bump.fillRect(rnd() * s, rnd() * s, 2, 2);
    }
  }, rx, ry);
}

export function obterFachadaSP(rx = 1, ry = 1) {
  const chave = `fachadaSP:${rx}:${ry}`;
  if (cachePBR.has(chave)) return cachePBR.get(chave);
  const sz = resolucao();
  const cCor = criarCanvas(sz), cRough = criarCanvas(sz), cBump = criarCanvas(sz), cEmi = criarCanvas(sz);
  const cor = cCor.getContext('2d'), rough = cRough.getContext('2d'), bump = cBump.getContext('2d'), emi = cEmi.getContext('2d');
  const rnd = prng(505);
  cor.fillStyle = '#aeb3b6'; cor.fillRect(0, 0, sz, sz);
  rough.fillStyle = 'rgb(215,215,215)'; rough.fillRect(0, 0, sz, sz);
  bump.fillStyle = 'rgb(190,190,190)'; bump.fillRect(0, 0, sz, sz);
  emi.fillStyle = '#000'; emi.fillRect(0, 0, sz, sz);
  const cols = 8, rows = 18;
  const cw = sz / cols, rh = sz / rows;
  const tonsVidro = ['#4c6578', '#5e7a8e', '#3e5263', '#6e889b', '#526872'];
  for (let r = 0; r < rows; r++) {
    // Friso de laje
    cor.fillStyle = 'rgba(70,74,78,0.28)';
    cor.fillRect(0, r * rh, sz, 2);
    for (let c = 0; c < cols; c++) {
      const px = c * cw + cw * 0.14, py = r * rh + rh * 0.2;
      const pw = cw * 0.72, ph = rh * 0.62;
      const brilho = rnd();
      cor.fillStyle = tonsVidro[Math.floor(rnd() * tonsVidro.length)];
      cor.fillRect(px, py, pw, ph);
      // Reflexo sutil do céu
      const g = cor.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, `rgba(195,220,235,${0.25 + brilho * 0.28})`);
      g.addColorStop(1, 'rgba(30,45,60,0.2)');
      cor.fillStyle = g;
      cor.fillRect(px, py, pw, ph);
      cinza(rough, px, py, pw, ph, 38 + rnd() * 34); // vidro bem liso
      cinza(bump, px, py, pw, ph, 70); // janela recuada
      if (rnd() > 0.56) {
        emi.fillStyle = rnd() > 0.3 ? 'rgb(255,205,132)' : 'rgb(190,222,255)';
        emi.fillRect(px + 1, py + 1, pw - 2, ph - 2);
      }
    }
  }
  const conjunto = {
    map: configurarTextura(cCor, true, rx, ry),
    roughnessMap: configurarTextura(cRough, false, rx, ry),
    bumpMap: configurarTextura(cBump, false, rx, ry),
    emissiveMap: configurarTextura(cEmi, true, rx, ry)
  };
  cachePBR.set(chave, conjunto);
  return conjunto;
}

export function obterTijoloFavela(rx = 1, ry = 1) {
  return criarConjuntoPBR('tijolo', (cor, rough, bump, s) => {
    const rnd = prng(606);
    const paleta = ['#d9b87a', '#5f9bc9', '#c86a4b', '#d9d3c7', '#c97b55', '#e3c96e'];
    cor.fillStyle = '#a85a3a'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(225,225,225)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(120,120,120)'; bump.fillRect(0, 0, s, s);
    const cols = 4, rows = 4, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw, y = r * rh;
        const rebocada = rnd() > 0.25;
        if (rebocada) {
          cor.fillStyle = paleta[Math.floor(rnd() * paleta.length)];
          cor.fillRect(x, y, cw, rh);
          cinza(rough, x, y, cw, rh, 210);
        } else {
          // Tijolo baiano aparente
          const bh = rh / 6, bw = cw / 4;
          for (let br = 0; br < 6; br++) {
            for (let bc = 0; bc < 4; bc++) {
              cor.fillStyle = `rgb(${(165 + rnd()*28)|0},${(86 + rnd()*18)|0},${(55 + rnd()*14)|0})`;
              cor.fillRect(x + bc * bw + 1, y + br * bh + 1, bw - 2, bh - 2);
              cinza(bump, x + bc * bw + 1, y + br * bh + 1, bw - 2, bh - 2, 185);
            }
          }
          cinza(rough, x, y, cw, rh, 238);
        }
        // Laje cinza
        cor.fillStyle = '#707478';
        cor.fillRect(x, y, cw, 5);
        // Janelinhas escuras
        cor.fillStyle = '#252c36';
        cor.fillRect(x + cw * 0.22, y + rh * 0.34, cw * 0.22, rh * 0.28);
        cor.fillRect(x + cw * 0.58, y + rh * 0.34, cw * 0.22, rh * 0.28);
        cor.strokeStyle = '#ece8df';
        cor.lineWidth = 2;
        cor.strokeRect(x + cw * 0.22, y + rh * 0.34, cw * 0.22, rh * 0.28);
        cinza(rough, x + cw * 0.22, y + rh * 0.34, cw * 0.22, rh * 0.28, 55);
        cinza(rough, x + cw * 0.58, y + rh * 0.34, cw * 0.22, rh * 0.28, 55);
        cinza(bump, x + cw * 0.22, y + rh * 0.34, cw * 0.22, rh * 0.28, 45);
        cinza(bump, x + cw * 0.58, y + rh * 0.34, cw * 0.22, rh * 0.28, 45);
      }
    }
  }, rx, ry);
}

export function obterRocha(rx = 2, ry = 2) {
  return criarConjuntoPBR('rocha', (cor, rough, bump, s) => {
    const rnd = prng(707);
    cor.fillStyle = '#7d7a72'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(225,225,225)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)'; bump.fillRect(0, 0, s, s);
    // Estratificação horizontal
    for (let i = 0; i < 90; i++) {
      const y = rnd() * s, h = 4 + rnd() * 24;
      const v = 98 + (rnd() - 0.5) * 44;
      cor.fillStyle = `rgba(${(v+6)|0},${(v+2)|0},${(v-4)|0},0.45)`;
      cor.fillRect(0, y, s, h);
      const bv = 80 + rnd() * 110;
      bump.fillStyle = `rgba(${bv|0},${bv|0},${bv|0},0.5)`;
      bump.fillRect(0, y, s, h);
    }
    // Fissuras e manchas de vegetação/líquen
    for (let i = 0; i < 420; i++) {
      const x = rnd() * s, y = rnd() * s, rx2 = 6 + rnd() * 34, ry2 = 3 + rnd() * 16;
      cor.fillStyle = rnd() > 0.72 ? 'rgba(65,86,52,0.22)' : 'rgba(42,40,36,0.18)';
      cor.beginPath(); cor.ellipse(x, y, rx2, ry2, (rnd() - 0.5) * 0.6, 0, Math.PI * 2); cor.fill();
      cinza(rough, x - rx2 * 0.5, y - ry2 * 0.5, rx2, ry2, 195 + rnd() * 52);
    }
  }, rx, ry);
}

export function obterPasto(rx = 6, ry = 10) {
  return criarConjuntoPBR('pasto', (cor, rough, bump, s) => {
    const rnd = prng(808);
    cor.fillStyle = '#5f8637'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(232,232,232)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(120,120,120)'; bump.fillRect(0, 0, s, s);
    const tons = ['#4f762b', '#668f3a', '#789e42', '#476b27', '#86a64d'];
    for (let i = 0; i < 720; i++) {
      const x = rnd() * s, y = rnd() * s, r = 8 + rnd() * 44;
      cor.fillStyle = tons[Math.floor(rnd() * tons.length)];
      cor.globalAlpha = 0.25 + rnd() * 0.28;
      cor.beginPath(); cor.arc(x, y, r, 0, Math.PI * 2); cor.fill();
    }
    cor.globalAlpha = 1;
    // Fios de relva para micro-relevo
    for (let i = 0; i < 2800; i++) {
      const x = rnd() * s, y = rnd() * s;
      const bv = 90 + rnd() * 120;
      bump.fillStyle = `rgb(${bv|0},${bv|0},${bv|0})`;
      bump.fillRect(x, y, 2, 4);
      if (rnd() > 0.7) {
        cor.fillStyle = rnd() > 0.5 ? 'rgba(160,185,84,0.28)' : 'rgba(42,66,24,0.26)';
        cor.fillRect(x, y, 2, 4);
      }
    }
  }, rx, ry);
}

export function obterAreia(rx = 4, ry = 12) {
  return criarConjuntoPBR('areia', (cor, rough, bump, s) => {
    const rnd = prng(909);
    cor.fillStyle = '#e3cc9d'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(235,235,235)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)'; bump.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 6) {
      const wave = Math.sin(y * 0.08) * 14;
      cor.fillStyle = wave > 0 ? 'rgba(255,244,214,0.2)' : 'rgba(182,155,108,0.18)';
      cor.fillRect(0, y, s, 4);
      cinza(bump, 0, y, s, 3, 128 + wave * 2);
    }
    for (let i = 0; i < 3200; i++) {
      const x = rnd() * s, y = rnd() * s;
      cor.fillStyle = rnd() > 0.5 ? 'rgba(255,248,225,0.4)' : 'rgba(160,136,92,0.3)';
      cor.fillRect(x, y, 2, 2);
    }
  }, rx, ry);
}

export function obterOceano(rx = 4, ry = 14) {
  return criarConjuntoPBR('oceano', (cor, rough, bump, s) => {
    const rnd = prng(1010);
    const g = cor.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, '#c8e8e6');
    g.addColorStop(0.12, '#4ba8bd');
    g.addColorStop(0.45, '#1e7fa8');
    g.addColorStop(1, '#125a82');
    cor.fillStyle = g;
    cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(42,42,42)';
    rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)';
    bump.fillRect(0, 0, s, s);
    // Marolas e espumas sutis
    for (let i = 0; i < 420; i++) {
      const x = rnd() * s, y = rnd() * s, w = 18 + rnd() * 64, h = 2 + rnd() * 4;
      const espuma = x < s * 0.28 || rnd() > 0.88;
      cor.fillStyle = espuma ? 'rgba(235,248,252,0.42)' : 'rgba(120,200,224,0.16)';
      cor.beginPath(); cor.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2); cor.fill();
      bump.fillStyle = rnd() > 0.5 ? 'rgba(215,215,215,0.45)' : 'rgba(55,55,55,0.45)';
      bump.beginPath(); bump.ellipse(x, y, w * 0.5, h, 0, 0, Math.PI * 2); bump.fill();
    }
  }, rx, ry);
}

export function obterVidroJardim(rx = 2, ry = 1) {
  return criarConjuntoPBR('vidroJardim', (cor, rough, bump, s) => {
    const g = cor.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#c8dce2');
    g.addColorStop(0.5, '#9ab5be');
    g.addColorStop(1, '#75919b');
    cor.fillStyle = g; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(34,34,34)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(70,70,70)'; bump.fillRect(0, 0, s, s);
    const cols = 10, rows = 8;
    const cw = s / cols, rh = s / rows;
    cor.strokeStyle = '#f4f7f8';
    cor.lineWidth = Math.max(3, s * 0.011);
    rough.strokeStyle = 'rgb(160,160,160)';
    rough.lineWidth = cor.lineWidth;
    bump.strokeStyle = 'rgb(245,245,245)';
    bump.lineWidth = cor.lineWidth;
    for (let c = 0; c <= cols; c++) {
      const x = c * cw;
      cor.beginPath(); cor.moveTo(x, 0); cor.lineTo(x, s); cor.stroke();
      rough.beginPath(); rough.moveTo(x, 0); rough.lineTo(x, s); rough.stroke();
      bump.beginPath(); bump.moveTo(x, 0); bump.lineTo(x, s); bump.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      const y = r * rh;
      cor.beginPath(); cor.moveTo(0, y); cor.lineTo(s, y); cor.stroke();
      rough.beginPath(); rough.moveTo(0, y); rough.lineTo(s, y); rough.stroke();
      bump.beginPath(); bump.moveTo(0, y); bump.lineTo(s, y); bump.stroke();
    }
  }, rx, ry);
}

export function obterNeve(rx = 1, ry = 1) {
  return criarConjuntoPBR('neve', (cor, rough, bump, s) => {
    const rnd = prng(1212);
    cor.fillStyle = '#edf2f7'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(228,228,228)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(128,128,128)'; bump.fillRect(0, 0, s, s);
    for (let i = 0; i < 360; i++) {
      const x = rnd() * s, y = rnd() * s, r = 10 + rnd() * 52;
      const g = cor.createRadialGradient(x, y, 0, x, y, r);
      const clara = rnd() > 0.42;
      g.addColorStop(0, clara ? 'rgba(255,255,255,0.48)' : 'rgba(210,224,238,0.34)');
      g.addColorStop(1, 'rgba(237,242,247,0)');
      cor.fillStyle = g;
      cor.beginPath(); cor.arc(x, y, r, 0, Math.PI * 2); cor.fill();
      const bv = clara ? 168 + rnd() * 35 : 96 + rnd() * 28;
      bump.fillStyle = `rgba(${bv|0},${bv|0},${bv|0},0.22)`;
      bump.beginPath(); bump.ellipse(x, y, r * 0.9, r * 0.55, (rnd() - 0.5) * 0.5, 0, Math.PI * 2); bump.fill();
      cinza(rough, x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.6, 215 + rnd() * 30);
    }
    for (let i = 0; i < 1800; i++) {
      const x = rnd() * s, y = rnd() * s;
      cor.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.65)' : 'rgba(196,214,232,0.32)';
      cor.fillRect(x, y, 2, 2);
    }
  }, rx, ry);
}

export function obterTijoloNY(rx = 1, ry = 1) {
  return criarConjuntoPBR('tijoloNY', (cor, rough, bump, s) => {
    const rnd = prng(1313);
    cor.fillStyle = '#7d3c2d'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(220,220,220)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(140,140,140)'; bump.fillRect(0, 0, s, s);
    // Tijolos vermelhos/marrom clássicos de Manhattan
    const bw = s / 16, bh = s / 32;
    for (let r = 0; r < 32; r++) {
      const off = (r % 2) * (bw * 0.5);
      for (let c = -1; c < 17; c++) {
        const d = (rnd() - 0.5) * 24;
        cor.fillStyle = `rgb(${(126 + d)|0},${(62 + d * 0.48)|0},${(46 + d * 0.35)|0})`;
        cor.fillRect(c * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
        cinza(bump, c * bw + off + 1, r * bh + 1, bw - 2, bh - 2, 175 + (rnd() - 0.5) * 30);
      }
    }
    // Janelas com moldura escura, verga de pedra e brilho quente de inverno
    const cols = 4, rows = 4, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      // Friso de pedra entre andares
      cor.fillStyle = '#cfc9be';
      cor.fillRect(0, r * rh, s, 6);
      for (let c = 0; c < cols; c++) {
        const px = c * cw + cw * 0.22, py = r * rh + rh * 0.24;
        const pw = cw * 0.56, ph = rh * 0.58;
        // Verga superior e peitoril de pedra clara
        cor.fillStyle = '#dcd6cb';
        cor.fillRect(px - 4, py - 8, pw + 8, 8);
        cor.fillRect(px - 4, py + ph, pw + 8, 7);
        // Moldura escura
        cor.fillStyle = '#202428';
        cor.fillRect(px - 2, py - 2, pw + 4, ph + 4);
        // Vidro: maioria com luz âmbar acolhedora de Natal
        const acesa = rnd() > 0.28;
        cor.fillStyle = acesa ? (rnd() > 0.3 ? '#ffd28a' : '#ffe4b0') : '#2f3d4c';
        cor.fillRect(px, py, pw, ph);
        // Cruzamento de esquadria
        cor.fillStyle = '#262b30';
        cor.fillRect(px + pw * 0.48, py, 3, ph);
        cor.fillRect(px, py + ph * 0.48, pw, 3);
        cinza(rough, px, py, pw, ph, 45);
        cinza(bump, px, py, pw, ph, 65);
      }
    }
  }, rx, ry);
}

// ---------- Sprites de Vegetação ----------

export function obterSpriteVegetacao(tipo) {
  if (cacheSprite.has(tipo)) return cacheSprite.get(tipo);
  const sz = resolucao();
  const c = criarCanvas(sz);
  const ctx = c.getContext('2d');
  const rnd = prng(tipo.charCodeAt(0) * 997 + tipo.length * 131);

  if (tipo === 'araucariaCopa') {
    // Copa chata em candelabro característica do Paraná
    const cx = sz * 0.5, cy = sz * 0.52;
    for (let i = 0; i < 110; i++) {
      const t = i / 110;
      const x = cx + (rnd() - 0.5) * sz * 0.86;
      const y = cy + (rnd() - 0.5) * sz * 0.24 - Math.cos((x - cx) / (sz * 0.45) * 1.3) * sz * 0.08;
      ctx.fillStyle = ['#1f3a1f', '#2c4d28', '#3c6230', '#4f7339'][Math.floor(t * 4)];
      ctx.beginPath();
      ctx.ellipse(x, y, sz * (0.045 + rnd() * 0.055), sz * (0.02 + rnd() * 0.025), (rnd() - 0.5) * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipo === 'pinheiro') {
    // Conífera sulista para serras e planaltos do PR
    ctx.fillStyle = '#473624';
    ctx.fillRect(sz * 0.47, sz * 0.65, sz * 0.06, sz * 0.35);
    const camadas = 7;
    for (let i = 0; i < camadas; i++) {
      const t = i / (camadas - 1);
      const y = sz * (0.14 + t * 0.66);
      const w = sz * (0.09 + t * 0.34);
      const tons = ['#1e3522', '#264428', '#325631', '#3f6737'];
      ctx.fillStyle = tons[i % tons.length];
      for (let k = 0; k < 22; k++) {
        const px = sz * 0.5 + (rnd() - 0.5) * w * 1.65;
        const py = y + (rnd() - 0.5) * sz * 0.09;
        ctx.beginPath();
        ctx.ellipse(px, py, sz * (0.04 + rnd() * 0.05), sz * (0.025 + rnd() * 0.03), (rnd() - 0.5) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (tipo === 'copaMG') {
    // Árvore frondosa de pasto mineiro
    const cx = sz * 0.5;
    ctx.strokeStyle = '#4c3824';
    ctx.lineWidth = sz * 0.055;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, sz); ctx.lineTo(cx, sz * 0.46); ctx.stroke();
    ctx.lineWidth = sz * 0.03;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx, sz * 0.6); ctx.lineTo(cx + s * sz * 0.19, sz * 0.4); ctx.stroke();
    }
    const tons = ['#2b471e', '#3d6127', '#537a31', '#6e943b', '#87a846'];
    for (let i = 0; i < 160; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = Math.pow(rnd(), 0.65);
      const x = cx + Math.cos(ang) * dist * sz * 0.36;
      const y = sz * 0.36 + Math.sin(ang) * dist * sz * 0.28;
      ctx.fillStyle = tons[Math.floor((1 - (y / sz) + rnd() * 0.3) * 3.2) % tons.length];
      ctx.beginPath();
      ctx.ellipse(x, y, sz * (0.032 + rnd() * 0.045), sz * (0.025 + rnd() * 0.032), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipo === 'arvoreNeve') {
    // Árvore de parque nevado (Central Park / NY)
    const cx = sz * 0.5;
    ctx.strokeStyle = '#3d332c';
    ctx.lineWidth = sz * 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, sz); ctx.lineTo(cx, sz * 0.44); ctx.stroke();
    ctx.lineWidth = sz * 0.024;
    for (const [tx, ty] of [[-0.24, 0.36], [0.24, 0.38], [-0.14, 0.22], [0.16, 0.24], [0, 0.16]]) {
      ctx.beginPath(); ctx.moveTo(cx, sz * 0.56); ctx.lineTo(cx + tx * sz, ty * sz); ctx.stroke();
    }
    const tonsBase = ['#4a525c', '#5e6b78', '#cfdbe6', '#e6eef5', '#f6f9fc'];
    for (let i = 0; i < 190; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = Math.pow(rnd(), 0.62);
      const x = cx + Math.cos(ang) * dist * sz * 0.38;
      const y = sz * 0.34 + Math.sin(ang) * dist * sz * 0.29;
      const topo = 1 - Math.min(1, Math.max(0, (y - sz * 0.06) / (sz * 0.54)));
      const idx = Math.min(tonsBase.length - 1, Math.floor((topo * 0.8 + rnd() * 0.35) * tonsBase.length));
      ctx.fillStyle = tonsBase[idx];
      ctx.beginPath();
      ctx.ellipse(x, y, sz * (0.03 + rnd() * 0.044), sz * (0.022 + rnd() * 0.03), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Palmeira costeira RJ
    ctx.strokeStyle = '#6f5a42';
    ctx.lineWidth = sz * 0.042;
    ctx.beginPath(); ctx.moveTo(sz * 0.5, sz); ctx.quadraticCurveTo(sz * 0.46, sz * 0.62, sz * 0.52, sz * 0.34); ctx.stroke();
    const ox = sz * 0.52, oy = sz * 0.34;
    for (let f = 0; f < 10; f++) {
      const a = (f / 10) * Math.PI * 2 + 0.15;
      const ex = ox + Math.cos(a) * sz * 0.38;
      const ey = oy + Math.sin(a) * sz * 0.22 + sz * 0.09;
      ctx.strokeStyle = ['#2a5e2c', '#3c7a35', '#52933f'][f % 3];
      ctx.lineWidth = sz * 0.026;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.quadraticCurveTo((ox + ex) * 0.5, oy - sz * 0.08, ex, ey); ctx.stroke();
      ctx.lineWidth = sz * 0.012;
      for (let t = 0.2; t <= 0.95; t += 0.12) {
        const lx = ox + (ex - ox) * t;
        const ly = oy + (ey - oy) * t - Math.sin(t * Math.PI) * sz * 0.06;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + Math.cos(a) * sz * 0.02, ly + sz * 0.065); ctx.stroke();
      }
    }
  }

  const tex = configurarTextura(c, true, 1, 1, T.ClampToEdgeWrapping);
  cacheSprite.set(tipo, tex);
  return tex;
}

// ---------- Placas e Pórticos Rodoviários ----------

export function criarTexturaPortico(titulo, subEsq, subDir, corFundo = '#0e6d3e', corTexto = '#ffffff') {
  const chave = `portico:${titulo}:${subEsq}:${subDir}:${corFundo}`;
  if (cachePlaca.has(chave)) return cachePlaca.get(chave);
  const c = criarCanvas(512, 160);
  const g = c.getContext('2d');
  g.fillStyle = corFundo;
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = corTexto;
  g.lineWidth = 6;
  g.strokeRect(8, 8, 496, 144);
  g.fillStyle = corTexto;
  g.font = 'bold 44px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(titulo, 256, 48, 468);
  g.fillRect(24, 82, 464, 3);
  g.fillRect(255, 86, 3, 58);
  g.font = 'bold 21px Arial, sans-serif';
  g.fillText(subEsq, 138, 108, 214);
  g.fillText('↓', 138, 134);
  g.fillText(subDir, 374, 108, 214);
  g.fillText('↑', 374, 134);
  const tex = configurarTextura(c, true, 1, 1, T.ClampToEdgeWrapping);
  cachePlaca.set(chave, tex);
  return tex;
}

export function criarTexturaPlaca(linhas, corFundo = '#ffd12a', corTexto = '#1b1a17', corBorda = '#1b1a17') {
  const chave = `placa:${linhas.join('|')}:${corFundo}:${corTexto}`;
  if (cachePlaca.has(chave)) return cachePlaca.get(chave);
  const c = criarCanvas(384, 160);
  const g = c.getContext('2d');
  g.fillStyle = corFundo;
  g.fillRect(0, 0, 384, 160);
  g.strokeStyle = corBorda;
  g.lineWidth = 8;
  g.strokeRect(8, 8, 368, 144);
  g.fillStyle = corTexto;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const passo = 112 / Math.max(1, linhas.length);
  const tam = linhas.length > 2 ? 28 : 36;
  g.font = `900 ${tam}px Arial, sans-serif`;
  linhas.forEach((txt, i) => {
    g.fillText(txt, 192, 26 + passo * (i + 0.5), 344);
  });
  const tex = configurarTextura(c, true, 1, 1, T.ClampToEdgeWrapping);
  cachePlaca.set(chave, tex);
  return tex;
}

export function obterPedestalHavan(rx = 1, ry = 1) {
  return criarConjuntoPBR('pedestalHavan', (cor, rough, bump, s) => {
    const rnd = prng(1414);
    cor.fillStyle = '#a87548'; cor.fillRect(0, 0, s, s);
    rough.fillStyle = 'rgb(218,218,218)'; rough.fillRect(0, 0, s, s);
    bump.fillStyle = 'rgb(132,132,132)'; bump.fillRect(0, 0, s, s);
    const rows = 16, cols = 8, rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off, y = r * rh;
        const d = (rnd() - 0.5) * 26;
        const cr = Math.min(255, Math.max(95, 178 + d));
        const cg = Math.min(255, Math.max(60, 124 + d * 0.72));
        const cb = Math.min(255, Math.max(35, 76 + d * 0.48));
        cor.fillStyle = `rgb(${cr|0},${cg|0},${cb|0})`;
        cor.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        // Chanfro iluminado no topo do bloco rusticado
        cor.fillStyle = 'rgba(245,212,175,0.28)';
        cor.fillRect(x + 2, y + 2, cw - 4, 3);
        cor.fillStyle = 'rgba(58,35,18,0.52)';
        cor.fillRect(x, y + rh - 3, cw, 3);
        cor.fillRect(x, y, 3, rh);
        cinza(bump, x + 2, y + 2, cw - 4, rh - 4, 185 + (rnd() - 0.5) * 26);
        cinza(bump, x, y + rh - 3, cw, 3, 42);
        cinza(bump, x, y, 3, rh, 48);
        cinza(rough, x + 2, y + 2, cw - 4, rh - 4, 204 + rnd() * 34);
      }
    }
  }, rx, ry);
}

export function criarTexturaHavan() {
  const chave = 'frontao:havan';
  if (cachePlaca.has(chave)) return cachePlaca.get(chave);
  const c = criarCanvas(512, 256);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 256);

  const azul = '#152b52';
  const sombra = 'rgba(10,18,34,0.34)';

  // Emblema oval superior (H)
  g.save();
  g.translate(256, 64);
  g.fillStyle = sombra;
  g.beginPath(); g.ellipse(3, 4, 54, 42, 0, 0, Math.PI * 2); g.fill();
  g.lineWidth = 10;
  g.strokeStyle = azul;
  g.fillStyle = 'rgba(246,245,240,0.96)';
  g.beginPath(); g.ellipse(0, 0, 52, 40, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#cfd8e6';
  g.beginPath(); g.ellipse(0, 0, 43, 31, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = azul;
  g.font = '900 54px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 0, 3);
  g.restore();

  // Letreiro HAVAN em serif neoclássica com leve relevo
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 94px Georgia, "Times New Roman", serif';
  g.fillStyle = sombra;
  g.fillText('HAVAN', 260, 168);
  g.fillStyle = azul;
  g.fillText('HAVAN', 256, 164);
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(220,230,245,0.45)';
  g.strokeText('HAVAN', 256, 164);

  // Friso reto inferior sob o nome
  g.fillStyle = sombra;
  g.fillRect(88, 220, 342, 12);
  g.fillStyle = azul;
  g.fillRect(85, 217, 342, 12);

  const tex = configurarTextura(c, true, 1, 1, T.ClampToEdgeWrapping);
  cachePlaca.set(chave, tex);
  return tex;
}
