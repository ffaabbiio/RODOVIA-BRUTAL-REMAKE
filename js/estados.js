import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {alcance, cobertura, aplicarDither, prepararGrupo, suavizarBorda} from './transicao.js';
import {criarHorizonte} from './horizonte.js';
import {instalarMD500} from './md500.js';
import { criarCarro, taxiEstacionado } from "./carros.js";
import { primeiraHavan, intervaloHavan, criarSerra, folhagem, tomFolha } from './serraSC.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { formas, sombra } from './formas.js';
import { nivel } from './qualidade.js';
import {
  obterReboco,
  obterTelha,
  obterMadeira,
  obterConcreto,
  obterFachadaSP,
  obterTijoloFavela,
  obterRocha,
  obterPasto,
  obterAreia,
  obterOceano,
  obterVidroJardim,
  obterNeve,
  obterTijoloNY,
  obterPedestalHavan,
  obterSpriteVegetacao,
  criarTexturaPortico,
  criarTexturaPlaca,
  criarTexturaHavan
} from './texturasCenario.js';

const { smoothstep } = T.MathUtils;
const branco = 0xf0ece2, madeiraCor = 0x623a26, barro = 0xa84c2c, verde = 0x2a6c40;

function pbr(conjunto, opts = {}) {
  return new T.MeshStandardMaterial({
    map: conjunto.map,
    roughnessMap: conjunto.roughnessMap,
    bumpMap: conjunto.bumpMap,
    bumpScale: opts.bumpScale ?? 0.18,
    roughness: opts.roughness ?? 0.85,
    metalness: opts.metalness ?? 0.0,
    color: opts.color ?? 0xffffff,
    vertexColors: opts.vertexColors ?? false,
    side: opts.side ?? T.FrontSide,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    emissiveMap: opts.emissiveMap ?? null
  });
}

function placaSimples(textura, w, h) {
  return new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshStandardMaterial({
      map: textura,
      roughness: 0.55,
      metalness: 0.12
    })
  );
}

// Colunas, frisos e vigas estáticos compartilham uma chamada por material.
// Agrupa só os filhos diretos, mantendo a estátua e suas transformações intactas.
function unirPartes(raiz) {
  const grupos = new Map();
  for (const parte of raiz.children) {
    if (!parte.isMesh || parte.children.length || Array.isArray(parte.material)) continue;
    const mat = parte.material;
    if (!grupos.has(mat)) grupos.set(mat, []);
    grupos.get(mat).push(parte);
  }
  for (const [mat, partes] of grupos) {
    if (partes.length < 2) continue;
    const geometrias = partes.map(p => {
      p.updateMatrix();
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      return g.applyMatrix4(p.matrix);
    });
    const lote = new T.Mesh(mergeGeometries(geometrias), mat);
    lote.receiveShadow = partes[0].receiveShadow;
    lote.castShadow = partes[0].castShadow;
    raiz.remove(...partes);
    raiz.add(lote);
  }
}

// Estrutura metálica de pórtico rodoviário reaproveitada por estado
function criarPortico(textura, corFundo) {
  const g = new T.Group();
  const metalMat = new T.MeshStandardMaterial({ color: 0x767f86, metalness: 0.62, roughness: 0.38 });
  const pilarGeo = new T.CylinderGeometry(0.24, 0.28, 8.8, 8);
  const vigaGeo = new T.BoxGeometry(22.6, 0.34, 0.34);
  for (const s of [-1, 1]) {
    const p = new T.Mesh(pilarGeo, metalMat);
    p.position.set(s * 11.2, 4.4, 0);
    g.add(p);
  }
  const vigaSup = new T.Mesh(vigaGeo, metalMat);
  vigaSup.position.set(0, 8.6, 0);
  const vigaInf = new T.Mesh(vigaGeo, metalMat);
  vigaInf.position.set(0, 6.2, 0);
  g.add(vigaSup, vigaInf);
  for (let x = -10; x <= 10; x += 2.5) {
    const diag = new T.Mesh(new T.BoxGeometry(0.14, 2.45, 0.14), metalMat);
    diag.position.set(x, 7.4, 0);
    diag.rotation.z = x % 5 === 0 ? 0.55 : -0.55;
    g.add(diag);
  }
  const placa = new T.Mesh(
    new T.BoxGeometry(10.6, 3.2, 0.22),
    [
      new T.MeshStandardMaterial({ color: corFundo, roughness: 0.6 }),
      new T.MeshStandardMaterial({ color: corFundo, roughness: 0.6 }),
      new T.MeshStandardMaterial({ color: corFundo, roughness: 0.6 }),
      new T.MeshStandardMaterial({ color: corFundo, roughness: 0.6 }),
      new T.MeshStandardMaterial({ map: textura, roughness: 0.45, metalness: 0.1 }),
      new T.MeshStandardMaterial({ color: corFundo, roughness: 0.6 })
    ]
  );
  placa.position.set(0, 7.4, 0.2);
  g.add(placa);
  unirPartes(g);
  g.visible = false;
  return g;
}

// Fachada neoclássica da loja Havan + pedestal rusticado + Estatua.glb para SC (fiel a SC.jpeg e SC Havan.jpg)
function palacioSC(matReboco, matConcreto) {
  const g = new T.Group();
  const rebocoMapa = obterReboco(3, 1);
  const marfim = new T.MeshStandardMaterial({
    map: rebocoMapa.map,
    roughnessMap: rebocoMapa.roughnessMap,
    bumpMap: rebocoMapa.bumpMap,
    bumpScale: 0.11,
    color: 0xf7f6f2,
    roughness: 0.72
  });
  const marfimSombra = new T.MeshStandardMaterial({
    map: rebocoMapa.map,
    roughnessMap: rebocoMapa.roughnessMap,
    color: 0xe6e4dd,
    roughness: 0.78
  });
  const vidroEscuro = new T.MeshPhysicalMaterial({
    color: 0x426077,
    metalness: 0.38,
    roughness: 0.14,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14
  });
  const caixilhoMat = new T.MeshStandardMaterial({
    color: 0xb9c4ce,
    metalness: 0.45,
    roughness: 0.42
  });
  const telhadoMat = new T.MeshStandardMaterial({
    color: 0x565c64,
    roughness: 0.84,
    metalness: 0.12
  });
  const pedestalMat = pbr(obterPedestalHavan(2, 2), { roughness: 0.86, bumpScale: 0.22 });
  const pedestalEscuro = pbr(obterPedestalHavan(1, 1), { color: 0xd8c3ab, roughness: 0.88, bumpScale: 0.18 });

  // Base de calçada e pátio frontal
  const base = new T.Mesh(new T.BoxGeometry(44, 2.5, 31), matConcreto);
  base.position.set(0, -1.25, 2.0);
  g.add(base);

  // Corpo principal recuado com frisos horizontais neoclássicos
  const corpo = new T.Mesh(new T.BoxGeometry(41.6, 9.2, 13.5), marfim);
  corpo.position.set(0, 4.6, -6.2);
  g.add(corpo);

  // Telhado de duas águas escuro contido estritamente atrás da platibanda (x ∈ [-19.4, 19.4], z ∈ [-12.3, -0.3])
  for (const [tz, inc] of [[-3.35, 0.34], [-9.15, -0.34]]) {
    const aba = new T.Mesh(new T.BoxGeometry(38.8, 0.26, 6.3), telhadoMat);
    aba.position.set(0, 10.65, tz);
    aba.rotation.x = inc;
    g.add(aba);
  }

  // Grandes vitrines escuras espelhadas com montantes metálicos e luzes internas sutis
  const vitrine = new T.Mesh(new T.BoxGeometry(39.4, 5.8, 0.24), vidroEscuro);
  vitrine.position.set(0, 2.95, 0.45);
  g.add(vitrine);
  const caixilhos = formas();
  for (let x = -19.2; x <= 19.2; x += 3.2) {
    caixilhos.caixa(0x252d36, x, 2.95, 0.66, 0.14, 5.85, 0.12);
  }
  for (const y of [0.12, 3.85, 5.82]) {
    caixilhos.caixa(0x252d36, 0, y, 0.6, 39.5, 0.14, 0.12);
  }
  // Portal central de entrada automática
  caixilhos.caixa(0x1b222a, 0, 2.1, 0.68, 5.2, 4.2, 0.18);
  // Marquise, portas duplas e almofadas em relevo acima das vitrines.
  const relevos = formas();
  for (const x of [-17,-13.6,-10.2,-6.8,-3.4,0,3.4,6.8,10.2,13.6,17]) {
    relevos.caixa(0xb7b4a9,x,7.2,.59,3.24,2.14,.15);
    relevos.caixa(0xf8f5ed,x,7.2,.69,3.02,1.91,.13);
    caixilhos.caixa(0xffffff,x,2.9,.61,.052,5.5,.11);
  }
  for(const x of [-1.24,1.24]){
    relevos.caixa(0x26465c,x,1.83,.81,2.35,3.48,.08);
    relevos.caixa(0xecebea,x,1.55,.88,2.35,.085,.04);
  }
  relevos.caixa(0x153e73,0,3.99,1.85,7.1,.36,2.5);
  relevos.caixa(0xf4f4ed,0,4.2,1.85,7.25,.12,2.58);
  for(const y of [5.96,8.36]) relevos.caixa(0xfaf8ef,0,y,.68,41.8,.17,.54);
  for(let j=-18;j<=18;j++) relevos.caixa(0xf7f3ea,j*.43,9.52,4.47,.23,.25,.22);
  g.add(relevos.malha(new T.MeshStandardMaterial({vertexColors:true,roughness:.76})));
  g.add(caixilhos.malha(caixilhoMat));

  const luzInterna = formas();
  for (let x = -16; x <= 16; x += 4) {
    luzInterna.caixa(0xffe6aa, x, 4.95, 0.586, 2.1, 0.055, 0.08);
  }
  g.add(luzInterna.malha(new T.MeshBasicMaterial({ vertexColors: true })));

  // Colunata: pórtico central avançado com 4 colunas grossas + alas laterais com 4 colunas cada
  const colCentroGeo = new T.CylinderGeometry(0.46, 0.54, 8.35, 16);
  const colAlaGeo = new T.CylinderGeometry(0.38, 0.44, 8.35, 14);
  const baseCentroGeo = new T.BoxGeometry(1.32, 0.42, 1.32);
  const capCentroGeo = new T.BoxGeometry(1.36, 0.38, 1.36);
  const baseAlaGeo = new T.BoxGeometry(1.08, 0.38, 1.08);
  const capAlaGeo = new T.BoxGeometry(1.12, 0.34, 1.12);

  for (const x of [-6.3, -2.1, 2.1, 6.3]) {
    const z = 3.55;
    const col = new T.Mesh(colCentroGeo, marfim);
    col.position.set(x, 4.38, z);
    const b1 = new T.Mesh(baseCentroGeo, marfimSombra); b1.position.set(x, 0.21, z);
    const b2 = new T.Mesh(capCentroGeo, marfim); b2.position.set(x, 8.58, z);
    g.add(col, b1, b2);
  }
  for (const lado of [-1, 1]) {
    for (const ax of [10.2, 13.6, 17.0, 20.2]) {
      const x = lado * ax, z = 1.35;
      const col = new T.Mesh(colAlaGeo, marfim);
      col.position.set(x, 4.35, z);
      const b1 = new T.Mesh(baseAlaGeo, marfimSombra); b1.position.set(x, 0.19, z);
      const b2 = new T.Mesh(capAlaGeo, marfim); b2.position.set(x, 8.55, z);
      g.add(col, b1, b2);
    }
  }

  // Entablamento escalonado das alas laterais + pórtico central projetado
  const entabAla = new T.Mesh(new T.BoxGeometry(42.4, 0.92, 2.6), marfim);
  entabAla.position.set(0, 9.16, 0.65);
  const cornijaAla = new T.Mesh(new T.BoxGeometry(43.0, 0.34, 3.0), marfim);
  cornijaAla.position.set(0, 9.78, 0.78);
  const entabCentro = new T.Mesh(new T.BoxGeometry(15.6, 0.96, 3.8), marfim);
  entabCentro.position.set(0, 9.18, 2.55);
  const cornijaCentro = new T.Mesh(new T.BoxGeometry(16.6, 0.38, 4.2), marfim);
  cornijaCentro.position.set(0, 9.82, 2.72);
  g.add(entabAla, cornijaAla, entabCentro, cornijaCentro);

  // Frontão triangular clássico com moldura inclinada em relevo e letreiro (H) HAVAN
  const frontaoShape = new T.Shape();
  frontaoShape.moveTo(-8.3, 9.95);
  frontaoShape.lineTo(0, 14.45);
  frontaoShape.lineTo(8.3, 9.95);
  const frontao = new T.Mesh(new T.ExtrudeGeometry(frontaoShape, { depth: 1.15, bevelEnabled: false }), marfim);
  frontao.position.set(0, 0, 3.22);
  g.add(frontao);

  const angFrontao = Math.atan2(4.5, 8.3);
  const compRampa = Math.hypot(8.55, 4.62);
  for (const s of [-1, 1]) {
    const moldura = new T.Mesh(new T.BoxGeometry(compRampa, 0.42, 1.48), marfim);
    moldura.position.set(s * 4.18, 12.28, 3.92);
    moldura.rotation.z = -s * angFrontao;
    g.add(moldura);
  }

  const placaHavan = new T.Mesh(
    new T.PlaneGeometry(8.8, 4.1),
    new T.MeshStandardMaterial({
      map: criarTexturaHavan(),
      transparent: true,
      alphaTest: 0.16,
      roughness: 0.38,
      metalness: 0.15
    })
  );
  placaHavan.position.set(0, 11.72, 4.42);
  g.add(placaHavan);

  // Bandeirolas promocionais azuis na calçada da fachada
  const bandeirolas = formas();
  for (const bx of [-17.5, -11.2, 11.2, 17.5]) {
    bandeirolas.tubo(0xcfd5dc, [bx, 0, 4.1], [bx, 3.6, 4.1], 0.04, 0.03, 6);
    bandeirolas.caixa(0x184f91, bx + 0.28, 2.2, 4.1, 0.56, 2.4, 0.05);
  }
  g.add(bandeirolas.malha(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));

  // Mastro branco e Bandeira do Brasil acima do vértice do frontão
  const mastro = new T.Mesh(new T.CylinderGeometry(0.055, 0.08, 4.9, 8), marfim);
  mastro.position.set(0, 16.8, 3.75);
  const band = new T.Mesh(new T.BoxGeometry(3.0, 1.85, 0.06), new T.MeshStandardMaterial({ color: 0x11833f, roughness: 0.7 }));
  band.position.set(1.5, 18.2, 3.75);
  const losango = new T.Mesh(new T.BoxGeometry(1.18, 1.18, 0.08), new T.MeshStandardMaterial({ color: 0xffcd16, roughness: 0.65 }));
  losango.position.set(1.5, 18.2, 3.75);
  losango.rotation.z = Math.PI / 4;
  const globo = new T.Mesh(new T.SphereGeometry(0.42, 12, 10), new T.MeshStandardMaterial({ color: 0x173881, roughness: 0.5 }));
  globo.position.set(1.5, 18.2, 3.8);
  globo.scale.z = 0.2;
  g.add(mastro, band, losango, globo);

  // Pedestal escalonado em alvenaria ocre/terracota (fiel a SC Havan.jpg)
  const ex = -15.2, ez = 7.4;
  for (const [y, w, h, mat] of [
    [0.35, 6.4, 0.7, pedestalEscuro],
    [1.05, 5.7, 0.7, pedestalMat],
    [1.62, 5.2, 0.44, pedestalEscuro],
    [3.22, 4.4, 2.76, pedestalMat],
    [4.78, 4.95, 0.36, pedestalEscuro],
    [5.58, 4.25, 1.24, pedestalMat],
    [6.42, 5.45, 0.44, pedestalEscuro],
    [6.92, 4.75, 0.56, pedestalMat],
    [7.39, 3.95, 0.38, pedestalEscuro]
  ]) {
    const bloco = new T.Mesh(new T.BoxGeometry(w, h, w), mat);
    bloco.position.set(ex, y, ez);
    bloco.castShadow = bloco.receiveShadow = true;
    g.add(bloco);
  }
  // Três janelas retangulares escuras recuadas em cada face + mísulas sob a cornija
  const detalhesPed = formas();
  for (const rot of [0, 1, 2, 3]) {
    const dirX = rot === 1 ? 1 : rot === 3 ? -1 : 0;
    const dirZ = rot === 0 ? 1 : rot === 2 ? -1 : 0;
    for (const off of [-1.05, 0, 1.05]) {
      const wx = ex + dirX * 2.16 + (dirZ !== 0 ? off : 0);
      const wz = ez + dirZ * 2.16 + (dirX !== 0 ? off : 0);
      detalhesPed.caixa(0x1b2026, wx, 5.55, wz, dirZ !== 0 ? 0.56 : 0.16, 0.88, dirX !== 0 ? 0.56 : 0.16);
    }
    for (let m = -2; m <= 2; m++) {
      const mx = ex + dirX * 2.42 + (dirZ !== 0 ? m * 0.95 : 0);
      const mz = ez + dirZ * 2.42 + (dirX !== 0 ? m * 0.95 : 0);
      detalhesPed.caixa(0x9a6a3f, mx, 6.08, mz, dirZ !== 0 ? 0.34 : 0.42, 0.34, dirX !== 0 ? 0.34 : 0.42);
    }
  }
  g.add(detalhesPed.malha(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })));

  unirPartes(g);

  // Reserva leve temporária enquanto assets/estatua.glb é carregada
  const reserva = new T.Group();
  const cobreTemp = new T.MeshStandardMaterial({ color: 0x7fae9b, roughness: 0.58, metalness: 0.16 });
  const silhueta = new T.Mesh(new T.CylinderGeometry(0.85, 1.45, 9.2, 12), cobreTemp);
  silhueta.position.set(ex, 12.2, ez);
  reserva.add(silhueta);
  g.add(reserva);

  const chama = new T.Mesh(
    new T.ConeGeometry(0.32, 0.95, 8),
    new T.MeshBasicMaterial({ color: new T.Color(3.4, 1.85, 0.22) })
  );
  chama.position.set(ex - 0.95, 19.65, ez + 0.72);
  g.add(chama);

  new GLTFLoader().loadAsync(new URL('../assets/estatua.glb', import.meta.url).href).then(({ scene }) => {
    scene.updateMatrixWorld(true);
    const caixa = new T.Box3().setFromObject(scene);
    const tam = caixa.getSize(new T.Vector3());
    const centroEst = caixa.getCenter(new T.Vector3());
    const escala = 12.2 / Math.max(0.001, tam.y);

    const piv = new T.Group();
    piv.position.set(ex, 7.58, ez);
    piv.rotation.y = -Math.PI / 2;
    piv.scale.setScalar(escala);

    scene.position.set(-centroEst.x, -caixa.min.y, -centroEst.z);
    const tintaPatina = new T.Color(0xdcf0e5);
    scene.traverse(m => {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      if (m.material) {
        m.material.metalness = Math.min(m.material.metalness ?? 0.15, 0.16);
        m.material.roughness = Math.max(m.material.roughness ?? 0.58, 0.56);
        m.material.color.lerp(tintaPatina, 0.28);
        m.material.needsUpdate = true;
      }
    });
    piv.add(scene);
    g.add(piv);

    // Alinha a chama luminosa exatamente ao topo real da tocha carregada
    piv.updateMatrixWorld(true);
    const caixaFinal = new T.Box3().setFromObject(piv);
    const ossoTocha = scene.getObjectByName('Torch') || scene.getObjectByName('Torch_Liberty_MAT_0');
    if (ossoTocha) {
      const cTocha = new T.Box3().setFromObject(ossoTocha).getCenter(new T.Vector3());
      chama.position.set(cTocha.x, caixaFinal.max.y + 0.12, cTocha.z);
    } else {
      chama.position.y = caixaFinal.max.y + 0.12;
    }

    g.remove(reserva);
    g.dispatchEvent({type:'estatuaPronta'});
    silhueta.geometry.dispose();
    cobreTemp.dispose();
  }).catch(e => console.warn('Usando estátua reserva em SC', e));

  g.visible = false;
  return g;
}

// Conservatório de vidro — Jardim Botânico de Curitiba (PR)
function jardimBotanico(matReboco, matPasto) {
  const g = new T.Group();
  const vidro = new T.MeshPhysicalMaterial({
    ...obterVidroJardim(2, 1),
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12
  });
  const base = new T.Mesh(new T.BoxGeometry(30, 1.1, 14), matReboco);
  base.position.set(0, 0.55, 0);
  g.add(base);
  // Três cúpulas arqueadas
  for (const [cx, r, h] of [[-9.2, 4.4, 7.2], [0, 5.8, 10.6], [9.2, 4.4, 7.2]]) {
    const corpo = new T.Mesh(new T.CylinderGeometry(r, r, h * 0.65, 16, 1, false, 0, Math.PI), vidro);
    corpo.rotation.z = Math.PI / 2;
    corpo.rotation.y = Math.PI / 2;
    corpo.position.set(cx, 1.1, 0);
    const cupula = new T.Mesh(new T.SphereGeometry(r, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), vidro);
    cupula.scale.set(1, h / (r * 1.45), 0.92);
    cupula.position.set(cx, 1.1 + h * 0.42, 0);
    g.add(corpo, cupula);
  }
  // Canteiros geométricos floridos à frente
  const jardim = new T.Mesh(new T.BoxGeometry(32, 0.24, 10), matPasto);
  jardim.position.set(0, 0.12, 11.5);
  g.add(jardim);
  const coresFlor = [0xd6485a, 0xe8b93a, 0xf2eef0, 0x9c488f];
  for (let i = 0; i < 4; i++) {
    const f = new T.Mesh(
      new T.BoxGeometry(6.0, 0.3, 6.2),
      new T.MeshStandardMaterial({ color: coresFlor[i], roughness: 0.92 })
    );
    f.position.set(-10.5 + i * 7, 0.18, 11.5);
    g.add(f);
  }
  g.visible = false;
  return g;
}

// Igreja Barroca mineira de duas torres (Ouro Preto)
function igrejaBarroca(matReboco, matTelha, matMadeira) {
  const g = new T.Group();
  const nave = new T.Mesh(new T.BoxGeometry(10, 7.2, 13), matReboco);
  nave.position.set(0, 3.6, 0);
  g.add(nave);
  const telhado = new T.Mesh(new T.ConeGeometry(8.5, 3.6, 4), matTelha);
  telhado.position.set(0, 8.9, -0.5);
  telhado.rotation.y = Math.PI / 4;
  telhado.scale.set(0.95, 1, 1.25);
  g.add(telhado);
  for (const s of [-1, 1]) {
    const torre = new T.Mesh(new T.BoxGeometry(3.2, 12.2, 3.2), matReboco);
    torre.position.set(s * 4.4, 6.1, 5.4);
    const cupula = new T.Mesh(new T.SphereGeometry(1.7, 10, 8), matTelha);
    cupula.scale.y = 1.45;
    cupula.position.set(s * 4.4, 12.8, 5.4);
    const cruzV = new T.Mesh(new T.BoxGeometry(0.18, 1.8, 0.18), matMadeira);
    cruzV.position.set(s * 4.4, 15.6, 5.4);
    const cruzH = new T.Mesh(new T.BoxGeometry(1.0, 0.18, 0.18), matMadeira);
    cruzH.position.set(s * 4.4, 15.9, 5.4);
    g.add(torre, cupula, cruzV, cruzH);
  }
  const porta = new T.Mesh(new T.BoxGeometry(2.6, 3.8, 0.25), matMadeira);
  porta.position.set(0, 1.9, 6.55);
  const oculo = new T.Mesh(new T.CylinderGeometry(1.05, 1.05, 0.25, 14), new T.MeshStandardMaterial({ color: 0x3b4e68, roughness: 0.4 }));
  oculo.rotation.x = Math.PI / 2;
  oculo.position.set(0, 5.4, 6.55);
  g.add(porta, oculo);
  g.visible = false;
  return g;
}

// Capela mineira simples branca (lado direito em MG.jpeg)
function capelaSimples(matReboco, matTelha, matMadeira) {
  const g = new T.Group();
  const corpo = new T.Mesh(new T.BoxGeometry(5.6, 5.0, 8.8), matReboco);
  corpo.position.set(0, 2.5, 0);
  const torre = new T.Mesh(new T.BoxGeometry(2.5, 8.4, 2.5), matReboco);
  torre.position.set(0, 4.2, 3.6);
  const topo = new T.Mesh(new T.ConeGeometry(2.05, 2.2, 4), matTelha);
  topo.rotation.y = Math.PI / 4;
  topo.position.set(0, 9.5, 3.6);
  const porta = new T.Mesh(new T.BoxGeometry(1.5, 2.7, 0.22), matMadeira);
  porta.position.set(0, 1.35, 4.45);
  const cruz = new T.Mesh(new T.BoxGeometry(0.18, 1.6, 0.18), matMadeira);
  cruz.position.set(0, 11.1, 3.6);
  const braco = new T.Mesh(new T.BoxGeometry(0.95, 0.18, 0.18), matMadeira);
  braco.position.set(0, 11.4, 3.6);
  for (const s of [-1, 1]) {
    const tel = new T.Mesh(new T.BoxGeometry(3.4, 0.28, 9.2), matTelha);
    tel.position.set(s * 1.45, 5.15, 0);
    tel.rotation.z = -s * 0.42;
    g.add(tel);
  }
  g.add(corpo, torre, topo, porta, cruz, braco);
  g.visible = false;
  return g;
}

// Um único piso no referencial da loja. Cada carro tem as rodas no nível das vagas.
function estacionamento() {
  const f=formas(), carros=[];
  const cores=[0xf2f1e9,0x375574,0x969da3,0x981f22,0x222933,0xe0e3e7,0x557374];
  f.caixa(0x545961,0,.035,11.25,43,.07,12.1);
  for(const x of [-1.5,1.5]) f.caixa(0xffda62,x,.086,11.25,.09,.012,12);
  for(let i=0;i<10;i++) f.caixa(0xe5e1d6,0,.086,5.9+i*1.15,2.6,.012,.5);
  for(const lado of [-1,1]) for(let j=0;j<(lado<0?3:6);j++){
    const x=lado*(3.65+j*3.12);
    for(const fila of [0,1]){
      const z=fila?14.75:7.65;
      f.caixa(0xecead8,x+lado*1.56,.083,z,.093,.014,4.68);
      if((j+fila*3+(lado<0?2:0))%5===1)continue;
      const k=carros.length;
      const geo=criarCarro(cores[(j*3+fila+2*lado+7)%7],k,null,true);
      geo.rotateY(k%3===0?Math.PI:0).translate(x,.08,z);
      carros.push(geo);
      f.caixa(0x282a2d,x,.082,z,2.1,.012,4.28);
    }
  }
  const patio=f.malha(new T.MeshStandardMaterial({vertexColors:true,roughness:.93}));
  patio.add(new T.Mesh(mergeGeometries(carros),new T.MeshStandardMaterial({
    vertexColors:true,metalness:.29,roughness:.34
  })));
  return patio;
}

// ---------- Terreno lateral contínuo (fora da pista e do guardrail) ----------
const DIST_TERRENO = [11.7, 14.5, 19, 26, 35, 47, 63, 83, 107, 135];
const LINHAS_TERRENO = 120;
const PRAIA_COLS = [11.7, 15.0, 20.0, 25.5, 31.0];
const PRAIA_ALTS = [-0.11, -0.65, -1.25, -1.65, -2.05];
const MAR_COLS = [23.5, 42, 78, 130, 205];

export function alturaSolo(uf, m, lado, x) {
  const t = smoothstep(x, 12.2, 42);
  const longe = smoothstep(x, 42, 120);
  if (uf === 'MG') {
    return -0.11 + t * (6.5 + 3.8 * Math.sin(m * 0.036 + lado * 1.4)) +
      longe * (24 + 14 * Math.sin(m * 0.022 + lado) + 7 * Math.cos(m * 0.055));
  }
  if (uf === 'PR') {
    return -0.11 + t * (5.2 + 2.8 * Math.sin(m * 0.04 + lado)) +
      longe * (18 + 10 * Math.sin(m * 0.028 + lado * 2) + 5 * Math.cos(m * 0.07));
  }
  if (uf === 'RJ') {
    if (lado > 0) return -4.2; // espaço livre para praia e oceano dinâmicos
    return -0.11 + t * (16 + 5 * Math.sin(m * 0.05)) + longe * (28 + 11 * Math.cos(m * 0.03));
  }
  if (uf === 'SP') {
    return -0.11 + smoothstep(x, 12.2, 28) * 1.15 + 0.35 * Math.sin(m * 0.045 + lado) * smoothstep(x, 14, 32);
  }
  if (uf === 'NY') {
    if (lado < 0) return -0.11 + smoothstep(x, 12.2, 34) * 1.05 + 0.25 * Math.sin(m * 0.05) * smoothstep(x, 14, 34);
    return -0.11 + smoothstep(x, 12.2, 20) * 0.14;
  }
  return -0.11;
}

function criarFaixaDinamica(cols, mat) {
  const tam = LINHAS_TERRENO * cols;
  const g = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(tam * 3), 3).setUsage(T.DynamicDrawUsage);
  const uv = new T.BufferAttribute(new Float32Array(tam * 2), 2).setUsage(T.DynamicDrawUsage);
  const idx = [];
  for (let i = 1; i < LINHAS_TERRENO; i++) for (let j = 1; j < cols; j++) {
    const k = i * cols + j;
    idx.push(k - 1, k, k - cols, k - 1, k - cols, k - cols - 1);
  }
  g.setIndex(idx);
  g.setAttribute('position', xyz);
  g.setAttribute('uv', uv);
  const malha = new T.Mesh(g, mat);
  malha.receiveShadow = true;
  malha.frustumCulled = false;
  malha.visible = false;
  return { malha, g, xyz, uv };
}

function criarFaixaTerreno(cena) {
  const cols = DIST_TERRENO.length;
  const tam = 2 * LINHAS_TERRENO * cols;
  const g = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(tam * 3), 3).setUsage(T.DynamicDrawUsage);
  const uv = new T.BufferAttribute(new Float32Array(tam * 2), 2).setUsage(T.DynamicDrawUsage);
  const cor = new T.BufferAttribute(new Float32Array(tam * 3), 3).setUsage(T.DynamicDrawUsage);
  const idx = [];
  for (let l = 0; l < 2; l++) for (let i = 1; i < LINHAS_TERRENO; i++) for (let j = 1; j < cols; j++) {
    const k = (l * LINHAS_TERRENO + i) * cols + j;
    idx.push(k - 1, k, k - cols, k - 1, k - cols, k - cols - 1);
  }
  g.setIndex(idx);
  g.setAttribute('position', xyz);
  g.setAttribute('uv', uv);
  g.setAttribute('color', cor);

  const pastoPBR = obterPasto(1, 1);
  const nevePBR = obterNeve(1, 1);
  const areiaPBR = obterAreia(1, 1);
  const oceanoPBR = obterOceano(1, 1);

  const mat = new T.MeshStandardMaterial({
    map: pastoPBR.map,
    roughnessMap: pastoPBR.roughnessMap,
    bumpMap: pastoPBR.bumpMap,
    bumpScale: 0.28,
    roughness: 0.92,
    metalness: 0,
    vertexColors: true,
    side: T.DoubleSide
  });
  const malha = new T.Mesh(g, mat);
  malha.receiveShadow = true;
  malha.frustumCulled = false;
  malha.visible = false;
  cena.add(malha);

  // Praia e oceano dinâmicos que acompanham curvas e relevo no RJ
  const marMat = new T.MeshPhysicalMaterial({
    ...oceanoPBR,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    bumpScale: 0.18,
    side: T.DoubleSide
  });
  const praiaMat = pbr(areiaPBR, { roughness: 0.95, bumpScale: 0.12, side: T.DoubleSide });
  const praia = criarFaixaDinamica(PRAIA_COLS.length, praiaMat);
  const mar = criarFaixaDinamica(MAR_COLS.length, marMat);
  for (const m of [mat, praiaMat, marMat]) suavizarBorda(m);
  cena.add(praia.malha, mar.malha);

  let ufAnterior = null, inicioAnterior = Infinity;
  const relevo = new Float32Array(tam);

  return (uf, s, dt, centro, altura) => {
    const ativo = uf === 'MG' || uf === 'PR' || uf === 'RJ' || uf === 'SP' || uf === 'NY';
    malha.visible = ativo;
    mar.malha.visible = praia.malha.visible = uf === 'RJ';
    if (uf === 'RJ') {
      oceanoPBR.bumpMap.offset.y = (oceanoPBR.bumpMap.offset.y + dt * 0.06) % 1;
      oceanoPBR.map.offset.y = (oceanoPBR.map.offset.y + dt * 0.02) % 1;
    }
    if (!ativo) return;

    const inicio = Math.floor(s / 5) - 3;
    const trocouUf = uf !== ufAnterior;
    const mudou = trocouUf || inicio !== inicioAnterior;
    if (trocouUf) {
      const conjunto = uf === 'NY' ? nevePBR : pastoPBR;
      if (mat.map !== conjunto.map) {
        mat.map = conjunto.map;
        mat.roughnessMap = conjunto.roughnessMap;
        mat.bumpMap = conjunto.bumpMap;
        mat.bumpScale = uf === 'NY' ? 0.14 : 0.28;
        mat.needsUpdate = true;
      }
    }
    ufAnterior = uf;
    inicioAnterior = inicio;

    for (let i = 0; i < LINHAS_TERRENO; i++) {
      const id = inicio + i, m = id * 5, d = m - s;
      const cx = centro(s, d), cy = altura(s, d);
      const recuo = smoothstep(d, 510, 575);
      for (let l = 0; l < 2; l++) {
        const lado = l * 2 - 1;
        const base = (l * LINHAS_TERRENO + i) * cols;
        for (let j = 0; j < cols; j++) {
          const k = base + j, x = DIST_TERRENO[j];
          if (mudou) {
            relevo[k] = alturaSolo(uf, m, lado, x);
            uv.setXY(k, x / 10, m / 10);
            if (uf === 'MG') {
              const barranco = 1 - smoothstep(x, 11.7, 16.5);
              cor.setXYZ(k,
                T.MathUtils.lerp(0.84, 0.72, barranco),
                T.MathUtils.lerp(0.95, 0.36, barranco),
                T.MathUtils.lerp(0.56, 0.22, barranco)
              );
            } else if (uf === 'PR') {
              cor.setXYZ(k, 0.74, 0.88, 0.62);
            } else if (uf === 'RJ') {
              const mata=smoothstep(x,14,58);
              cor.setXYZ(k, lado<0?.54-.39*mata:.9, lado<0?.68-.39*mata:.82, lado<0?.56-.3*mata:.62);
            } else if (uf === 'NY') {
              cor.setXYZ(k, 0.94, 0.96, 1.0);
            } else {
              // SP: faixa verde arborizada junto à pista e solo urbano neutro ao fundo
              const verdeUrb = 1 - smoothstep(x, 22, 46);
              cor.setXYZ(k,
                T.MathUtils.lerp(0.56, 0.58, verdeUrb),
                T.MathUtils.lerp(0.58, 0.78, verdeUrb),
                T.MathUtils.lerp(0.60, 0.44, verdeUrb)
              );
            }
          }
          const vale = uf==='RJ' && lado<0 ? smoothstep(x,30,80)*smoothstep(d,55,235) : 0;
          xyz.setXYZ(k, cx + lado * x, cy + relevo[k] * (1 - 0.55 * recuo) * (1-.89*vale) - recuo * 3.5, -d);
        }
      }
      if (uf === 'RJ') {
        const bp = i * PRAIA_COLS.length;
        for (let j = 0; j < PRAIA_COLS.length; j++) {
          const x = PRAIA_COLS[j];
          praia.xyz.setXYZ(bp + j, cx + x, cy + PRAIA_ALTS[j] * (1 - 0.35 * recuo) - recuo * 2.5, -d);
          if (mudou) praia.uv.setXY(bp + j, x / 8, m / 8);
        }
        const bm = i * MAR_COLS.length;
        for (let j = 0; j < MAR_COLS.length; j++) {
          const x = MAR_COLS[j];
          mar.xyz.setXYZ(bm + j, cx + x, cy - 1.72 - recuo * 2.5, -d);
          if (mudou) mar.uv.setXY(bm + j, (x - 23.5) / 60, m / 20);
        }
      }
    }
    xyz.needsUpdate = true;
    if (mudou) {
      uv.needsUpdate = cor.needsUpdate = true;
      g.computeVertexNormals();
    }
    if (uf === 'RJ') {
      praia.xyz.needsUpdate = mar.xyz.needsUpdate = true;
      if (mudou) {
        praia.uv.needsUpdate = mar.uv.needsUpdate = true;
        praia.g.computeVertexNormals();
        mar.g.computeVertexNormals();
      }
    }
  };
}

// Lancha com casco afilado na proa, cabine envidraçada e guarda-corpo.
function lanchaRJ(){
  const f=formas(), pontos=[];
  const secoes=[[-4.4,.04,1.18],[-3.3,1.03,.97],[-1.9,1.38,.8],[2.9,1.32,.74],[3.55,1.16,.76]];
  function faixa(a,b,c,d,cor){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
    geo.computeVertexNormals();
    f.incluir(geo,cor,0,0,0);
  }
  for(const [z,w,h] of secoes){
    const borda=s=>[[s*w*.5,-.64,z],[s*w*.92,.13,z],[s*w*.98,.31,z],[s*w,h,z]];
    pontos.push([...borda(-1),...borda(1).reverse()]);
  }
  for(let i=1;i<pontos.length;i++){
    const a=pontos[i-1],b=pontos[i];
    for(let j=0;j<8;j++){
      const k=(j+1)%8;
      faixa(a[j],a[k],b[k],b[j],[1,5].includes(j)?0x143955:j===3?0xd2b690:0xfaf6ec);
    }
    for(const j of [3,4]){
      const p=a[j].slice(),q=b[j].slice();
      p[1]+=.33;q[1]+=.33;
      f.tubo(0xcedbdf,p,q,.032,.032,5);
      f.tubo(0xcedbdf,b[j],q,.028,.028,5);
    }
  }
  for(const a of [pontos[0],pontos[4]])for(let j=0;j<3;j++)faixa(a[j],a[j+1],a[6-j],a[7-j],0xe7edf0);
  f.caixa(0xf5f6ee,0,1.04,.18,2.18,.62,3.7);
  f.caixa(0x153c52,0,1.67,.39,1.94,.7,2.93);
  f.caixa(0x234667,0,1.65,-1.2,1.92,.82,.11,-.52);
  f.caixa(0xffffff,0,2.08,.38,2.27,.15,3.32);
  for(const s of [-1,1])for(const z of [-.97,.16,1.79])f.caixa(0xf5f3e6,s*.97,1.67,z,.08,.74,.085);
  f.tubo(0xe8edf2,[0,2.12,1],[0,3.26,1.25],.05,.035,6);
  f.caixa(0xf8f8f2,0,2.58,1.09,.7,.14,.24);
  return f.malha(new T.MeshStandardMaterial({vertexColors:true,roughness:.39,side:T.DoubleSide}));
}

// Perfil de granito com cume irregular e base arborizada mais larga.
function macicoRJ(material,x,y,z,largura,altura,fundo,fase){
  const g=new T.SphereGeometry(1,36,24),p=g.attributes.position;
  const cores=[],tom=new T.Color(),pedra=new T.Color(0xa3a09a),mata=new T.Color(0x31543f);
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
    const a=Math.atan2(w,u);
    const ruido=.075*Math.sin(5*a+fase+v*2)+.036*Math.sin(11*a+v*3);
    const r=1+.65*(1-smoothstep(v,-.35,.72))+ruido;
    const h=v>0?Math.pow(v,.83):v;
    p.setXYZ(i,u*r+.15*(1-v)*Math.sin(fase),h,w*r);
    tom.setHex(0x48705a).lerp(pedra,smoothstep(v+ruido,.18,.81));
    if(fase===1)tom.lerp(mata,.72*smoothstep(v,.7,.98));
    tom.toArray(cores,i*4);
    cores[i*4+3]=smoothstep(v,-.18,.36);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(cores,4));
  g.computeVertexNormals();
  const monte=new T.Mesh(g,material);
  monte.scale.set(largura,altura,fundo);
  monte.position.set(x,y,z);
  return monte;
}

export function criarEstados(cena, centro, alturaPista) {
  const horizonte = criarHorizonte(cena);
  const lotes = [], aux = new T.Object3D();
  function pool(m, n) {
    const l = new T.InstancedMesh(m.geometry, m.material, n);
    l.frustumCulled = false;
    l.visible = false;
    l.instanceMatrix.setUsage(T.DynamicDrawUsage);
    l.entrada = aplicarDither(l);
    lotes.push(l);
    cena.add(l);
    return l;
  }
  let entradaAtual = 1;
  function por(l, x, y, z, w = 1, h = 1, d = 1, ang = 0, tom = null, entrada = entradaAtual, inclinacao = 0) {
    if (l.count >= l.instanceMatrix.count) return;
    l.entrada.setX(l.count, entrada);
    aux.position.set(x, y, z);
    aux.scale.set(w, h, d);
    aux.rotation.set(inclinacao, ang, 0);
    aux.updateMatrix();
    if (tom) l.setColorAt(l.count, tom);
    l.setMatrixAt(l.count++, aux.matrix);
  }

  // Materiais PBR compartilhados
  const matReboco = pbr(obterReboco(2, 2), { roughness: 0.88, bumpScale: 0.16 });
  const matTelha = pbr(obterTelha(2, 2), { roughness: 0.84, bumpScale: 0.24 });
  const matMadeira = pbr(obterMadeira(1, 1), { roughness: 0.86, bumpScale: 0.22 });
  const matConcreto = pbr(obterConcreto(2, 1), { roughness: 0.9, bumpScale: 0.2 });
  const matRocha = pbr(obterRocha(2, 2), { roughness: 0.94, bumpScale: 0.3 });
  const matPasto = pbr(obterPasto(2, 2), { roughness: 0.95, bumpScale: 0.18 });
  const matFavela = pbr(obterTijoloFavela(1, 1), { roughness: 0.88, bumpScale: 0.22 });
  const matBranco = pbr(obterReboco(1, 1), { roughness: 0.78, color: 0xf4f0e8 });
  const matFosco = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.84, metalness: 0.04 });
  const matBrilho = new T.MeshBasicMaterial({ vertexColors: true });

  const atualizarTerreno = criarFaixaTerreno(cena);

  // ---------- Modelos dos marcos arquitetônicos ----------
  const loja = palacioSC(matReboco, matConcreto);
  loja.add(estacionamento());
  const conservatorioPR = jardimBotanico(matBranco, matPasto);
  conservatorioPR.name = "Jardim Botânico";
  const igrejaMG = igrejaBarroca(matBranco, matTelha, matMadeira);
  const capelaMG = capelaSimples(matBranco, matTelha, matMadeira);


  // ---------- Pórticos rodoviários por estado ----------
  const porticos = {
    MG: criarPortico(criarTexturaPortico('MINAS GERAIS', 'OURO PRETO', 'BELO HORIZONTE', '#6b4423', '#fff7e6'), 0x6b4423),
    PR: criarPortico(criarTexturaPortico('PARANÁ', 'CURITIBA', 'FOZ DO IGUAÇU', '#0e6d3e', '#ffffff'), 0x0e6d3e),
    RJ: criarPortico(criarTexturaPortico('RIO DE JANEIRO', 'CENTRO / COPACABANA', 'LINHA VERMELHA', '#0e6d3e', '#ffffff'), 0x0e6d3e),
    SC: criarPortico(criarTexturaPortico('SANTA CATARINA', 'BR-101 · FLORIANÓPOLIS', 'BALNEÁRIO CAMBORIÚ', '#0e6d3e', '#ffffff'), 0x0e6d3e),
    SP: criarPortico(criarTexturaPortico('SÃO PAULO', 'MARGINAL PINHEIROS', 'CENTRO / AV. PAULISTA', '#0e6d3e', '#ffffff'), 0x0e6d3e),
    NY: criarPortico(criarTexturaPortico('NEW YORK CITY', 'MANHATTAN', 'TIMES SQUARE', '#0e6d3e', '#ffffff'), 0x0e6d3e)
  };
  // Guirlanda natalina e laços vermelhos no pórtico de NY
  {
    const gNatal = formas();
    for (let x = -9.6; x <= 9.6; x += 2.4) {
      gNatal.oval(0x1f5a2d, x, 6.25, 0.25, 1.35, 0.42, 0.35);
      if (Math.abs(x) % 4.8 < 0.1) gNatal.caixa(0xc61f24, x, 6.2, 0.56, 0.55, 0.52, 0.18);
    }
    porticos.NY.add(gNatal.malha(matFosco));
  }


  // ---------- Nova York (Natal) ----------
  function criarArvoreNatal() {
    const g = new T.Group();
    const base = new T.Mesh(new T.CylinderGeometry(1.1, 1.3, 1.4, 8), matMadeira);
    base.position.y = 0.7;
    g.add(base);
    const pinho = new T.MeshStandardMaterial({ color: 0x184b26, roughness: 0.88 });
    const neveCapa = new T.MeshStandardMaterial({ color: 0xf2f6fa, roughness: 0.9 });
    for (const [y, r, h] of [[3.2, 4.4, 4.4], [6.0, 3.6, 4.0], [8.6, 2.8, 3.6], [10.9, 2.0, 3.1], [12.9, 1.25, 2.5]]) {
      const cone = new T.Mesh(new T.ConeGeometry(r, h, 10), pinho);
      cone.position.y = y;
      g.add(cone);
      const capa = new T.Mesh(new T.ConeGeometry(r * 0.65, h * 0.26, 10), neveCapa);
      capa.position.y = y + h * 0.32;
      g.add(capa);
    }
    const estrela = new T.Mesh(new T.OctahedronGeometry(0.95, 0), new T.MeshBasicMaterial({ color: new T.Color(4.0, 3.2, 0.7) }));
    estrela.position.y = 14.6;
    g.add(estrela);
    const bolas = formas();
    const coresBola = [0xff2a2a, 0xffd23f, 0x389bff, 0xfff4c2];
    for (let j = 0; j < 26; j++) {
      const t = j / 25, a = j * 2.15;
      const y = 2.0 + t * 10.6;
      const r = (4.1 - t * 3.15);
      bolas.oval(coresBola[j % 4], Math.cos(a) * r, y, Math.sin(a) * r, 0.26, 0.26, 0.26);
    }
    g.add(bolas.malha(new T.MeshBasicMaterial({ vertexColors: true })));
    g.visible = false;
    return g;
  }
  const arvoreNatalNY = criarArvoreNatal();
  // Reserva uma cópia para cada ocorrência simultânea, reaproveitando
  // texturas e geometrias. O anel de trechos pode começar em qualquer ponto.
  const marcos = new Map();
  function colocarMarco(modelo, x, y, z, angulo = 0) {
    let grupo = marcos.get(modelo);
    if (!grupo) {
      grupo = {usados:0, copias:[]};
      marcos.set(modelo, grupo);
    }
    const indice = grupo.usados++;
    if (!grupo.copias[indice]) {
      const raiz = modelo.clone();
      const entrada = prepararGrupo(raiz);
      grupo.copias.push({raiz, entrada});
      cena.add(raiz);
    }
    const {raiz, entrada} = grupo.copias[indice];
    raiz.position.set(x, y, z);
    raiz.rotation.y = angulo;
    raiz.visible = true;
    entrada.value = entradaAtual;
    return raiz;
  }
  // A GLB pode terminar de carregar depois de a primeira loja ser vista.
  loja.name = 'Havan';
  loja.addEventListener('estatuaPronta', () => {
    const grupo = marcos.get(loja);
    if (!grupo) return;
    for (const {raiz} of grupo.copias) {
      cena.remove(raiz);
      const materiais = new Set();
      raiz.traverse(o => { if (o.isMesh) materiais.add(o.material); });
      for (const m of materiais) Array.isArray(m) ? m.forEach(mat => mat.dispose()) : m.dispose();
    }
    marcos.delete(loja);
  });

  const gradeNYGeo = formas();
  gradeNYGeo.caixa(0xeef3f8, 0, 0.16, 0, 0.38, 0.32, 12.2);
  for (const y of [0.95, 1.45]) gradeNYGeo.caixa(0x1e2228, 0, y, 0, 0.08, 0.08, 12.2);
  for (let z = -5.5; z <= 5.5; z += 1.1) gradeNYGeo.caixa(0x1e2228, 0, 0.85, z, 0.07, 1.32, 0.07);
  const gradeNY = pool(gradeNYGeo.malha(matFosco), 48);

  const arvoresNY = pool(new T.Mesh(
    new T.PlaneGeometry(7.2, 10.5).translate(0, 5.25, 0),
    new T.MeshStandardMaterial({ map: obterSpriteVegetacao('arvoreNeve'), alphaTest: 0.36, side: T.DoubleSide, roughness: 0.88 })
  ), 96);

  const arbustoNeveGeo = formas();
  arbustoNeveGeo.oval(0x284730, 0, 0.55, 0, 1.6, 0.85, 1.4);
  arbustoNeveGeo.oval(0xf1f6fb, 0, 1.05, 0, 1.35, 0.45, 1.15);
  const arbustosNeve = pool(arbustoNeveGeo.malha(matFosco), 64);

  const posteNYGeo = formas();
  posteNYGeo.tubo(0x1c2026, [0, 0, 0], [0, 5.2, 0], 0.16, 0.09, 8);
  posteNYGeo.caixa(0x20252b, 0, 5.45, 0, 0.62, 0.65, 0.62);
  posteNYGeo.oval(0x1f5a2d, 0, 3.8, 0.2, 0.48, 0.48, 0.14);
  posteNYGeo.caixa(0xc61f24, 0, 4.22, 0.28, 0.24, 0.2, 0.12);
  const postesNY = pool(posteNYGeo.malha(matFosco), 48);

  const luzNatalGeo = formas();
  luzNatalGeo.oval(0xffe199, 0, 5.45, 0, 0.34, 0.38, 0.34);
  const coresLuz = [0xff4040, 0xffd24a, 0x45e36e, 0x66c2ff];
  for (let k = -2; k <= 2; k++) {
    luzNatalGeo.oval(coresLuz[(k + 2) % 4], 0, 4.55 - Math.abs(k) * 0.12, k * 2.1, 0.13, 0.13, 0.13);
  }
  const luzesNatalNY = pool(luzNatalGeo.malha(matBrilho), 64);

  const feiraGeo = formas();
  feiraGeo.caixa(0x6b4328, 0, 1.4, 0, 4.2, 2.8, 3.2);
  feiraGeo.caixa(0xffd794, 0, 1.5, 1.62, 2.8, 1.2, 0.08);
  feiraGeo.caixa(0x205d30, 0, 2.65, 1.72, 4.4, 0.28, 0.28);
  for (const s of [-1, 1]) {
    feiraGeo.caixa(0xf2f6fa, s * 1.15, 3.15, 0, 2.75, 0.22, 3.8, 0, 0, -s * 0.44);
  }
  const feirasNY = pool(feiraGeo.malha(matFosco), 24);

  const matTijoloNY = pbr(obterTijoloNY(2, 2), { roughness: 0.82, bumpScale: 0.2 });
  const prediosNY = pool(new T.Mesh(new T.BoxGeometry(10.5, 13.5, 11.2), matTijoloNY), 48);

  const contatoNY=sombra(3.85,6.25,.78);
  contatoNY.geometry.rotateX(-Math.PI/2);
  const sombrasNY=pool(contatoNY,24);
  const pinturaNY = new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.29});
  const carrosNY = [
    taxiEstacionado(1), taxiEstacionado(2),
    criarCarro(0x992632,3,null,true), criarCarro(0x364e72,0,null,true)
  ].map(geo=>pool(new T.Mesh(geo,pinturaNY),24));

  // ---------- Araucárias e Pinheiros (PR) ----------
  const araucariaGeo = formas();
  araucariaGeo.tubo(0x553b28, [0, 0, 0], [0, 11.2, 0], 0.36, 0.2, 8);
  const verdesPR = [0x305333, 0x3e6030, 0x476b3d, 0x547538];
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4, raio = 3.6 - j * .14;
    const x = raio * Math.cos(a), z = raio * Math.sin(a), y = 9.0 + j * 0.36;
    araucariaGeo.tubo(0x553b28, [0, y - 2.1, 0], [x, y, z], 0.14, 0.06, 5);
    araucariaGeo.incluir(new T.DodecahedronGeometry().scale(2.1,.86,1.62),
      verdesPR[j % 4], x, y + .4, z, 0, -a, .22);
    araucariaGeo.incluir(new T.IcosahedronGeometry().scale(1.55,.7,1.24),
      verdesPR[2 + j % 2], x * .7, y + .92, z * .7, 0, -a, .12);
  }
  const araucaria = pool(araucariaGeo.malha(matFosco), 72);
  const pinheiros = pool(folhagem(obterSpriteVegetacao('pinheiro'),5.5,10,.38), 96);
  const rochasPR = pool(new T.Mesh(new T.DodecahedronGeometry(1, 1), matRocha), 24);
  const celeiro = formas();
  celeiro.tubo(0xadb7c1, [0, 0, 0], [0, 9, 0], 3, 3, 12);
  celeiro.tubo(0x838995, [0, 9, 0], [0, 11, 0], 3.2, 0.1, 12);
  for (let y = 1; y < 9; y += 2) celeiro.tubo(0x636874, [0, y, 0], [0, y + 0.12, 0], 3.06, 3.06, 12);
  const silo = pool(celeiro.malha(new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.56, roughness: 0.38 })), 28);
  const placaPinhao = pool(placaSimples(criarTexturaPlaca(['CUIDADO:', 'PINHÃO', 'NA PISTA'], '#f5f5f0', '#181a1b', '#181a1b'), 2.6, 1.45), 8);

  // ---------- Minas Gerais ----------
  const casasMG = formas();
  casasMG.caixa(branco, 0, 2.2, 0, 6.2, 4.4, 5.8);
  for (const i of [-1, 1]) {
    casasMG.caixa(barro, i * 1.65, 5.25, 0, 4.2, 0.32, 6.5, 0, 0, -i * 0.58);
    casasMG.caixa(0x2d5a8a, i * 1.45, 2.6, 3.02, 1.0, 1.25, 0.18);
    casasMG.caixa(0x2d5a8a, 0, 1.2, 3.04, 1.2, 2.35, 0.18);
    casasMG.caixa(madeiraCor, 0, 2.2, i * 3.0, 6.2, 0.22, 0.16);
  }
  casasMG.caixa(branco, 0, 4.8, 0, 3.4, 1.4, 5.8);
  const casaMG = pool(casasMG.malha(matFosco), 84);

  const cercaGeo = formas();
  for (let k = -6; k < 6; k += 3) cercaGeo.caixa(madeiraCor, 0, 0.68, k, 0.18, 1.46, 0.18);
  for (const y of [0.56, 1.15]) cercaGeo.caixa(0x966038, 0, y, 0, 0.12, 0.14, 12.2);
  const madeiraMG = pool(cercaGeo.malha(matMadeira), 96);

  // Vacas malhadas atrás da cerca (apenas décor fora da pista)
  const vacaGeo = formas();
  vacaGeo.caixa(0xf2f0eb, 0, 1.15, 0, 0.85, 0.9, 1.9);
  vacaGeo.caixa(0x1f1e1c, 0.08, 1.28, 0.35, 0.72, 0.55, 0.65);
  vacaGeo.caixa(0x1f1e1c, -0.1, 1.05, -0.45, 0.68, 0.52, 0.58);
  vacaGeo.caixa(0xf2f0eb, 0, 1.38, 1.18, 0.54, 0.52, 0.56);
  for (const sx of [-0.28, 0.28]) for (const sz of [-0.68, 0.68]) {
    vacaGeo.caixa(0xdedbd2, sx, 0.42, sz, 0.16, 0.84, 0.16);
  }
  const vacasMG = pool(vacaGeo.malha(matFosco), 24);

  const bancaGeo = formas();
  bancaGeo.caixa(madeiraCor, 0, 0.7, 0, 4.2, 1.4, 2.2);
  bancaGeo.caixa(0x8a4726, 0, 2.8, 0, 4.8, 0.3, 3.0, 0.15);
  for (const s of [-1, 1]) bancaGeo.caixa(madeiraCor, 1.9 * s, 1.95, 0, 0.16, 2.1, 0.16);
  const balcao = pool(bancaGeo.malha(matMadeira), 12);
  const cartazQueijo = pool(placaSimples(criarTexturaPlaca(['QUEIJO MINAS', 'DOCE DE LEITE'], '#6b3e1f', '#ffeaad', '#d9a441'), 4.4, 1.05), 12);
  const placaVacas = pool(placaSimples(criarTexturaPlaca(['CUIDADO:', 'VACAS', 'NA PISTA'], '#ffd12a', '#1b1a17', '#1b1a17'), 2.4, 1.5), 6);

  // ---------- Santa Catarina ----------

  const casaSCGeo = formas();
  casaSCGeo.caixa(branco, 0, 2.1, 0, 6.4, 4.2, 6.2);
  for (const i of [-1, 1]) {
    casaSCGeo.caixa(barro, i * 1.65, 5.1, 0, 4.1, 0.28, 6.8, 0, 0, -i * 0.58);
    casaSCGeo.caixa(madeiraCor, i * 1.5, 2.1, 3.16, 0.22, 4.2, 0.16, 0, 0, i * 0.58);
  }
  const casaSC = pool(casaSCGeo.malha(matFosco), 36);

  // ---------- São Paulo ----------
  // Pool de viadutos transversais e viadutos elevados laterais em PBR
  const ponteGeo = formas();
  ponteGeo.caixa(0xffffff, 0, 9.8, 0, 58, 1.35, 6.8);
  for (const s of [-1, 1]) {
    ponteGeo.caixa(0xe2e4e6, 14 * s, 4.9, 0, 2.4, 10, 4.6);
    ponteGeo.caixa(0xf0f2f4, 0, 10.95, 3.2 * s, 58, 1.15, 0.34);
  }
  const viaduto = pool(ponteGeo.malha(matConcreto), 8);
  const rampGeo = formas();
  rampGeo.caixa(0xdcdedf, 0, 6.6, 0, 7.2, 1.1, 12.4);
  rampGeo.caixa(0xc4c7ca, 0, 3.1, 0, 1.5, 7.0, 1.8);
  for (const s of [-1, 1]) {
    rampGeo.caixa(0xe8eaec, s * 3.39, 7.6, 0, 0.42, 1.0, 12.4);
  }
  const viadutoLat = pool(rampGeo.malha(matConcreto), 48);
  const outdoor = pool(placaSimples(criarTexturaPlaca(['RODOVIA BRUTAL', 'SPEED & FURY'], '#281471', '#80f7ff', '#80f7ff'), 10.2, 3.0), 10);
  const suporte = pool(new T.Mesh(new T.BoxGeometry(1, 1, 1), matConcreto), 16);

  // ---------- Rio de Janeiro ----------
  const blocos = pool(new T.Mesh(new T.BoxGeometry(6.5, 4.5, 6.2), matFavela), 100);
  const janelasRJ = formas();
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    janelasRJ.caixa(0xffcf6b, 3.28, -0.8 + r * 1.9, -1.8 + c * 1.8, 0.08, 0.65, 0.72);
  }
  const luzes = pool(janelasRJ.malha(matBrilho), 100);
  const muroRJ = pool(new T.Mesh(new T.BoxGeometry(1, 1, 1), matConcreto), 96);
  const palmeirasRJ = pool(folhagem(obterSpriteVegetacao('palmeiraRJ'),6.2,9.5,.34), 76);
  const barcosRJ = pool(lanchaRJ(), 20);
  const quiosqueGeo = formas();
  quiosqueGeo.tubo(0x6e4a2d, [0, 0, 0], [0, 2.2, 0], 1.5, 1.5, 8);
  quiosqueGeo.tubo(0xc49a52, [0, 2.2, 0], [0, 3.6, 0], 2.7, 0.15, 8);
  const quiosquesRJ = pool(quiosqueGeo.malha(matFosco), 16);

  // Horizonte icônico PBR do RJ: Corcovado + Cristo Redentor + Pão de Açúcar + bondinho
  const rio = new T.Group(), pr = new T.Group();
  cena.add(rio, pr);
  // A frente dos maciços fica além do limite do asfalto (548 m).
  const panoramaRJ=new T.Group();
  panoramaRJ.scale.setScalar(2.8);
  panoramaRJ.position.z=-60;
  rio.add(panoramaRJ);
  const rochaEscura = pbr(obterRocha(4, 3), {vertexColors:true,roughness:.94,bumpScale:.22,emissive:0x24282d});
  // A base perde contraste na linha do mar. O efeito só atua nos três morros.
  rochaEscura.transparent=true;
  rochaEscura.onBeforeCompile=shader=>{
    shader.uniforms.corDistante={value:cena.fog.color};
    shader.fragmentShader='uniform vec3 corDistante;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,corDistante,0.18+0.30*(1.0-diffuseColor.a));
      #include <opaque_fragment>
    `);
  };
  panoramaRJ.add(macicoRJ(rochaEscura,-48,-3,-210,32,46,19,1));
  const cristo = new T.Group();
  const cPed = new T.Mesh(new T.CylinderGeometry(2.8, 3.6, 6, 8), matConcreto);
  cPed.position.y = 3;
  const cCorpo = new T.Mesh(new T.CylinderGeometry(1.5, 2.3, 14, 10), matBranco);
  cCorpo.position.y = 13;
  const cBracos = new T.Mesh(new T.BoxGeometry(19, 1.75, 1.8), matBranco);
  cBracos.position.y = 18.2;
  const cCab = new T.Mesh(new T.SphereGeometry(1.5, 10, 8), matBranco);
  cCab.position.y = 21.3;
  cristo.add(cPed, cCorpo, cBracos, cCab);
  cristo.position.set(-48,41,-210);
  panoramaRJ.add(cristo,
    macicoRJ(rochaEscura,78,-6,-215,22,52,17,3),
    macicoRJ(rochaEscura,42,-5,-205,19,30,15,5));

  for(const m of panoramaRJ.children)if(m.material===rochaEscura){
    m.renderOrder=-90;
    m.material.depthWrite=false;
  }
  // Cabo e bondinho ligando Morro da Urca ao Pão de Açúcar
  const caboGeo = new T.BufferGeometry().setFromPoints([
    new T.Vector3(42, 23, -205),
    new T.Vector3(78, 44, -215)
  ]);
  const cabo = new T.Line(caboGeo, new T.LineBasicMaterial({ color: 0x2a3338 }));
  panoramaRJ.add(cabo);
  const bondinho = new T.Mesh(new T.BoxGeometry(2.6, 1.9, 1.8), new T.MeshStandardMaterial({ color: 0xe6edf2, roughness: 0.4 }));
  panoramaRJ.add(bondinho);

  // Helicóptero de fundo (respeita cena.userData.heliAtivo para não conflitar com evento)
  const heli = formas();
  heli.oval(0x232435, 0, 0, 0, 1.9, 0.92, 0.86);
  heli.tubo(0x292735, [1, 0, 0], [5, 0.49, 0], 0.52, 0.15);
  heli.caixa(0x29303a, 4.8, 0.87, 0, 0.64, 1.4, 0.15);
  const helicoptero = heli.malha(matBrilho);
  const helice = new T.Mesh(new T.BoxGeometry(8, 0.09, 0.26), new T.MeshBasicMaterial({ color: 0x252530 }));
  helice.position.y = 1.14;
  const rotorCauda = new T.Mesh(new T.BufferGeometry(),helice.material);
  helicoptero.add(helice,rotorCauda);
  instalarMD500(helicoptero,helice,rotorCauda);
  rio.add(helicoptero);
  const farol = new T.Mesh(
    new T.ConeGeometry(4, 24, 14, 1, true).translate(0, -12, 0),
    new T.MeshBasicMaterial({ color: 0xfffdda, opacity: 0.14, transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  );
  helicoptero.add(farol);
  const tiro = new T.Mesh(new T.BoxGeometry(6, 0.119, 0.12), new T.MeshBasicMaterial({ color: new T.Color(5, 2, 0.21), fog: false }));
  rio.add(tiro);
  let disparo = 0, sentido = 1;

  // ---------- Paraná: tornado existente + Serra SC + Granizo ----------
  const funil = formas();
  for (let i = 0; i < 11; i++) {
    const fx = j => 2 * Math.sin(j * 0.44), r = j => 1 + j * j * 0.095;
    const tCor = i / 10;
    const cTornado = new T.Color(i % 2 ? 0x504c47 : 0x5d5852).lerp(new T.Color(i % 2 ? 0x5b6067 : 0x6b7076), tCor).getHex();
    funil.tubo(cTornado, [fx(i), 3 * i, 0], [fx(i + 1), 3 * i + 3, 0], r(i), r(i + 1), 11);
  }
  const tornado = funil.malha(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, fog: true }));
  tornado.scale.set(0.81, 1.23, 0.81);
  tornado.position.set(-8, 0, -120);
  pr.add(tornado);
  const po = pool(new T.Mesh(new T.DodecahedronGeometry(0.33), new T.MeshStandardMaterial({ color: 0x766c63, roughness: 0.98, fog: true })), 42);

  const serraSC = criarSerra(cena, centro, alturaPista, pool, por);

  const gelo = new T.BufferGeometry(), xyz = new Float32Array(540 * 3);
  for (let j = 0; j < xyz.length; j++) xyz[j] = Math.random();
  gelo.setAttribute('position', new T.BufferAttribute(xyz, 3));
  const granizo = new T.Points(gelo, new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    depthWrite: false,
    transparent: true,
    vertexShader: `uniform float t;void main(){
      vec3 p=vec3(34.*fract(position.x+t*.24)-17.,17.*fract(position.y-t*1.6),3.-position.z*52.);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(38./max(-v.z,1.),1.,3.);
    }`,
    fragmentShader: `void main(){gl_FragColor=vec4(.9,.96,1.,.83*(1.-smoothstep(.3,.5,length(gl_PointCoord-.5))));}`
  }));
  granizo.frustumCulled = false;
  cena.add(granizo);

  // Partículas leves de neve para NY (GPU ShaderMaterial, drawRange por qualidade)
  const neveGeo = new T.BufferGeometry(), neveXyz = new Float32Array(520 * 3);
  for (let j = 0; j < neveXyz.length; j++) neveXyz[j] = Math.random();
  neveGeo.setAttribute('position', new T.BufferAttribute(neveXyz, 3));
  const neveNY = new T.Points(neveGeo, new T.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    depthWrite: false,
    transparent: true,
    vertexShader: `uniform float t;void main(){
      vec3 p=vec3(36.*fract(position.x+sin(t*.7+position.y*6.)*.03+t*.025)-18.,18.*fract(position.y-t*.28),4.-position.z*56.);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(52./max(-v.z,1.),1.5,4.2);
    }`,
    fragmentShader: `void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(.95,.98,1.,.85*(1.-smoothstep(.2,.5,r)));}`
  }));
  neveNY.frustumCulled = false;
  neveNY.visible = false;
  cena.add(neveNY);

  let tempo = 0;
  return (uf, s, dt, trechos, noite = 0) => {
    tempo += dt;
    for (const l of lotes) l.count = 0;
    horizonte(uf, s, dt, noite);
    for (const grupo of marcos.values()) {
      grupo.usados = 0;
      for (const copia of grupo.copias) copia.raiz.visible = false;
    }

    pr.visible = uf === 'PR';
    rio.visible = uf === 'RJ';
    granizo.visible = uf === 'SC' && cena.userData.granizo;
    granizo.material.uniforms.t.value = tempo;
    gelo.setDrawRange(0, 84 + 54 * nivel);
    neveNY.visible = uf === 'NY';
    if (neveNY.visible) {
      neveNY.material.uniforms.t.value = tempo;
      neveGeo.setDrawRange(0, 120 + 100 * nivel);
    }

    serraSC(uf === 'SC', s);
    atualizarTerreno(uf, s, dt, centro, alturaPista);

    if (pr.visible) {
      tornado.rotation.y = tempo * 3;
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4 + tempo * 2, r = 3 + (i % 6);
        por(po, -8 + Math.cos(a) * r, 1 + (i % 5) * 0.56 + Math.sin(a), -120 + Math.sin(a) * r);
      }
    }
    if (rio.visible) {
      panoramaRJ.position.x=centro(s,180)*.56;
      const tb = 0.5 + 0.4 * Math.sin(tempo * 0.25);
      bondinho.position.set(
        T.MathUtils.lerp(42, 78, tb),
        T.MathUtils.lerp(22.2, 43.2, tb),
        T.MathUtils.lerp(-205, -215, tb)
      );
      helicoptero.visible = !cena.userData.heliAtivo;
      helicoptero.position.set(13 * Math.sin(tempo * 0.45), 16 + Math.cos(tempo), -78);
      helice.rotation.y = tempo * 33;
      rotorCauda.rotation.x = tempo * 55;
      farol.rotation.z = 0.62 * Math.sin(tempo * 1.8);
      disparo -= dt;
      if (disparo < 0) {
        disparo = 1 + Math.random() * 3;
        sentido = Math.random() < 0.5 ? 1 : -1;
        tiro.rotation.z = (Math.random() - 0.5) * 0.24;
      }
      tiro.visible = helicoptero.visible && disparo < 0.35;
      tiro.position.x = sentido * (disparo / 0.35 - 0.5) * 42;
      tiro.position.set(tiro.position.x, 16 + tiro.position.x * tiro.rotation.z, -103);
    }

    const alcanceZ = -alcance();
    const porticoAtivo = uf ? porticos[uf] : null;


    for (const trecho of trechos) {
      const { x, y, z } = trecho.position;
      if (!uf || z > 12 || z < alcanceZ) continue;
      entradaAtual = cobertura(-z);
      const i = Math.round((s - z) / 12);
      const m = i * 12;
      const bloco = ((Math.floor(i / 6) % 4) + 4) % 4; // 4 blocos modulares por estado

      if (porticoAtivo && ((i % 24) + 24) % 24 === 12) {
        colocarMarco(porticoAtivo, x, y, z);
      }

      if (uf === 'SP' && ((i % 16) + 16) % 16 === 7) {
        por(viaduto, x, y, z);
      }

      for (const lado of [-1, 1]) {
        const r = Math.abs(Math.sin(i * 17.3 + lado * 7.1));
        const p = x + lado * 14.5;

        if (uf === 'PR') {
          if (((i + (lado > 0 ? 1 : 0)) % 2) === 0) {
            const distX = 14.5 + bloco * 0.9;
            const largura = .98 + .24 * r;
            por(araucaria, x + lado * distX, y + alturaSolo('PR', m, lado, distX) - 0.25, z, largura, 0.85 + r * 0.55, largura, i, tomFolha(i * lado));
          }
          const distPin = 24 + r * 12;
          por(pinheiros, x + lado * distPin, y + alturaSolo('PR', m, lado, distPin) - 0.25, z + 2, .85 + .45 * r, 0.9 + r * 0.65, 1, -lado * (.22 + .36 * r), tomFolha(i + lado));
          if (lado === 1 && (m - 96) % 1320 === 0) {
            colocarMarco(conservatorioPR, x + 28, y + alturaSolo('PR', m, 1, 28) - 0.35, z, -0.35);
          }
          if (lado === 1 && ((i % 15) + 15) % 15 === 3) {
            por(placaPinhao, x + 11.4, y + 1.35, z, 1, 1, 1, -0.25);
          }
          if (bloco === 3 && i % 7 === 1) {
            for (let j = 0; j < 2; j++) {
              const distSilo = 36 + j * 8;
              por(silo, x + lado * distSilo, y + alturaSolo('PR', m, lado, distSilo) - 0.25, z);
            }
          }
          if (bloco >= 2 && i % 4 === 0) {
            const distRocha = 46 + r * 18;
            por(rochasPR, x + lado * distRocha, y + alturaSolo('PR', m, lado, distRocha) + 2, z, 4.5 + r * 3, 14 + r * 10, 4 + r * 3, r);
          }
        } else if (uf === 'SC') {
          if (lado === 1 && (m - primeiraHavan) % intervaloHavan === 0) {
            const d=-z;
            // Acompanhar o declive e a curva sem inclinar colunas ou enterrar rodas.
            const dx=(centro(s,d-15)-centro(s,d+15))/30;
            const dy=(alturaPista(s,d-15)-alturaPista(s,d+15))/30;
            const predio=colocarMarco(loja, x + 40, y + .18, z, -.58);
            predio.matrixAutoUpdate=false;
            predio.updateMatrix();
            const e=predio.matrix.elements;
            for(const k of [0,8]){
              e[k]+=dx*e[k+2];
              e[k+1]+=dy*e[k+2];
            }
          }
          if (lado < 0 && (i % 9 === 4 || (bloco === 1 && i % 5 === 0))) {
            por(casaSC, x - 28 - r * 8, y + 5.5 + r * 3, z, 1, 0.95, 1, 0.42);
          }
        } else if (uf === 'MG') {
          por(madeiraMG, x + lado * 11.4, y, z);
          if (lado < 0) {
            // Vila colonial escalonada na encosta esquerda
            if (bloco === 0 || bloco === 2 || i % 2 === 0) {
              const distC = 18.5 + r * 4.5;
              por(casaMG, x - distC, y + alturaSolo('MG', m, -1, distC) - 0.3, z, 1, 0.95 + r * 0.25, 1, 0.2);
            }
            if (i % 3 === 0) {
              const distC2 = 34 + r * 8;
              por(casaMG, x - distC2, y + alturaSolo('MG', m, -1, distC2) - 0.3, z + 3, 1.05, 1.0, 1.05, 0.35);
            }
            if (((i % 26) + 26) % 26 === 10) {
              colocarMarco(igrejaMG, x - 36, y + alturaSolo('MG', m, -1, 36) - 0.4, z, 0.52);
            }
          } else {
            // Capela colonial, vacas atrás da cerca e banca de queijo
            if (((i % 22) + 22) % 22 === 6) {
              colocarMarco(capelaMG, x + 31, y + alturaSolo('MG', m, 1, 31) - 0.35, z, -0.58);
            }
            if (i % 2 === 1 && z > -205) {
              const distV = 15.5 + r * 5;
              por(vacasMG, x + distV, y + alturaSolo('MG', m, 1, distV) - 0.05, z + 2, 1.15, 1.15, 1.15, (i % 5) * 0.9, null, entradaAtual * (1 - smoothstep(-z, 142, 205)));
            }
            if (((i % 14) + 14) % 14 === 4) {
              const yBanca = y + alturaSolo('MG', m, 1, 14.5) - 0.1;
              por(balcao, x + 14.5, yBanca, z, 1, 1, 1, -0.42);
              por(cartazQueijo, x + 13.7, yBanca + 2.6, z + 1.35, 1, 1, 1, -0.42);
            }
            if (((i % 18) + 18) % 18 === 2) {
              por(placaVacas, x + 11.4, y + 1.4, z, 1, 1, 1, -0.2);
            }
          }
        } else if (uf === 'SP') {
          if ((lado === 1 && (bloco === 0 || bloco === 2)) || (lado === -1 && (bloco === 1 || bloco === 3))) {
            por(viadutoLat, x + lado * (lado === 1 ? 25.5 : 26.5), y, z);
          }
          if (i % 7 === 1 && lado > 0) {
            por(suporte, x + 17.5, y + 3.2, z - 0.3, 0.48, 6.8, 0.48);
            por(outdoor, x + 17.2, y + 6.4, z, 1, 1, 1, -0.58);
          }
        } else if (uf === 'RJ') {
          por(muroRJ, x + lado * 11.4, y + 0.35, z, 0.36, 0.78, 12.4);
          if (lado < 0) {
            // Encosta com favela colorida escalonada em patamares
            const dB1 = 16 + r * 3;
            const yB1 = y + alturaSolo('RJ', m, -1, dB1) - 0.6;
            por(blocos, x - dB1, yB1, z, 1, 0.9 + r * 0.5, 1, 0);
            if (noite > 0.12) por(luzes, x - dB1, yB1, z, 1, 0.9 + r * 0.5, 1, 0);
            if (i % 2 === 0 || bloco === 1) {
              const dB2 = 24 + r * 5;
              const yB2 = y + alturaSolo('RJ', m, -1, dB2) - 0.6;
              por(blocos, x - dB2, yB2, z + 2, 1.1, 1.0 + r * 0.6, 1.05, 0);
              if (noite > 0.12) por(luzes, x - dB2, yB2, z + 2, 1.1, 1.0 + r * 0.6, 1.05, 0);
            }
            if (i % 3 === 0) {
              por(palmeirasRJ, x - 13.5, y + alturaSolo('RJ', m, -1, 13.5) - 0.2, z + 3, 0.86 + .27 * r, 0.9 + r * 0.35, 1, 0.25 + .28 * r, tomFolha(i));
            }
          } else {
            // Orla: palmeiras costeiras, quiosques e barcos
            if (i % 2 === 0) {
              por(palmeirasRJ, x + 13.8 + r * 2.2, y - 0.55, z, .95 + .28 * r, 0.95 + r * 0.4, 1, -.25 - .3 * r, tomFolha(i + 2));
            }
            if (i % 4 === 1) {
              por(quiosquesRJ, x + 18.5, y - 1.18, z, 1.15, 1.1, 1.15, r * 2);
            }
            if (i % 5 === 2) {
              const d=-z, tamanho=.95+.4*r;
              const declive=Math.atan2(alturaPista(s,d+4)-alturaPista(s,d-4),8);
              por(barcosRJ,x+38+r*32,y-1.72+.055*Math.sin(tempo*1.6+i),z,
                tamanho,tamanho,tamanho,.68+1.65*r,null,entradaAtual,declive);
            }
          }
        } else if (uf === 'NY') {
          if (lado < 0) {
            // Parque nevado à esquerda com gradil, postes com guirlanda e árvores nevadas
            por(gradeNY, x - 11.4, y, z);
            if (i % 2 === 0) {
              por(postesNY, x - 11.9, y, z);
              por(luzesNatalNY, x - 11.9, y, z);
            }
            if (i % 2 === 1 || bloco === 0) {
              por(arbustosNeve, x - 12.8 - r * 0.9, y, z + 2, 0.9 + r * 0.35, 0.85 + r * 0.35, 0.9 + r * 0.35);
            }
            const distA = 15.2 + r * 5.2 + (bloco % 2) * 1.4;
            por(arvoresNY, x - distA, y + alturaSolo('NY', m, -1, distA) - 0.15, z, 0.95 + r * 0.35, 0.92 + r * 0.38, 1, 0.25);
            if (i % 2 === 0 || bloco === 2) {
              const distA2 = 24 + r * 6;
              por(arvoresNY, x - distA2, y + alturaSolo('NY', m, -1, distA2) - 0.15, z + 3, 1.05 + r * 0.3, 1.0 + r * 0.4, 1, -0.2);
            }
          } else {
            // Lado direito: postes festivos, táxis amarelos, feira de Natal, árvore gigante e prédios de tijolinho
            if (i % 2 === 0) {
              por(postesNY, x + 11.9, y, z);
              por(luzesNatalNY, x + 11.9, y, z);
            }
            if ((bloco === 0 || bloco === 2 || bloco === 3) && i % 2 === 0) {
              // Alternância fixa por trecho, sem trocar de carro ao reciclar a pista.
              const modelo=carrosNY[[0,2,1,0,3,1,2,0,1,3,0][Math.abs(i/2)%11]];
              const dist=15.6, d=-z;
              const ang=r>.5?2.22:-.92;
              const inclinacao=Math.atan2(alturaPista(s,d+2)-alturaPista(s,d-2),4);
              const base=y+alturaSolo('NY',m,1,dist);
              por(modelo,x+dist,base,z,1,1,1,ang,null,entradaAtual,inclinacao);
              por(sombrasNY,x+dist,base+.066,z,1,1,1,ang,null,entradaAtual,inclinacao);
            }
            if ((bloco === 1 || bloco === 2) && i % 2 === 1) {
              por(feirasNY, x + 19.5, y + 0.05, z, 1, 1, 1, -Math.PI / 2);
            }
            if (((i % 20) + 20) % 20 === 10) {
              colocarMarco(arvoreNatalNY, x + 21.5, y + 0.05, z);
            }
            por(prediosNY, x + 29 + (bloco % 2) * 3.5, y + 6.5, z, 1, 0.92 + r * 0.35, 1, 0);
          }
        }
      }
    }

    entradaAtual = 1;
    for (const l of lotes) {
      l.visible = l.count > 0;
      if (l.visible) {
        l.instanceMatrix.needsUpdate = l.entrada.needsUpdate = true;
        if (l.instanceColor) l.instanceColor.needsUpdate = true;
      }
    }
  };
}
