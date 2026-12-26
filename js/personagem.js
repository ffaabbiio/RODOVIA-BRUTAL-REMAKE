import {nivel as qualidade} from './qualidade.js';
import {tecido} from './materiais.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { criarArma, criarParticulas } from './armas.js';

// Metros a partir do banco e graus em relação à pose de origem.
// Os alvos fixos só são usados pela moto reserva.
export const AJUSTES = {
  altura: 2.08, escala: 1, offsetPosicao: [0, .18, .048],
  quadril: -15, tronco: -50, cabeca: 6,
  pulso: [.43, .19, -.485], tornozelo: [.419, -.4, .16],
  cotovelo: [1, -.45, .82], joelho: [.55, .06, -1]
};

// Vetores indicam a direção de dobra, espelhada para o lado esquerdo.
export const POSTURAS = {
  esportiva: { tronco:-54, quadril:-21, cabeca:4, cotovelo:[.65,-.74,1], joelho:[.48,.16,-1], bota:.44 },
  motocross: { tronco:-24, quadril:-12, cabeca:2, cotovelo:[1.3,-.22,.76], joelho:[.44,.12,-1], bota:.32 },
  chopper:   { tronco:-7, quadril:-6, cabeca:0, cotovelo:[.48,-1,.44], joelho:[.54,.54,-1], bota:.21 },
  urbana:    { tronco:-19, quadril:-10, cabeca:2, cotovelo:[.68,-.95,.6], joelho:[.48,.14,-1], bota:.3 },
  vespa:     { tronco:-6, quadril:-5, cabeca:0, cotovelo:[.52,-.88,.51], joelho:[.27,.28,-1], bota:.64 }
};

const A = AJUSTES;
const rad = T.MathUtils.degToRad;
const V = T.Vector3, Q = T.Quaternion;
const suavizar = x => T.MathUtils.smoothstep(x,0,1);

// Normaliza prefixos de armaduras e aceita nomes como LeftArm, upper_arm.L e DEF-thigh.R.
function localizarOssos(modelo) {
  const ossos = [];
  modelo.traverse(o => { if (o.isBone) ossos.push(o); });
  const normalizar = s => s.toLowerCase().replace(/[^a-z0-9]/g,'')
    .replace(/^(?:armature|rig(?!ht)|def|org|mixamorig\d*)+/,'');
  const indice = new Map(ossos.map(o => [normalizar(o.name),o]));
  function buscar(nomes, lado = '') {
    const prefixos = lado ? [lado,lado[0]] : [''];
    for (const nome of nomes) {
      for (const p of prefixos) {
        const osso = indice.get(p+nome) || indice.get(nome+p);
        if (osso) return osso;
      }
    }
  }
  function necessario(nomes, lado) {
    const o = buscar(nomes,lado);
    if (!o) throw new Error('Osso ausente: ' + (lado || '') + ' ' + nomes[0]);
    return o;
  }
  const membros = ['left','right'].map((lado,i) => ({
    sinal: i ? 1 : -1,
    ombro: buscar(['shoulder','clavicle','collar'],lado),
    braco: necessario(['arm','upperarm','uparm'],lado),
    antebraco: necessario(['forearm','lowerarm'],lado),
    mao: necessario(['hand','wrist'],lado),
    dedo: buscar(['handindex1','index01','index1','handmiddle1'],lado),
    coxa: necessario(['upleg','thigh','upperleg'],lado),
    canela: necessario(['leg','shin','calf','lowerleg'],lado),
    pe: necessario(['foot','ankle'],lado),
    ponta: buscar(['toebase','toe','ball'],lado)
  }));
  return {
    quadril: necessario(['hips','pelvis','hip']),
    coluna: necessario(['spine','spine0','spine01']),
    meio: buscar(['spine1','spine001','spine02']),
    peito: buscar(['spine2','spine002','spine03','chest','upperchest']),
    pescoco: buscar(['neck','neck01']),
    cabeca: necessario(['head']), membros
  };
}

// Trabalhamos no espaço do quadril. Cada junta guarda uma rotação relativa
// à pose original, independente dos eixos locais usados pelo exportador.
function junta(osso, anterior = null) {
  const origem = osso.getWorldPosition(new V());
  const base = osso.getWorldQuaternion(new Q());
  const inversa = osso.parent.getWorldQuaternion(new Q()).invert();
  const pos = origem.clone(), giro = new Q(), euler = new T.Euler();
  const elo = anterior && origem.clone().sub(anterior.origem);
  function posicionar() {
    if (anterior) pos.copy(elo).applyQuaternion(anterior.giro).add(anterior.pos);
    return pos;
  }
  function aplicar() {
    const q = osso.quaternion;
    if (anterior) q.copy(anterior.giro).invert().multiply(giro);
    else q.copy(giro);
    q.premultiply(inversa).multiply(base).normalize();
  }
  function girar(x,y,z) {
    posicionar();
    giro.setFromEuler(euler.set(x,y,z,'YXZ'));
    aplicar();
  }
  return { origem, giro, base, pos, posicionar, aplicar, girar };
}

// Cinemática inversa analítica de dois segmentos. A lei dos cossenos
// determina a dobra e o vetor de referência escolhe o lado do cotovelo/joelho.
function cadeia(pai, primeiro, segundo, fim, ponta, sinal, referencia, clavicula) {
  const ombro = clavicula && junta(clavicula,pai);
  const a = junta(primeiro,ombro || pai), b = junta(segundo,a), c = junta(fim,b);
  const ab = b.origem.clone().sub(a.origem), bc = c.origem.clone().sub(b.origem);
  const l1 = ab.length(), l2 = bc.length();
  ab.normalize(); bc.normalize();
  const eixo = new V(), dobra = new V(), segmento = new V();
  const polo = new V(...referencia);
  polo.x *= sinal;
  const eixoFinal = ponta && ponta.getWorldPosition(new V()).sub(c.origem);
  const tamanho = eixoFinal?.length() || 0;
  eixoFinal?.normalize();
  const lateral = ombro && a.origem.clone().sub(ombro.origem).normalize();
  const ajuste = new Q();
  // Deixa a clavícula avançar gradualmente quando o guidão fica longe.
  function posicionar(alvo) {
    if (ombro) {
      ombro.posicionar();
      ombro.giro.copy(pai.giro);
      const distancia = a.posicionar().distanceTo(alvo);
      const avancar = T.MathUtils.clamp((distancia/(l1+l2)-.8)*2.2,0,.81);
      eixo.subVectors(alvo,ombro.pos).normalize();
      segmento.copy(lateral).applyQuaternion(pai.giro);
      ajuste.setFromUnitVectors(segmento,eixo).multiply(pai.giro);
      ombro.giro.slerp(ajuste,avancar);
      ombro.aplicar();
    }
    return a.posicionar();
  }
  const dedos = [];
  // Alguns amigos têm os dedos unidos, outros têm quatro cadeias e polegar.
  for (const dedo of fim.children.filter(o => o.isBone && /index|middle|ring|pinky/i.test(o.name))) {
    let osso = dedo, paiDedo = c;
    for (const angulo of [.42,1.38,2.22]) {
      if (!osso) break;
      paiDedo = junta(osso,paiDedo);
      dedos.push({ juntaDedo:paiDedo, angulo, base:osso===dedo });
      osso = osso.children.find(filho => filho.isBone);
    }
  }
  // A palma vai do pulso à média dos nós dos dedos. Nos modelos com
  // dedos unidos, a cadeia do indicador representa toda a mão.
  const palma=new V(), transversal=new V(0,0,-1);
  const bases=dedos.filter(d=>d.base).sort((a,b)=>a.juntaDedo.origem.z-b.juntaDedo.origem.z);
  for(const d of bases)palma.add(d.juntaDedo.origem).sub(c.origem);
  if(bases.length)palma.divideScalar(bases.length);
  const comprimentoPalma=palma.length();
  if(comprimentoPalma)palma.normalize();
  else palma.copy(eixoFinal||new V(sinal,0,0));
  if(bases.length>1)transversal.subVectors(bases[0].juntaDedo.origem,bases.at(-1).juntaDedo.origem);
  transversal.addScaledVector(palma,-transversal.dot(palma)).normalize();
  const eixoCabo=transversal.clone().multiplyScalar(sinal);
  const normal=new V().crossVectors(eixoCabo,palma);
  const basePalma=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(eixoCabo,palma,normal)).invert();
  const pega=new V(0,-.55,-.835).normalize();
  const alinhar=new Q().setFromAxisAngle(new V(1,0,0),Math.atan2(pega.z,pega.y)).multiply(basePalma);
  const centro=pega.clone().multiplyScalar(T.MathUtils.clamp(comprimentoPalma*.89,.095,.145))
    .addScaledVector(new V(0,-pega.z,pega.y),.046);
  function resolver(alvo, direcao, fechar = 0, punho=null,livre=1) {
    posicionar(alvo);
    eixo.subVectors(alvo,a.pos);
    const d = T.MathUtils.clamp(eixo.length(),Math.abs(l1-l2)+.001,l1+l2-.0001);
    eixo.normalize();
    const x = (l1*l1-l2*l2+d*d)/(2*d);
    const h = Math.sqrt(Math.max(0,l1*l1-x*x));
    dobra.copy(polo).addScaledVector(eixo,-polo.dot(eixo)).normalize();
    segmento.copy(eixo).multiplyScalar(x).addScaledVector(dobra,h);
    a.giro.setFromUnitVectors(ab,segmento.normalize());
    a.aplicar();
    b.posicionar();
    segmento.copy(eixo).multiplyScalar(d-x).addScaledVector(dobra,-h);
    b.giro.setFromUnitVectors(bc,segmento.normalize());
    b.aplicar();
    c.posicionar();
    if(punho){
      // Gira mão e cabo juntos para evitar uma dobra brusca no pulso.
      eixo.copy(pega).applyQuaternion(punho);
      segmento.subVectors(c.pos,b.pos).normalize();
      const angulo=eixo.angleTo(segmento);
      if(angulo>.72){
        dobra.crossVectors(eixo,segmento).normalize();
        ajuste.setFromAxisAngle(dobra,livre*Math.min(.59,angulo-.72));
        punho.premultiply(ajuste);
      }
      c.giro.copy(punho).multiply(alinhar);
    }
    else if (eixoFinal) c.giro.setFromUnitVectors(eixoFinal,direcao.normalize());
    else c.giro.copy(b.giro);
    c.aplicar();
    if (dedos.length) {
      if(punho)eixo.set(1,0,0).applyQuaternion(punho);
      else eixo.set(direcao.z,0,-direcao.x).normalize();
      for (const {juntaDedo,angulo} of dedos) {
        juntaDedo.giro.setFromAxisAngle(eixo,angulo*fechar).multiply(c.giro);
        juntaDedo.aplicar();
      }
    }
    return c.pos;
  }
  return { resolver, posicionar, centro, inicio:a, extremidade:c, comprimento:l1+l2, tamanho };
}

function preparar(modelo, ossos) {
  const corpo = new T.Group();
  corpo.name = 'Piloto';
  corpo.add(modelo);
  corpo.updateMatrixWorld(true);
  const altura = new T.Box3().setFromObject(modelo,true).getSize(new V()).y;
  if (!(altura > 0)) throw new Error('Altura inválida no modelo do piloto.');
  modelo.scale.multiplyScalar(A.altura*A.escala/altura);
  // O eixo lateral do esqueleto alinha a frente do personagem com -Z.
  const [esq,dir] = ossos.membros;
  const lateral = dir.braco.getWorldPosition(new V()).sub(esq.braco.getWorldPosition(new V()));
  modelo.rotateY(Math.atan2(lateral.z,lateral.x));
  modelo.position.sub(ossos.quadril.getWorldPosition(new V()));
  corpo.updateMatrixWorld(true);
  modelo.traverse(o => {
    // A pose muda a cada quadro e o jogador permanece perto da câmera.
    if (!o.isSkinnedMesh) return;
    o.frustumCulled = false;
    // O arquivo veio com metalicidade máxima. Use iluminação difusa na pele
    // e tecido, com preenchimento da própria textura nas áreas de sombra.
    const materiais = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of materiais) {
      if (!mat.isMeshStandardMaterial) continue;
      tecido(o,mat);
    }
  });
  return corpo;
}

const draco = new DRACOLoader().setDecoderPath(
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const loader = new GLTFLoader().setDRACOLoader(draco);
const modelos = new Map();

// Os dois níveis usam os mesmos ossos e a mesma pose de repouso.
function obter(arquivo){
  if(!modelos.has(arquivo)){
    modelos.set(arquivo,loader.loadAsync(arquivo).catch(erro=>{
      console.warn('Falha ao carregar piloto',arquivo,erro);
      return null;
    }));
  }
  return modelos.get(arquivo);
}

function malhaDoPiloto(raiz){
  return raiz.getObjectByProperty('isSkinnedMesh',true);
}

async function carregarModelo(arquivo,rival){
  const hd=arquivo.replace('/personagens/','/pilotos/');
  const leve=arquivo.endsWith('/Zumpa.glb')?'./assets/pilotos/lod/Zumpa.glb':arquivo;
  const base=await obter(rival?leve:hd) || await obter(rival?hd:leve);
  if(!base)throw new Error('Piloto indisponível em ambas as resoluções: '+arquivo);
  const modelo=clone(base.scene);
  const malha=malhaDoPiloto(modelo);
  // Cada rival troca o seu atlas sem alterar o material no cache do GLB.
  malha.material=malha.material.clone();
  const reduzida=malha.geometry,mapaBase=malha.material.map;
  let carregando,detalhada=null,emHD=false;
  const distancias=[0,7,15,23];
  function detalhe(d){
    const limite=distancias[qualidade];
    const perto=limite>0&&d<limite+(emHD?1.5:0);
    if(perto&&!carregando){
      carregando=obter(hd).then(g=>{
        if(!g)return;
        const m=malhaDoPiloto(g.scene);
        const ossos=malha.skeleton.bones;
        if(m.skeleton.bones.length!==ossos.length||
           !m.skeleton.bones.every((b,i)=>b.name===ossos[i].name))return;

        detalhada=m;
      });
    }
    if(!detalhada||perto===emHD)return carregando;
    emHD=perto;
    malha.geometry=perto?detalhada.geometry:reduzida;
    malha.material.map=malha.material.emissiveMap=perto?detalhada.material.map:mapaBase;
  }
  return {modelo,detalhe};
}

// Mede a sola sobre a área de cada pedal uma única vez, na montagem.
// Os alvos ficam no espaço do banco, inclusive quando a moto está girada.
function apoiarNosPedais(modelo,banco,partes) {
  const ateBanco = banco.matrixWorld.clone().invert();
  const local = new T.Matrix4(), ponto = new V();
  const folgas = [Infinity,Infinity];
  modelo.traverse(malha => {
    if (!malha.isSkinnedMesh) return;
    local.multiplyMatrices(ateBanco,malha.matrixWorld);
    for (let j=0;j<malha.geometry.attributes.position.count;j++) {
      malha.getVertexPosition(j,ponto).applyMatrix4(local);
      const i = ponto.x<0 ? 0 : 1;
      const pedal = banco.userData.lados[i].pe;
      if (Math.abs(ponto.x-pedal.x)<.07 && Math.abs(ponto.z-pedal.z)<.044) {
        folgas[i] = Math.min(folgas[i],ponto.y-pedal.y);
      }
    }
  });
  folgas.forEach((folga,i) => {
    if (Math.abs(folga)<.05) partes[i].tornozelo.y -= folga;
  });
}

// Trabalha na pose de repouso, antes da animação. A cabeça destacada
// usa a origem da articulação em vez da origem do personagem inteiro.
function raspadoMussi(mat,cabeca=false){
  const anterior=mat.onBeforeCompile;
  mat.customProgramCacheKey=()=>cabeca?'mussi-cabeca-1':'mussi-piloto-1';
  mat.onBeforeCompile=function(shader,render){
    anterior.call(this,shader,render);
    const origem=cabeca?'vec3(0.,157.4,0.)':'vec3(0.,461.,-60.)';
    shader.vertexShader='varying vec3 couro;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      couro=position*100000.0-${origem};`);
    shader.fragmentShader='varying vec3 couro;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`#include <map_fragment>
      float frente=couro.z, altura=-couro.y;
      float nuca=1.0-smoothstep(-33.,-5.,frente);
      float limite=77.+38.*nuca-18.*smoothstep(10.,41.,frente)-24.*smoothstep(40.,68.,frente);
      float mascara=1.-smoothstep(limite-10.,limite+8.,altura);
      float sombra=1.-smoothstep(limite-25.,limite+3.,altura);
      float ruido=fract(52.982*fract(dot(floor(couro*1.55),vec3(.06711,.00584,.037))));
      vec3 tomPele=vec3(.54,.268,.168);
      vec3 raspado=mix(tomPele,vec3(.387,.223,.163),sombra);
      raspado*=.95+.10*ruido+.075*smoothstep(-12.,52.,frente);
      diffuseColor.rgb=mix(diffuseColor.rgb,raspado,mascara*.94);
      `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance=mix(totalEmissiveRadiance,raspado*.065,mascara);`);
  };
}

// Uma máscara compartilhada. As coordenadas de repouso acompanham os ossos
// e independem do atlas escolhido pelo nível de detalhe do piloto.
let padraoGotas;
function prepararRoupa(malha,corpo,mussi){
  if(!padraoGotas){
    const tela=document.createElement('canvas');
    tela.width=tela.height=256;
    const ctx=tela.getContext('2d');
    ctx.fillStyle='white';
    for(let i=0;i<32;i++){
      const x=Math.random()*256,y=Math.random()*256;
      for(let j=0;j<18;j++){
        const r=j===0?6+Math.random()*7:1+Math.random()*3;
        ctx.beginPath();
        ctx.ellipse(x+(Math.random()-.5)*42,y+(Math.random()-.5)*56,r,r*1.4,.32,0,Math.PI*2);
        ctx.fill();
      }
    }
    padraoGotas=new T.CanvasTexture(tela);
    padraoGotas.wrapS=padraoGotas.wrapT=T.RepeatWrapping;
  }
  corpo.residuos=new T.Vector2();
  const mat=malha.material,anterior=mat.onBeforeCompile;
  malha.geometry.computeBoundingBox();
  const box=malha.geometry.boundingBox;
  const medidas=new T.Vector3(box.min.y,1/(box.max.y-box.min.y),Math.random());
  mat.customProgramCacheKey=()=>mussi?'roupa-mussi':'roupa';
  mat.onBeforeCompile=function(s,render){
    anterior.call(this,s,render);
    s.uniforms.residuos={value:corpo.residuos};
    s.uniforms.medidas={value:medidas};
    s.uniforms.padraoGotas={value:padraoGotas};
    s.vertexShader='uniform vec3 medidas; varying vec3 roupa;\n'+s.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
      roupa=vec3(position.x*medidas.y+medidas.z,(position.y-medidas.x)*medidas.y,position.z*medidas.y);`);
    s.fragmentShader='uniform vec2 residuos; uniform sampler2D padraoGotas; varying vec3 roupa;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      if(residuos.x+residuos.y>0.0){
        float tecidoLimite=smoothstep(.16,.32,roupa.y)*(1.-smoothstep(.76,.81,roupa.y));
        vec2 uvGota=vec2(roupa.x+roupa.z*.55,roupa.y)*2.65;
        float sangue=texture2D(padraoGotas,uvGota).a;
        float oleo=texture2D(padraoGotas,uvGota.yx+.37).a;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.002,.003),tecidoLimite*sangue*sqrt(residuos.x));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.002,.003,.005),tecidoLimite*oleo*sqrt(residuos.y));
      }`);
  };
}

export async function carregarPersonagem(arquivo, banco, cena, rival=false) {
  const {modelo,detalhe} = await carregarModelo(arquivo,rival);
  const o = localizarOssos(modelo);
  // As peças do Blender estão no espaço de repouso do FBX, com origem
  // na junta. Guarde a orientação antes de alinhar o piloto ao banco.
  modelo.updateMatrixWorld(true);
  const pecas = new Map();
  function registrar(osso,nome){
    pecas.set(osso,{nome,inversa:osso.getWorldQuaternion(new Q()).invert()});
  }
  registrar(o.cabeca,'Head');
  for(const m of o.membros){
    const lado=m.sinal<0?'Left':'Right';
    registrar(m.braco,lado+'Arm');
    registrar(m.antebraco,lado+'ForeArm');
    registrar(m.coxa,lado+'UpLeg');
    registrar(m.canela,lado+'Leg');
  }
  const escalaOriginal=modelo.scale.x;
  const corpo = preparar(modelo,o);
  const mussi=arquivo.endsWith('/Mussi.glb');
  if(mussi)raspadoMussi(malhaDoPiloto(modelo).material);
  corpo.robo=arquivo.endsWith('/Marcelo.glb');
  prepararRoupa(malhaDoPiloto(modelo),corpo,mussi);
  const escalaPeca=modelo.scale.x/escalaOriginal;
  corpo.pecasPiloto=pecas;
  const pecasProntas=obter(arquivo.replace('/personagens/','/membros/')).then(g=>{
    if(!g)return;
    for(const parte of pecas.values()){
      const original=g.scene.getObjectByName(parte.nome);
      if(!original)continue;
      const visual=parte.visual=original.clone();
      visual.scale.setScalar(escalaPeca);
      visual.traverse(m=>{
        if(!m.isMesh)return;
        if(corpo.robo && m.material.name==='Corte')m.material.color.setHex(0x090a0d);
        if(mussi && parte.nome==='Head' && m.material.map){
          m.material=m.material.clone();
          raspadoMussi(m.material,true);
        }
        m.material.metalness=0;
        m.material.roughness=.84;
        if(m.material.map){
          m.material.emissiveMap=m.material.map;
          m.material.emissive.setScalar(.065);
        }
      });
    }
  });
  const quadril = junta(o.quadril);
  const coluna = junta(o.coluna,quadril);
  const meio = o.meio && junta(o.meio,coluna);
  const peito = o.peito && junta(o.peito,meio || coluna);
  const topo = peito || meio || coluna;
  const pescoco = o.pescoco && junta(o.pescoco,topo);
  const cabeca = junta(o.cabeca,pescoco || topo);
  const {modelo:ficha,lados} = banco.userData;
  const pose = ficha ? POSTURAS[ficha.categoria] : A;
  const offset = new V(...A.offsetPosicao);
  const partes = o.membros.map((m,i) => {
    const s = m.sinal;
    const espelhar = valores => new V(s*valores[0],valores[1],valores[2]).sub(offset);
    const braco = cadeia(topo,m.braco,m.antebraco,m.mao,m.dedo,s,pose.cotovelo,m.ombro);
    const perna = cadeia(quadril,m.coxa,m.canela,m.pe,m.ponta,s,pose.joelho);
    const pulso = espelhar(A.pulso), tornozelo = espelhar(A.tornozelo);
    if (lados) {
      // As referências no GLB ficam na palma e na sola, os ossos no pulso
      // e tornozelo. A compensação varia com o tamanho da mão e do pé.
      const palma = T.MathUtils.clamp(braco.tamanho*.79,.073,.125);
      pulso.copy(lados[i].mao).add(new V(-s*.01,.032,palma));
      tornozelo.copy(lados[i].pe);
      if (pose===POSTURAS.vespa) tornozelo.add(new V(s*.012,perna.tamanho*.62,.084));
      else tornozelo.add(new V(s*.018,perna.tamanho*.4,perna.tamanho*.31));
    }
    return {
      s, mao:m.mao, escalaMao: m.mao.getWorldScale(new V()).x, pulso, tornozelo, braco, perna
    };
  });
  function inclinarTronco(flexao,torcao,inclinar,abrir=0) {
    quadril.girar(rad(pose.quadril),abrir*.24,abrir*.22);
    coluna.girar(flexao*.78,torcao*.42,inclinar*.55);
    meio?.girar(flexao*.91,torcao*.72,inclinar*.76);
    peito?.girar(flexao,torcao,inclinar);
  }
  let tronco = pose.tronco + (ficha?.ajusteTronco || 0);
  let balanco = 1;
  if (lados) {
    const perna = partes[0].perna;
    offset.set(0, .106*perna.comprimento-perna.inicio.origem.y, 0);
    for (const p of partes) {
      p.pulso.sub(offset);
      p.tornozelo.sub(offset);
    }
    if (pose===POSTURAS.vespa) {
      // O pedal direito está mais baixo. Compensa o alcance dos pilotos de
      // pernas curtas na cópia do esqueleto, sem deslocar o quadril do banco.
      const giro = new Q().setFromAxisAngle(new V(1,0,0),rad(pose.quadril));
      const fator = Math.max(1,...partes.map(p => {
        const inicio = p.perna.inicio.origem.clone().applyQuaternion(giro);
        return inicio.distanceTo(p.tornozelo)/(.98*p.perna.comprimento);
      }));
      if (fator>1) o.membros.forEach((m,i) => {
        m.canela.position.multiplyScalar(fator);
        m.pe.position.multiplyScalar(fator);
        partes[i].perna = cadeia(quadril,m.coxa,m.canela,m.pe,m.ponta,m.sinal,pose.joelho);
      });
    }
    // Calibração executada apenas ao montar este par piloto/moto.
    // A menor flexão que alcança as duas manoplas preserva o estilo da moto.
    function alcanca(inclinacao,torcao=0,folga=.976) {
      inclinarTronco(rad(tronco),torcao,inclinacao);
      return partes.every(({braco,pulso}) =>
        braco.posicionar(pulso).distanceTo(pulso) < braco.comprimento*folga);
    }
    while (tronco > -58 && !(alcanca(-.15) && alcanca(.15))) tronco--;
    // Reserva alcance para a mão de apoio durante o golpe em curva.
    // Mantém o movimento integral do braço ou da perna que ataca.
    function apoia(s) {
      const limite = s*(.132+.16*balanco);
      return alcanca(limite,s*.36*balanco,.99) && alcanca(limite,-s*.13*balanco,.99);
    }
    while (balanco > 0 && !(apoia(1) && apoia(-1))) balanco = Math.max(0,balanco-.1);
  }
  let particulas;
  const armas = new Map();
  const ponto = new V(), inversaMao = new Q(), orientacao = new Q();
  let arma = null, ladoArma = 1;

  function equipar(tipo,coletou=true) {
    arma?.removeFromParent();
    arma = null;
    if (!tipo) return;
    if (coletou) particulas ??= criarParticulas(cena);
    if (!armas.has(tipo)) armas.set(tipo,criarArma(tipo));
    arma = armas.get(tipo);
    ladoArma = 1;
    // Atualiza a pose já no quadro da coleta.
    atualizar(0,curva,null);
    if (coletou) particulas.emitir(arma.getWorldPosition(ponto),0x30ffe6);
  }
  function quebrar(cor) {
    if (arma) particulas.emitir(arma.getWorldPosition(ponto),cor);
  }

  // Compensa a orientação de repouso e a escala do GLB. O cabo é filho
  // direto do osso e permanece na palma mesmo com a moto inclinada.
  function empunhar(parte) {
    const {mao,braco,escalaMao,s} = parte;
    if (arma.parent !== mao) mao.add(arma);
    const juntaMao = braco.extremidade;
    inversaMao.copy(juntaMao.giro).multiply(juntaMao.base).invert();
    const tamanho = Math.max(.88,alcance);


    arma.quaternion.copy(inversaMao).multiply(orientacao);
    arma.position.copy(braco.centro).applyQuaternion(orientacao).applyQuaternion(inversaMao).divideScalar(escalaMao);
    arma.scale.set(s*tamanho,tamanho,tamanho).divideScalar(escalaMao);
    arma.visible = !queda;
  }
  const alvo = new V(), direcao = new V(), destino = new V();
  // A ponta cruza o guidão para dentro. O centro do cabo fica sobre a
  // manopla, com uma pequena folga para a mão que continua pilotando.
  const repouso=new Q().setFromEuler(new T.Euler(.58,0,Math.PI,'ZXY'));
  const erguida=new Q(), arcoArma=new Q(), euler=new T.Euler();
  for(const p of partes){
    const apoio=lados ? lados[p.s<0?0:1].mao.clone().sub(offset) : p.pulso.clone();
    apoio.y+=.052;
    apoio.z-=.034;
    p.apoioArma=apoio.sub(p.braco.centro.clone().applyQuaternion(repouso));
  }
  let relogio=0, curva=0, queda=null, alcance=1;

  function montar() {
    queda?.liberar();
    queda=null;
    banco.add(corpo);
    corpo.visible=true;
    corpo.position.copy(offset);
    corpo.quaternion.identity();
    corpo.scale.setScalar(1);
    relogio=curva=0;
    // A cinemática de pilotagem reescreve todas as juntas simuladas.
    atualizar(0,0,null);
  }
  function cair(fisica,evento) {
    if (queda) return;
    particulas?.limpar();
    if (arma) arma.visible=false;
    queda=fisica.ativar(corpo,o,evento);
  }

  // No espaço do quadril os apoios fixos andam no sentido oposto ao corpo.
  // Limita a subida pela distância que o pé de apoio e as mãos alcançam.
  const eixoX = new V(1,0,0);
  const deslocamento = new V(), apoio = new V(), calcanhar = new V(), ponta = new V();
  function limitarSubida(cadeia,ponto) {
    alvo.copy(ponto).sub(deslocamento);
    apoio.subVectors(cadeia.posicionar(alvo),ponto);
    const dx=apoio.x+deslocamento.x, dz=apoio.z+deslocamento.z;
    const margem=(cadeia.comprimento*.998)**2-dx*dx-dz*dz;
    if (apoio.y+deslocamento.y>0) {
      const limite=Math.sqrt(Math.max(0,margem))-apoio.y;
      deslocamento.y=Math.min(deslocamento.y,Math.max(0,limite));
    }
  }

  function atualizar(dt,inclinacao,ataque) {
    if (queda) return;
    particulas?.atualizar(dt);
    const { lado = 0, fase = 0, tipo } = ataque || {};
    const chute = tipo === 'chute';
    const soco = tipo === 'soco';
    if (tipo === 'arma') ladoArma = lado;
    relogio += dt;
    curva = T.MathUtils.damp(curva,inclinacao,9,dt);
    const golpe = suavizar(fase/.36)*suavizar((1-fase)/.44);
    const vibracao = .009*Math.sin(relogio*31) + .013*Math.sin(relogio*4);
    // Primeiro sobe no pedal, depois abre o quadril. A extensão coincide
    // com o intervalo de contato (.32 a .61) e termina antes de sentar.
    const subir = chute ? suavizar(fase/.32)*suavizar((1-fase)/.33) : 0;
    const abrir = chute ? suavizar((fase-.035)/.26)*suavizar((.93-fase)/.29) : 0;
    const estender = chute ? suavizar((fase-.15)/.23)*suavizar((.81-fase)/.23) : 0;
    // O ombro inicia o giro, o cotovelo abre e o pulso acompanha por último.
    const armado=tipo==='arma' && arma;
    const pesado=ataque?.arma==='chave'||ataque?.arma==='caibro';
    const prepararGolpe=armado ? suavizar(fase/.19)*suavizar((.46-fase)/.27) : 0;
    const varrer=armado ? suavizar((fase-.10)/.31)*suavizar((.83-fase)/.28) : 0;
    const seguir=armado ? suavizar((fase-.38)/.28)*suavizar((1-fase)/.34) : 0;
    const inclinar = curva*(ficha?.categoria === 'vespa' ? .13 : .18) + vibracao
      + lado*(chute ? .22*abrir : armado ? (.08*prepararGolpe-.18*varrer-.09*seguir)*balanco : -golpe*.16*balanco);
    const flexao = rad(tronco) + vibracao - subir*rad(tronco < -45 ? 5 : 13);
    const torcao = lado*(chute ? -.15*abrir : armado ? (.28*prepararGolpe-.08*varrer-.31*seguir)*balanco : golpe*(soco ? -.27 : -.36)*balanco);
    inclinarTronco(flexao,torcao,inclinar,lado*abrir);
    pescoco?.girar(flexao*.42,torcao,inclinar*(1-.35*subir));
    cabeca.girar(rad(pose.cabeca)+vibracao*1.5,torcao*1.36,inclinar*(.55-.35*subir));
    deslocamento.set(0,0,0);
    if (subir>0) {
      const suporte=partes[lado===1 ? 0 : 1];
      deslocamento.set(lado*(.082*estender-.035*subir),.255*subir,-.115*subir);
      calcanhar.copy(suporte.tornozelo);
      if (pose===POSTURAS.vespa) {
        // Na plataforma baixa da Vespa, subir na ponta do pé mantém
        // o contato sem alongar a canela, sobretudo no apoio direito.
        deslocamento.x=-lado*.045*subir;
        ponta.set(suporte.s*.1,-pose.bota,-1).setLength(suporte.perna.tamanho);
        calcanhar.add(ponta);
        ponta.applyAxisAngle(eixoX,-.68*subir);
        calcanhar.sub(ponta);
      }
      limitarSubida(suporte.perna,calcanhar);
      // A clavícula acompanha o pulso. Refina o limite após o primeiro ajuste.
      for (let i=0;i<2;i++) for (const p of partes) limitarSubida(p.braco,p.pulso);
    }
    corpo.position.copy(offset).add(deslocamento);

    for (const parte of partes) {
      const {s,perna,braco,pulso,tornozelo} = parte;
      const ataca = lado === s && golpe > 0;
      const segura = arma && ladoArma === s;
      alvo.copy(tornozelo).sub(deslocamento);
      direcao.set(s*.1,-(pose.bota ?? .52),-1);
      if (subir>0 && !ataca && pose===POSTURAS.vespa) {
        alvo.copy(calcanhar).sub(deslocamento);
        direcao.copy(ponta);
      }
      if (chute && ataca) {
        // Recolhe a bota sob o joelho, empurra com o calcanhar e recolhe
        // antes de voltar ao pedal. A perna nunca ultrapassa seu comprimento.
        const comprimento=perna.comprimento;
        alvo.lerp(destino.set(s*.5,-.33,-.19),abrir);
        const anca=perna.posicionar(alvo);
        destino.set(s*.986,-.12,-.07).multiplyScalar(comprimento).add(anca);
        alvo.lerp(destino,estender);
        direcao.lerp(destino.set(s*.22,.35,-1),abrir);
      }
      perna.resolver(alvo,direcao);
      alvo.copy(pulso).sub(deslocamento);
      direcao.set(s*.08,-.32,-1);
      let livre=0;
      if (segura) {
        const ombro=braco.posicionar(parte.apoioArma);
        // Eleva primeiro o cotovelo e empurra a mão à frente. A volta
        // passa pela guarda alta, evitando cruzar a moto com a ponta baixa.
        const levantar=armado ? suavizar(fase/.21)*suavizar((1-fase)/.19) : 0;
        const avancar=armado ? suavizar((fase-.12)/.22)*suavizar((.89-fase)/.22) : 0;
        const giro=suavizar((fase-.18)/.49);
        const arco=-1.21+2.16*giro;
        const raio=.76+.20*varrer;
        alvo.copy(parte.apoioArma);
        destino.set(s*.36,pesado ? .08 : .15,-.79).multiplyScalar(braco.comprimento).add(ombro);
        alvo.lerp(destino,levantar);
        destino.set(s*raio*Math.cos(arco),.14-.27*giro-.15*seguir,raio*Math.sin(arco));
        alvo.lerp(destino.multiplyScalar(braco.comprimento).add(ombro),avancar);
        // O pulso acompanha o ombro com atraso, mantendo o cabo na palma.
        const atraso=pesado ? .04 : .022;
        const levantarPonta=armado ? suavizar((fase-.018)/.21)*suavizar((1-fase)/.15) : 0;
        livre=armado ? suavizar((fase-.15)/.23)*suavizar((.85-fase)/.24) : 0;
        const angulo=-1.39+2.55*suavizar((fase-.17-atraso)/.51);
        const elevacao=.58-.36*varrer-.62*seguir;
        erguida.setFromEuler(euler.set(-.55,s*1.55,s*.83,'YXZ'));
        arcoArma.setFromEuler(euler.set(0,-s*angulo,s*elevacao,'YXZ'));
        // Termine a rotação lateral antes de deitar a arma sobre o guidão.
        // Interpolar primeiro a guarda impede que o pulso inverta o giro.
        erguida.slerp(arcoArma,livre);
        orientacao.copy(erguida).slerp(repouso,1-levantarPonta);
      } else if (ataca && soco) {
        const ombro = braco.posicionar(pulso);
        destino.set(s*Math.cos(-.06),.02,Math.sin(-.06));
        alvo.lerp(destino.multiplyScalar(braco.comprimento*.986).add(ombro),golpe);
        direcao.lerp(destino.set(s*Math.cos(-.06),.02,Math.sin(-.06)),golpe);
      }
      braco.resolver(alvo,direcao,segura ? 1.51 : soco && ataca ? 1+golpe*.62 : 1,segura ? orientacao : null,livre);
      if (segura) empunhar(parte);
    }
  }
  function reiniciar() {
    equipar(null);
    particulas?.limpar();
    montar();
  }
  reiniciar();
  // Atualiza também a matriz de bind da malha antes de medir o topo da cabeça.
  banco.updateWorldMatrix(true,false);
  corpo.updateMatrixWorld(true);
  if (pose===POSTURAS.vespa) {
    apoiarNosPedais(modelo,banco,partes);
    atualizar(0,0,null);
    corpo.updateMatrixWorld(true);
  }
  const altura = new T.Box3().setFromObject(modelo,true).max.y;
  return { corpo, altura, detalhe, pecasProntas, atualizar, reiniciar, equipar, quebrar, cair, montar, get caindo() { return !!queda; },
    get focoQueda() { return queda?.foco; },
    descartar() {
      queda?.liberar();
      if(mussi)pecas.get(o.cabeca).visual?.traverse(m=>{
        if(m.isMesh && m.material.map)m.material.dispose();
      });
      corpo.removeFromParent();
      particulas?.descartar();
      malhaDoPiloto(modelo).material.dispose();
      modelo.traverse(obj => obj.skeleton?.dispose());
    },
    enquadrar(aspecto) { alcance = T.MathUtils.clamp(aspecto*1.44,.5,1); } };
}
