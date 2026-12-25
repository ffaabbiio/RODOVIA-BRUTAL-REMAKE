import * as T from 'three';

// A camada intermediária preenche os vãos entre o terreno reciclável e as
// montanhas / prédios de ceu.js. O canal R guarda a luz e o G, as janelas.
const temas = {
  SC: [0x233f37, 1.00], PR: [0x465438, .52], MG: [0x436037, .86],
  RJ: [0x374c46, .97], SP: [0x525761, .81], NY: [0x495974, 1.06]
};

function panorama(urbano) {
  const tela = document.createElement('canvas');
  const w = tela.width = 2048, h = tela.height = 160;
  const ctx = tela.getContext('2d');
  let seed = 317;
  const sorte = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const tinta = brilho => { ctx.fillStyle = `rgb(${Math.floor(brilho)},0,0)`; };
  for (let plano = 0; plano < 2; plano++) {
    const luz = plano ? 52 : 143;
    if (urbano) {
      for (let x = 0; x < w;) {
        const largura = 6 + Math.floor(sorte() * 12);
        const topo = Math.floor(81 + 19 * plano - sorte() * 42 - 14 * Math.cos(x * .027));
        tinta(luz + sorte() * 32);
        ctx.fillRect(x, topo, largura, h - topo);
        if (sorte() < .35) ctx.fillRect(x + 2, topo - 3, largura - 4, 3);
        tinta(luz - 24);
        ctx.fillRect(x, topo, Math.floor(largura * .32), h - topo);
        ctx.fillStyle = 'rgb(78,200,0)';
        for (let y = topo + 3; y < 115; y += 4) {
          for (let j = x + 2; j < x + largura - 1; j += 3) {
            if (sorte() < .16) ctx.fillRect(j, y, 2, 1);
          }
        }
        x += largura + Math.floor(sorte() * 3);
      }
    } else {
      for (let x = 0; x < w; x++) {
        const t = x * .013 + plano * 18;
        const y = 59 + 28 * plano + 17 * Math.sin(t) + 12 * Math.sin(2.41 * t)
          + 4 * Math.sin(6.2 * t) + 1.6 * Math.sin(18 * t);
        tinta(luz + 16 * Math.sin(t * 3.5));
        ctx.fillRect(x, y, 1, h - y);
        if (x % 3 === 0) {
          tinta(luz + 35 * sorte());
          ctx.beginPath();
          ctx.arc(x, y + 1, 2 + sorte() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  return new T.CanvasTexture(tela);
}

export function criarHorizonte(cena) {
  // Uma faixa curva, atrás até dos trechos do Ultra. O céu não grava
  // profundidade, então a faixa pode ser composta antes dos efeitos da pista.
  const faixa = new T.PlaneGeometry(1, 1, 64, 1);
  const {position, uv} = faixa.attributes;
  for (let i = 0; i < position.count; i++) {
    const angulo = (uv.getX(i) - .5) * 3.6;
    position.setXYZ(i, 715 * Math.sin(angulo), 715 * (uv.getY(i) * .24 - .072), -715 * Math.cos(angulo));
  }
  const u = {
    mata: {value: panorama(false)}, cidade: {value: panorama(true)},
    ambiente: {value: cena.fog.color}, tom: {value: new T.Color()},
    urbano: {value: 0}, litoral: {value: 0}, noite: {value: 0}, altura: {value: 1}
  };
  const material = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 mapa;
      uniform float altura;
      void main() {
        mapa = uv;
        vec3 p = position;
        p.y *= altura;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying vec2 mapa;
      uniform sampler2D mata, cidade;
      uniform vec3 ambiente, tom;
      uniform float urbano, litoral, noite;
      void main() {
        float x = mapa.x - .5;
        vec4 perfil = mix(texture2D(mata, mapa), texture2D(cidade, mapa), urbano);
        float peso = smoothstep(.01, .24, mapa.y) * (1. - smoothstep(.42, .5, abs(x)));
        peso *= 1. - litoral * smoothstep(-.055, .012, x);
        peso *= .54 + .46 * smoothstep(.015, .10, abs(x));
        vec3 cor = mix(tom, ambiente, .20 + .59 * perfil.r + .08 * urbano);
        cor *= 1. - .69 * noite;
        cor += perfil.g * vec3(1., .68, .26) * (.09 + noite);
        gl_FragColor = vec4(cor, perfil.a * peso);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const fundo = new T.Mesh(faixa, material);
  fundo.renderOrder = -100;
  fundo.frustumCulled = false;
  fundo.visible = false;
  cena.add(fundo);
  const alvo = new T.Color();
  return (uf, s, dt, noite = 0) => {
    const tema = temas[uf];
    if (!tema) { fundo.visible = false; return; }
    const peso = fundo.visible && dt > 0 ? 1 - Math.exp(-1.35 * dt) : 1;
    fundo.visible = true;
    u.tom.value.lerp(alvo.setHex(tema[0]), peso);
    u.altura.value = T.MathUtils.lerp(u.altura.value, tema[1], peso);
    u.urbano.value = T.MathUtils.lerp(u.urbano.value, uf === 'SP' || uf === 'NY' ? 1 : 0, peso);
    u.litoral.value = T.MathUtils.lerp(u.litoral.value, uf === 'RJ' ? 1 : 0, peso);
    u.noite.value = noite;
    // Responde à tangente da estrada mais que o céu distante, sem saltos
    // quando um trecho é reciclado ou o nível muda.
    const rumo = (cena.userData.curvas ?? 1) * (15 / 83 * Math.cos(s / 83 - .85) + 6 / 51 * Math.cos(s / 51 + 2.9));
    fundo.rotation.y = dt > 0 ? T.MathUtils.damp(fundo.rotation.y, .83 * rumo, 5, dt) : .83 * rumo;
  };
}
