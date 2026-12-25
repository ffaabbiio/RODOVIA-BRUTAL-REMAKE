import {alcance, cobertura, aplicarDither} from './transicao.js';
import * as T from 'three';
import { nivel } from './qualidade.js';
import { obterFachadaSP } from './texturasCenario.js';
import { folhagem, texturaVegetacao, tomFolha } from './serraSC.js';
import { alturaSolo } from './estados.js';

// Sete lâminas por touceira, com raízes escuras e pontas mais claras.
function capim() {
  const pos = [], cores = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a);
    const raio = .16 + .046 * i;
    pos.push(.075*x-.052*z, 0, .075*z+.052*x,
             .075*x+.052*z, 0, .075*z-.052*x,
             raio*x, 1-.074*i, raio*z);
    cores.push(.052,.089,.031, .052,.089,.031, .38,.49,.122);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(cores,3));
  g.computeVertexNormals();
  return g;
}

export function criarEntorno(cena, margem) {
  const escuro = { value: 0 };
  function lote(g, m, n) {
    const mesh = new T.InstancedMesh(g, m, n);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.entrada = aplicarDither(mesh);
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
  function vegetacao(nome) {
    const m = folhagem(texturaVegetacao(nome));
    return lote(m.geometry, m.material, 96);
  }
  const arvores = vegetacao('copa'), bosque = vegetacao('bosque');
  const arbustos = vegetacao('arbusto');
  const mato = lote(capim(), new T.MeshLambertMaterial({
    vertexColors: true, side: T.DoubleSide
  }), 432);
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

  const todos = [predios, torres, arvores, bosque, arbustos, mato, halos, balizas];
  const coresTorre = [0xcfd2cc, 0xa8b2ba, 0x7ca2bc, 0x8fb0c4];
  const coresTorreNY = [0x9aa8b8, 0xb2bcc6, 0x7c93a8, 0xc7c2ba];
  let entradaEntorno = 1;
  const o = new T.Object3D(), corAux = new T.Color();
  function colocar(l, x, y, z, w, h, d, a = 0, cor = null) {
    if (l.count >= l.instanceMatrix.count) return;
    const idx = l.count++;
    const perto = l === mato || l === arbustos;
    l.entrada.setX(idx, perto ? 1 - T.MathUtils.smoothstep(-z, 70, 112) : entradaEntorno);
    o.position.set(x, y, z);
    o.rotation.set(0, a, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    l.setMatrixAt(idx, o.matrix);
    if (cor !== null) l.setColorAt(idx, cor.isColor ? cor : corAux.setHex(cor));
  }

  return (s, trechos, noite, abertura, uf) => {
    escuro.value = uf === 'NY' ? Math.max(noite, 0.35) : noite;
    for (const m of todos) m.count = 0;
    const alcanceZ = -alcance();
    for (let i = 0; i < trechos.length; i++) {
      const { x, y, z } = trechos[i].position;
      if (z > 12 || z < alcanceZ) continue;
      entradaEntorno = cobertura(-z);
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
        } else if (uf === 'NY') {
          const px = x + l * (40 + 16 * r);
          const h = 24 + 58 * r;
          const w = 11 + 7 * r2;
          colocar(predios, px, y + h * 0.5 - 2, z, w, h + 4, 11 + 5 * r);
          if (trecho % 2 === 0) {
            const tx = x + l * (60 + 24 * r2);
            const th = 34 + 66 * r2;
            const corNY = coresTorreNY[(Math.abs(trecho) + (l > 0 ? 1 : 0)) % coresTorreNY.length];
            colocar(torres, tx, y + th * 0.5 - 3, z + 3, 12 + 6 * r, th, 12, 0, corNY);
            colocar(torres, tx, y + th + 4, z + 3, 0.55, 10, 0.55, 0, 0x8a95a0);
            colocar(balizas, tx, y + th + 9, z + 3, 0.9, 0.55, 0.9);
          }
        } else if (abertura && l === -1 && Math.sin(trecho * 0.19 + l) > 0.08) {
          const h = 8 + 20 * r;
          colocar(predios, x + l * (42 + r * 21), y + h * 0.5 - 5, z, 8 + r * 12, h + 8, 10);
        }
        if (!trechos[i].visible || abertura) continue;
        if (noite > 0.01 && (i % 12 + (l === 1 ? 1 : 0)) % 3 === 0) {
          colocar(halos, x + l * (margem - 0.9), y + 7.28, z + 0.22, 1, 1, 1);
        }
        const pasto = uf === 'MG';
        if (pasto || uf === 'SP') {
          if (!pasto || (trecho + (l > 0 ? 1 : 0)) % 2 === 0) {
            const h = pasto ? 8 + 7*r : 6.8 + 5*r;
            const w = h * (.82 + .36*r2);
            const dist = pasto ? 20+r*9 : 14.2+r*4.5;
            colocar(r2 > .6 ? arvores : bosque, x+l*dist,
              y+alturaSolo(uf,trecho*12,l,dist)-.22, z, w,h,w, -l*(.21+.39*r), tomFolha(trecho+l));
          }
          if (z > -118 && r > .22) {
            const h = 1.4 + 1.5*r2;
            colocar(arbustos, x+l*(margem+2.7+r), y-.19, z, h*1.6,h,h, -l*.47, tomFolha(trecho-l));
          }
        }
        if (z > -118 && (pasto || uf === 'SP' || uf === 'PR')) {
          for (let j = 0; j < 6 + 4*nivel; j++) {
            const v = Math.sin(j*61 + trecho*37 + l*13);
            const w = .78 + .32*r2;
            colocar(mato, x+l*(margem+1.85+v*.84), y-.13, z+5.6*Math.cos(j*29+trecho),
              w,.53+v*.21,w,v*3, tomFolha(trecho+j));
          }
        }
      }
    }
    entradaEntorno = 1;
    for (const m of todos) {
      m.visible = m.count > 0;
      if (m.visible) {
        m.instanceMatrix.needsUpdate = m.entrada.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  };
}
