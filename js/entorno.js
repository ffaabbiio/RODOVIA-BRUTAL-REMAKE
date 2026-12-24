import * as T from 'three';
import { nivel } from './qualidade.js';
import { obterFachadaSP, obterSpriteVegetacao } from './texturasCenario.js';

export function criarEntorno(cena, margem) {
  const escuro = { value: 0 };
  function lote(g, m, n) {
    const mesh = new T.InstancedMesh(g, m, n);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    cena.add(mesh);
    return mesh;
  }

  const fachPBR = obterFachadaSP(1, 2);
  const vidros = new T.MeshStandardMaterial({
    map: fachPBR.map,
    roughnessMap: fachPBR.roughnessMap,
    bumpMap: fachPBR.bumpMap,
    bumpScale: 0.16,
    color: 0xe6ebee,
    metalness: 0.42,
    roughness: 0.55
  });
  vidros.onBeforeCompile = s => {
    s.uniforms.escuro = escuro;
    s.fragmentShader = 'uniform float escuro;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `
       vec2 j=vUv*vec2(10.,22.);
       vec2 p=fract(j);
       float acesa=step(.58,fract(953.54*sin(dot(floor(j),vec2(41.5,79.14)))));
       if(p.x<.76&&p.y<.6){
          totalEmissiveRadiance+=vec3(1.,.72,.36)*acesa*escuro*1.65+vec3(.028,.048,.068)*(1.-escuro);
       }
    `);
  };
  vidros.defines = { USE_UV: '' };

  const predios = lote(new T.BoxGeometry(), vidros, 96);
  const torres = lote(new T.BoxGeometry(), new T.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.48,
    roughness: 0.38,
    bumpMap: fachPBR.bumpMap,
    bumpScale: 0.08
  }), 96);
  const arvores = lote(new T.PlaneGeometry(), new T.MeshStandardMaterial({
    map: obterSpriteVegetacao('copaMG'),
    alphaTest: 0.42,
    side: T.DoubleSide,
    roughness: 0.86,
    metalness: 0
  }), 280);
  const mato = lote(new T.ConeGeometry(0.14, 1, 5), new T.MeshStandardMaterial({
    color: 0x698234,
    roughness: 0.92,
    metalness: 0
  }), 1300);
  const halos = lote(new T.PlaneGeometry(4, 4), new T.ShaderMaterial({
    uniforms: { escuro },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float escuro;void main(){
      gl_FragColor=vec4(1.,.68,.31,escuro*pow(max(0.,1.-length(p)*2.),4.));}`
  }), 64);
  const balizas = lote(new T.BoxGeometry(), new T.MeshBasicMaterial({
    color: new T.Color(4.5, 0.14, 0.04)
  }), 180);

  const todos = [predios, torres, arvores, mato, halos, balizas];
  const coresTorre = [0xcfd2cc, 0xa8b2ba, 0x7ca2bc, 0x8fb0c4];
  const o = new T.Object3D(), corAux = new T.Color();
  function colocar(l, x, y, z, w, h, d, a = 0, cor = null) {
    if (l.count >= l.instanceMatrix.count) return;
    const idx = l.count++;
    o.position.set(x, y, z);
    o.rotation.set(0, 0, a);
    o.scale.set(w, h, d);
    o.updateMatrix();
    l.setMatrixAt(idx, o.matrix);
    if (cor !== null) l.setColorAt(idx, corAux.setHex(cor));
  }

  return (s, trechos, noite, abertura, uf) => {
    escuro.value = noite;
    for (const m of todos) m.count = 0;
    const alcanceZ = -[175, 225, 270, 310][nivel];
    for (let i = 0; i < trechos.length; i++) {
      const { x, y, z } = trechos[i].position;
      if (z > 12 || z < alcanceZ) continue;
      const trecho = Math.round((s - z) / 12);
      for (const l of [-1, 1]) {
        const r = Math.abs(Math.sin(trecho * 127.1 + l * 67.3));
        const r2 = Math.abs(Math.cos(trecho * 43.7 + l * 29.1));
        if (uf === 'SP') {
          const px = x + l * (35 + 15 * r);
          const h = 18 + 56 * r;
          const w = 10 + 7 * r2;
          colocar(predios, px, y + h * 0.5 - 2, z, w, h + 5, 10 + 5 * r);
          if (trecho % 2 === 0) {
            const tx = x + l * (54 + 24 * r2);
            const th = 28 + 64 * r2;
            const corT = coresTorre[(Math.abs(trecho) + (l > 0 ? 1 : 0)) % coresTorre.length];
            colocar(torres, tx, y + th * 0.5 - 3, z + 3, 12 + 6 * r, th, 11, 0, corT);
            // Antena/topo urbano e baliza aeronáutica
            colocar(torres, tx, y + th + 3.5, z + 3, 0.5, 9, 0.5, 0, 0x6b747d);
            colocar(balizas, tx, y + th + 8, z + 3, 0.9, 0.55, 0.9);
          }
          if (trecho % 4 === 1) {
            colocar(balizas, px - l * (w * 0.5 + 0.15), y + h + 1.5, z, 0.45, 0.45, 0.45);
          }
        } else if (abertura && l === -1 && Math.sin(trecho * 0.19 + l) > 0.08) {
          const h = 8 + 20 * r;
          colocar(predios, x + l * (42 + r * 21), y + h * 0.5 - 5, z, 8 + r * 12, h + 8, 10);
        }
        if (!trechos[i].visible || abertura) continue;
        if (noite > 0.01 && (i % 12 + (l === 1 ? 1 : 0)) % 3 === 0) {
          colocar(halos, x + l * (margem - 0.9), y + 7.28, z + 0.22, 1, 1, 1);
        }
        if (uf === 'MG') {
          const h = 6 + 7 * r;
          if ((trecho + (l > 0 ? 1 : 0)) % 2 === 0) {
            colocar(arvores, x + l * (20 + r * 9), y + h * 0.45, z, h, h, 1);
          }
          if (z > -84) {
            for (let k = 0; k < 2; k++) {
              const a = 2.0 + Math.sin(k * 2 + trecho);
              colocar(arvores, x + l * (margem + 2.8 + k * 0.8), y + a * 0.42, z + 5 * k - 3, a * 1.3, a, 1);
            }
            for (let j = 0; j < 6 + 4 * nivel; j++) {
              const v = Math.sin(j * 74 + trecho * 51);
              colocar(mato, x + l * (margem + 1.2 + v * 0.53), y + 0.11, z + 5.9 * Math.cos(j * 32 + trecho), 1, 0.41 + v * 0.18, 1, v * 0.65);
            }
          }
        } else if (uf === 'SP') {
          const h = 5.5 + 4.5 * r;
          colocar(arvores, x + l * (14.2 + r * 4.5), y + h * 0.44, z, h * 1.15, h, 1);
          if (z > -90) {
            for (let j = 0; j < 5 + 3 * nivel; j++) {
              const v = Math.sin(j * 61 + trecho * 37 + l * 13);
              colocar(mato, x + l * (margem + 2.3 + v * 0.9), y + 0.14, z + 5.6 * Math.cos(j * 29 + trecho), 1.15, 0.52 + v * 0.22, 1.15, v * 0.5);
            }
          }
        }
      }
    }
    for (const m of todos) {
      m.visible = m.count > 0;
      if (m.visible) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  };
}
