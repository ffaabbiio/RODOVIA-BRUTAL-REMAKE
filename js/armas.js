import {nivel} from './qualidade.js';
import * as T from 'three';
import { ARMAS } from './config.js';
import { formas } from './formas.js';

// Todas as peças apontam para +X e têm a origem no centro da empunhadura.
// Reutilizamos a mesma geometria na mão e nas cópias flutuantes da pista.
const modelos = new Map();
const ferro=0x45484b, aco=0xc1c7c9, couro=0x30251f;
function construir(tipo) {
  const f=formas();
  const haste=(cor,x1,x2,r,r2=r,n=14)=>f.tubo(cor,[x1,0,0],[x2,0,0],r,r2,n);
  function perfil(cor,pontos,espessura,bisel=.007,z=0){
    const contorno=new T.Shape(pontos.map(([x,y])=>new T.Vector2(x,y)));
    const geo=new T.ExtrudeGeometry(contorno,{depth:espessura,bevelThickness:bisel,
      bevelSize:bisel,bevelSegments:2,steps:1});
    f.incluir(geo,cor,0,0,z-espessura/2);
  }
  function punho(inicio,fim,r,cor){
    haste(cor,inicio,fim,r);
    for(let i=0;i<11;i++){
      f.incluir(new T.TorusGeometry(r,.0025,4,12),0x171819,inicio+(fim-inicio)*(i+.5)/11,0,0,0,1.48,0);
    }
  }
  switch(tipo){
    case 'bastao': {
      // Perfil torneado contínuo, pomo, fita enrolada e duas faixas pintadas.
      const curva=[[-.149,0],[-.149,.036],[-.142,.043],[-.125,.043],[-.11,.028],
        [.16,.026],[.32,.029],[.48,.038],[.65,.052],[.78,.059],[.998,.059],
        [1.015,.056],[1.028,.046],[1.032,.032],[1.032,0]];
      f.incluir(new T.LatheGeometry(curva.map(([x,r])=>new T.Vector2(r,x)),20),0xd6a16a,0,0,0,0,0,-Math.PI/2);
      punho(-.105,.205,.029,couro);
      haste(0x9e3222,.206,.225,.031);
      haste(0x67231d,.785,.821,.060);
      haste(0x67231d,.835,.844,.060);
      f.oval(0x6a391e,.62,0,.051,.077,.017,.004);
      break;
    }
    case 'cabra': {
      const tinta=0x9d3028;
      haste(tinta,-.108,.15,.032,.032,8);
      haste(tinta,.15,.79,.032,.034,8);
      perfil(aco,[[-.1,.026],[-.222,-.035],[-.224,-.047],[-.1,-.026]],.056,.004);
      punho(-.09,.164,.036,0x292b2d);
      haste(ferro,.165,.18,.037);
      const curva=new T.CatmullRomCurve3([[.78,0],[.87,-.015],[.929,-.084],[.915,-.17],[.84,-.214]]
        .map(([x,y])=>new T.Vector3(x,y,0)));
      f.incluir(new T.TubeGeometry(curva,18,.034,8,false),tinta,0,0,0);
      for(const s of [-1,1]){
        perfil(ferro,[[.86,-.19],[.782,-.208],[.71,-.245],[.72,-.26],[.807,-.244],[.85,-.242]],.029,.004,s*.021);
        f.caixa(aco,.722,-.247,s*.025,.035,.016,.034,0,0,.41);
      }
      break;
    }
    case 'chave': {
      // Corpo forjado, olhal vazado e mordente móvel com rosca aparente.
      perfil(0x949fa5,[[-.074,.041],[.48,.052],[.625,.087],[.71,.047],[.71,-.058],[.5,-.055],[-.074,-.041]],.045);
      f.incluir(new T.TorusGeometry(.047,.021,8,20),aco,-.12,0,0);
      for(const s of [-1,1]){
        perfil(0x535d60,[[.015,.024],[.49,.029],[.535,0],[.49,-.029],[.015,-.024],[-.008,0]],.003,.003,s*.03);
      }
      perfil(aco,[[.55,.048],[.612,.119],[.765,.182],[.909,.167],[.966,.115],[.965,.090],[.778,.09],[.743,.047],[.732,-.104],[.62,-.08]],.082,.009);
      perfil(0xadb5ba,[[.736,.04],[.78,.04],[.78,-.057],[.93,-.057],[.947,-.104],[.832,-.153],[.738,-.137]],.087);
      f.caixa(ferro,.676,.006,0,.104,.126,.101);
      for(let i=0;i<7;i++)f.tubo(i%2?ferro:aco,[.676,-.05+i*.016,0],[.676,-.036+i*.016,0],.055,.055,14);
      for(const s of [-1,1])for(let i=0;i<6;i++)f.caixa(ferro,.80+i*.021,s>0?.081:-.049,s*.049,.004,.021,.004);
      break;
    }
    case 'caibro': {
      perfil(0xa46a3e,[[-.18,-.052],[.08,-.052],[.22,-.052],[1.145,-.052],[1.185,-.033],[1.121,-.018],[1.156,.008],[1.102,.018],[1.17,.057],[.22,.057],[.08,.057],[-.18,.057]],.078,.005);
      for(const s of [-1,1]){
        for(let i=0;i<3;i++)f.oval(i===1?0x59321b:0x80502c,.53+i*.009,.015,s*.045,.065-i*.019,.019-i*.005,.0015);
        for(const x of [.27,.97])f.tubo(ferro,[x,0,s*.044],[x,0,s*.05],.012,.015,8);
      }
      break;
    }
    default:throw new Error('Arma desconhecida: '+tipo);
  }
  const metal=tipo==='chave'||tipo==='cabra';
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:metal ? .52 : .035,roughness:metal ? .36 : .65});
  // Veios e pequenas marcas permanecem no espaço local da peça durante o giro.
  mat.customProgramCacheKey=()=>metal?'acoEscovado':'madeira';
  mat.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 localArma;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlocalArma=position;');
    s.fragmentShader='varying vec3 localArma;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 pArma=localArma;
      float faixaArma=(pArma.y+.38*pArma.z)*405.+2.8*sin(pArma.x*5.+pArma.y*28.);
      float veioArma=sin(faixaArma+1.4*sin(faixaArma*.42+pArma.x*8.));
      diffuseColor.rgb*=1.+${metal?'0.042':'0.16'}*veioArma/(1.+fwidth(faixaArma));
    `);
  };
  const modelo=f.malha(mat);
  // Estreita só a pega, preservando o comprimento e a cabeça da arma.
  const pos=modelo.geometry.attributes.position;
  const fator={bastao:.9,cabra:.78,chave:.7,caibro:.59}[tipo];
  for(let i=0;i<pos.count;i++){
    const x=tipo==='caibro' ? pos.getX(i) : Math.abs(pos.getX(i));
    const k=T.MathUtils.lerp(fator,1,T.MathUtils.smoothstep(x,.09,.22));
    pos.setXYZ(i,pos.getX(i),pos.getY(i)*k,pos.getZ(i)*k);
  }
  modelo.name=ARMAS[tipo].nome;
  modelo.castShadow=true;
  return modelo;
}
export function criarArma(tipo) {
  if (!modelos.has(tipo)) modelos.set(tipo,construir(tipo));
  return modelos.get(tipo).clone();
}

// Uma textura radial com dois aros e brilho difuso. Toda a aura ocupa um plano.
function texturaAura() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128,128,0,128,128,128);
  g.addColorStop(0,'#21fffab0');
  g.addColorStop(.51,'#12b9ff55');
  g.addColorStop(.7,'#00ffcdb0');
  g.addColorStop(.735,'#ffffff');
  g.addColorStop(.78,'#20eaffaa');
  g.addColorStop(1,'#00faff00');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,256,256);
  ctx.strokeStyle = '#adfff7';
  ctx.lineWidth = 4;
  ctx.setLineDash([27,12]);
  ctx.beginPath();
  ctx.arc(128,128,108,0,Math.PI*2);
  ctx.stroke();
  const mapa = new T.CanvasTexture(c);
  mapa.colorSpace = T.SRGBColorSpace;
  return mapa;
}

export function criarColetavel() {
  const raiz = new T.Group(), giro = new T.Group();
  const anel = new T.Mesh(new T.PlaneGeometry(2.64,2.64),new T.MeshBasicMaterial({
    map:texturaAura(), blending:T.AdditiveBlending, transparent:true, depthWrite:false
  }));
  anel.rotation.x = -Math.PI/2;
  anel.position.y = .03;
  const brilho = new T.Mesh(new T.CylinderGeometry(.82,.94,1.72,20,1,true),
    new T.MeshBasicMaterial({color:0x25ffdd,transparent:true,opacity:.105,depthWrite:false,blending:T.AdditiveBlending}));
  brilho.position.y = .86;
  raiz.add(anel,brilho,giro);
  const opcoes = Object.keys(ARMAS);
  const modelos = opcoes.map(tipo => {
    const m = criarArma(tipo);
    m.rotation.z = .88;
    m.scale.setScalar(1.42);
    m.position.set(-.36,-.43,0);
    giro.add(m);
    return m;
  });
  let tipo;
  function sortear() {
    const i = Math.floor(Math.random()*opcoes.length);
    tipo = opcoes[i];
    modelos.forEach((m,j) => m.visible = j===i);
  }
  function animar(t) {
    giro.position.y = 1.12+Math.sin(t*4)*.108;
    giro.rotation.y = t*2.65;
    anel.rotation.z = t;
    anel.scale.setScalar(1+.064*Math.sin(t*6));
  }
  return { raiz, animar, sortear, get tipo() { return tipo; } };
}

// Um lote de fragmentos reutilizado para coleta e quebra. As posições
// são calculadas a partir da origem do evento, sem criar objetos por quadro.
export function criarParticulas(cena) {
  const total = 46;
  const lote = new T.InstancedMesh(new T.BoxGeometry(1,1,1),
    new T.MeshBasicMaterial(),total);
  lote.setColorAt(0,new T.Color());
  lote.userData.aquecer=true;
  lote.visible = false;
  lote.frustumCulled = false;
  cena.add(lote);
  const centro = new T.Vector3(), peca = new T.Object3D(), tinta = new T.Color();
  let idade = 0;
  function emitir(pos,cor) {
    lote.count=[12,22,32,46][nivel];
    centro.copy(pos);
    idade = 0;
    for (let i=0;i<lote.count;i++) lote.setColorAt(i,tinta.setHex(i%3 ? cor : 0xfff5cb).multiplyScalar(3.5));
    lote.instanceColor.needsUpdate = true;
    lote.visible = true;
    atualizar(0);
  }
  function atualizar(dt) {
    if (!lote.visible) return;
    idade += dt;
    const escala = Math.max(0,1-idade/.48);
    if (!escala) { lote.visible = false; return; }
    for (let i=0;i<lote.count;i++) {
      const a = i*2.4, r = idade*(1.5+i%5);
      peca.position.set(centro.x+r*Math.cos(a), centro.y+idade*(i%7-1-7*idade),
        centro.z+r*Math.sin(a)+idade*1.8);
      peca.rotation.set(a+idade*8,a,idade*14);
      peca.scale.set(.024*escala,.032*escala,(.1+.022*(i%7))*escala);
      peca.updateMatrix();
      lote.setMatrixAt(i,peca.matrix);
    }
    lote.instanceMatrix.needsUpdate = true;
  }
  return { emitir, atualizar, limpar() { lote.visible = false; },
    descartar() {
      lote.removeFromParent();
      lote.dispose();
      lote.geometry.dispose();
      lote.material.dispose();
    }
  };
}
