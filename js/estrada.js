import {alcance, cobertura, aplicarDither, suavizarBorda} from './transicao.js';
import {criarEstados} from './estados.js';
import {criarCapivara} from './capivara.js';
import {ESTADOS,temaDoNivel} from './config.js';
import {criarOcorrencias} from './ocorrencias.js';
import { criarTransito } from './transito.js';
import { criarBonus } from './bonus.js';
import {criarCarro,criarUtilitario} from './carros.js';
import {criarFrota} from './frota.js';
import {pavimento} from './materiais.js';
import {nivel as qualidade,ajustarMapa} from './qualidade.js';
import {criarEntorno} from './entorno.js';
import * as T from 'three';
import { PISTA as P, ARMAS, COMBATE, RAMPA, RAMPA_ALTA, tempoAteTeto, NIVEIS_DIFICULDADE, velocidadeBase } from './config.js';
import { criarColetavel } from './armas.js';
import { formas, sombra } from './formas.js';

const borda = P.faixas * P.larguraFaixa / 2;
const margem = borda + P.acostamento;
const fim = (P.trechos - 3) * P.trecho;
const luzPropria = new T.MeshBasicMaterial({ vertexColors: true });
const fosco = new T.MeshStandardMaterial({roughness:.81, vertexColors: true, side: T.DoubleSide });
let curvas=1, relevo=1;
const asfaltoBase = new T.MeshStandardMaterial();
const luzCarro = new T.MeshBasicMaterial({vertexColors:true});

// A textura reúne as faixas, marcas dos pneus e zebras em uma única superfície.
function asfalto() {
  const tela = document.createElement('canvas');
  const n = tela.width = tela.height = 1024;
  const ctx = tela.getContext('2d');
  let estado=392;
  const rand=()=>((estado=Math.imul(estado,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<1350;i++){
    const x=rand()*n;
    const t=Math.abs((x/n-.5)*2*margem);
    const sulco=Math.abs(t-P.larguraFaixa*(Math.floor(t/P.larguraFaixa)+.5));
    ctx.fillStyle=t>borda?'#b2997514':Math.abs(sulco-.84)<.24?'#0a101422':'#00000005';
    ctx.fillRect(x,0,rand()*3,n);
  }
  for(let j=0;j<6;j++){
    let x=rand()*n,y=rand()*n;
    ctx.beginPath();ctx.moveTo(x,y);
    for(let i=0;i<39;i++)ctx.lineTo(x+=rand()*8-3,y+=rand()*6-1);
    ctx.strokeStyle='#090c1077';ctx.stroke();
  }
  ctx.scale(n/(2*margem),n/P.trecho);
  ctx.translate(margem,0);
  for (const lado of [-1,1]) {
    ctx.fillStyle = '#fff1d7';
    ctx.fillRect(lado*P.larguraFaixa-.087,0,.174,5.1);
    ctx.fillStyle = '#ffbf13';
    ctx.fillRect(lado*.165-.091,0,.182,P.trecho);
    ctx.fillStyle = '#fff1d7';
    ctx.fillRect(lado*borda-.095,0,.19,P.trecho);
    ctx.fillRect(lado*(borda+.215)-.028,0,.056,P.trecho);
    for (let i=0; i<4; i++) {
      ctx.fillStyle = i%2 ? '#ff4b3b' : '#fff1cf';
      ctx.fillRect(lado*(margem-.25)-.25,i*3,.5,3);
    }
  }
  for (let i=0; i<4; i++) {
    ctx.fillStyle = '#fff099';
    ctx.fillRect(-.045, i*3+1.35, .09, .24);
  }
  // Sombra suave das defensas, já incorporada ao piso.
  for (const l of [-1,1]) {
    const g = ctx.createLinearGradient(margem*l,0,(margem-1.65)*l,0);
    g.addColorStop(0,'#150c33a0');
    g.addColorStop(1,'#150c3300');
    ctx.fillStyle = g;
    ctx.fillRect(-margem,0,margem*2,P.trecho);
  }
  ctx.resetTransform();
  ctx.globalCompositeOperation='destination-out';
  ctx.fillStyle='#0006';
  for(let i=0;i<24000;i++)ctx.fillRect(rand()*n,rand()*n,rand()*3,rand()*4);
  const tex = new T.CanvasTexture(tela);
  tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Posição da pista em relação à tangente sob a moto. Evita perder precisão
// em corridas longas e mantém as rodas apoiadas inclusive em aclives.
function ondulacao(amplitude, periodo, fase, distancia, d) {
  const a = distancia/periodo+fase;
  return amplitude*(Math.sin(a+d/periodo)-Math.sin(a)-d/periodo*Math.cos(a));
}
const centro = (s,d) => curvas*(ondulacao(15,83,-.85,s,d)+ondulacao(6,51,2.9,s,d));
const altura = (s,d) => relevo*(ondulacao(4.2,75,-.64,s,d)+ondulacao(1.45,49,-.72,s,d));

const passoPista=P.trecho/4;

// O adesivo de 5,4 m cruza até duas divisões de 3 m do asfalto.
function assentarBoost(placa,s,d,x){
  const {position:pos,uv}=placa.geometry.attributes;
  const inicio=-P.trecho-s%P.trecho;
  const frente=d+2.7, fim=d-2.7;
  let a=inicio+Math.floor((frente-inicio)/passoPista)*passoPista;
  placa.rotation.set(0,0,0);
  placa.scale.setScalar(1);
  for(let i=0;i<4;i++){
    const t=i===0?frente:Math.max(fim,a);
    const u=(t-a)/passoPista;
    const cx=T.MathUtils.lerp(centro(s,a),centro(s,a+passoPista),u)+x-placa.position.x;
    const y=T.MathUtils.lerp(altura(s,a),altura(s,a+passoPista),u)+.035-placa.position.y;
    pos.setXYZ(i*2,cx-1.56,y,d-t);
    pos.setXYZ(i*2+1,cx+1.56,y,d-t);
    uv.setY(i*2,(t-fim)/5.4);
    uv.setY(i*2+1,(t-fim)/5.4);
    if(i>0 && t>fim)a-=passoPista;
  }
  pos.needsUpdate=uv.needsUpdate=true;
  placa.geometry.computeBoundingSphere();
}

function corredor(cena) {
  const passo = passoPista;
  // Completa o asfalto além dos objetos mais distantes sem alterar P.trechos.
  const linhas = 48*4+1;
  const perfil = [[-margem,0,margem,0,0xffffff]];
  for (const l of [-1,1]) {
    const a = l*(margem+.18), b = a+l*.14;
    for(const h of [6.48,6.63])perfil.push([l*(margem+1.24),h,l*(margem+1.24),h+.021,0x242328]);
    perfil.push(
      [margem*l,0,l*(margem+3),-.11,0xe0b992],
      [l*(margem+3),-.11,l*(margem+68),-.7,0x879055],
      [a,.28,a,.38,0x414853], [a,.38,b,.53,0xbac3cb],
      [b,.53,a,.66,0x636d76], [a,.66,a,.78,0xaab4b9],
      [a,.78,b+.08*l,.78,0xffebcc]
    );
  }
  const g = new T.BufferGeometry(), indices = [], cores = [], uv = [];
  const xyz = new T.BufferAttribute(new Float32Array(linhas*perfil.length*6),3).setUsage(T.DynamicDrawUsage);
  const largura = perfil.length*2;
  for (let j=0; j<perfil.length; j++) {
    const tinta = new T.Color(perfil[j][4]);
    for (let i=0; i<linhas; i++) {
      const k = i*largura+2*j;
      uv[2*k] = 0; uv[2*k+2] = 1;
      uv[2*k+1] = uv[2*k+3] = i/4;
      tinta.toArray(cores,3*k);
      tinta.toArray(cores,3*k+3);
      if (i<linhas-1) indices.push(k,k+1,k+largura,k+1,k+1+largura,k+largura);
    }
  }
  g.setIndex(indices);
  g.setAttribute('position',xyz);
  g.setAttribute('color',new T.Float32BufferAttribute(cores,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const chao = (linhas-1)*6;
  g.addGroup(0,chao,0);
  for(const j of [1,10]){
    g.addGroup(j*chao,chao*2,1);
    g.addGroup((j+2)*chao,chao*2,2);
    g.addGroup((j+4)*chao,chao*5,1);
  }
  const grama=new T.TextureLoader().load('./assets/texturas/vegetacao/aerial_grass_rock.jpg',ajustarMapa);
  grama.wrapS=grama.wrapT=T.RepeatWrapping;
  grama.colorSpace=T.SRGBColorSpace;grama.anisotropy=4;
  for(const j of [3,12]){
    for(let i=0;i<linhas;i++){
      g.attributes.uv.setX(i*largura+2*(j+1)+1,13);
    }
  }
  grama.repeat.y=2;
  pavimento(asfaltoBase,asfalto());
  const estrada = new T.Mesh(g,[
    asfaltoBase,
    new T.MeshStandardMaterial({ vertexColors:true,side:T.DoubleSide,roughness:.42,metalness:.53 }),
    new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:grama})
  ]);
  for(const mat of estrada.material) suavizarBorda(mat);
  estrada.receiveShadow=true;
  estrada.frustumCulled = false;
  cena.add(estrada);

  const mapas=[asfaltoBase.map,asfaltoBase.normalMap,asfaltoBase.roughnessMap];
  return (s,uf) => {
    for (let i=0; i<linhas; i++) {
      const d = i*passo - P.trecho - s%P.trecho;
      const x = centro(s,d), y = altura(s,d);
      for (let j=0; j<perfil.length; j++) {
        const p = perfil[j], k = i*largura+2*j;
        const fora = uf && Math.abs(p[2]) > margem + 4;
        xyz.setXYZ(k,x+p[0],y+p[1],-d);
        xyz.setXYZ(k+1,x+(fora?Math.sign(p[2])*(margem+3.1):p[2]),y+(fora?-3.8:p[3]),-d);
      }
    }
    xyz.needsUpdate = true;
    g.computeVertexNormals();
    const deslocamento=Math.floor(s/P.trecho)%10;
    for(const t of mapas)
      t.offset.y=deslocamento*2.6;
  };
}

function palmeira(f,x,z,h,angulo) {
  const dx = Math.cos(angulo)*h*.13;
  f.tubo(0x574134,[x,-.4,z],[x+dx*.23,h*.54,z],.24,.164,7);
  f.tubo(0x6c5037,[x+dx*.23,h*.54,z],[x+dx,h,z],.165,.119,7);
  for (let i=0; i<12; i++) {
    const a = angulo+i*2.4, raio = h*(i%2 ? .435 : .34);
    const caida = i%2 ? .32 : -.08;
    const pts = [];
    // Cada folha tem uma nervura e quatro segmentos dobrados.
    function ponto(t,l) {
      const r = t*raio, lateral = l*Math.sin(t*Math.PI)*raio*.133;
      return [x+dx+r*Math.cos(a)+lateral*Math.sin(a),
        h+raio*(Math.sin(t*Math.PI)*.25-t*caida)-Math.abs(lateral)*.48,
        z+r*Math.sin(a)-lateral*Math.cos(a)];
    }
    for (let j=0; j<4; j++) {
      const t = j/4, u = (j+1)/4;
      for (const l of [-1,1]) {
        pts.push(...ponto(t,0),...ponto(t,l),...ponto(u,l),...ponto(t,0),...ponto(u,l),...ponto(u,0));
      }
    }
    const folha = new T.BufferGeometry();
    folha.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    folha.computeVertexNormals();
    f.incluir(folha,[0x407537,0x577f36,0x20432a,0x748e43][i%4],0,0,0);
  }
}

function paisagem(i) {
  const f = formas(), luz = formas(), palmas=formas();
  for (const l of [-1,1]) {
    for (const z of [-4,0,4]) {
      f.caixa(0x535470,l*(margem+.33),.33,z,.15,.77,.17);
      luz.caixa(0xffb932,l*(margem+.15),.61,z,.08,.18,.105);
    }
    const x = (margem+1.24)*l;
    if ((i+(l===1?1:0))%3 === 0) {
      f.tubo(0x32324b,[x,-.3,0],[x,6.66,0],.115,.063,8);
      f.tubo(0x32324b,[x,6.66,0],[x-l*1.72,7.42,0],.07);
      f.caixa(0x222038,x-l*2.14,7.42,0,1.17,.171,.37);
      luz.caixa(0xfff3bd,x-l*2.14,7.32,0,1.11,.064,.346);
      luz.caixa(0xff9933,x,1.09,0,.22,.285,.22);
    } else {
      palmeira(palmas,x+l*(i%4)*.32,-1.35,5.3+(i*7%5)*1.04,i*l);
      if (i%3 === 1) palmeira(palmas,x+1.55*l,3.9,4.8,i+1);
    }
    if (i%5===2) {
      const placa = l*(margem+.76);
      f.caixa(0x3b354b,placa,.92,3,.108,1.98,.096);
      f.caixa(0x201d38,placa,1.83,3,1.08,1.17,.12);
      for (const s of [-1,1]) luz.caixa(0xffcb28,placa,1.83+s*.201,3.076,.68,.192,.034,0,0,s*l*.69);
    }
    for(let j=0; j<5; j++) {
      const tam = .32+((j*9+i)%5)*.115;
      const pedra = new T.DodecahedronGeometry(tam).scale(1.64,.91,1.39);
      f.incluir(pedra,[0x645946,0x70604f,0x454d39][(j+i)%3],x+l*.91,.03,j*2.44-4.8,0,i+j,.2);
    }
  }

  const grupo = f.malha(fosco);
  grupo.castShadow=true;
  grupo.add(luz.malha(luzPropria));
  const folhas=palmas.malha(fosco);
  grupo.add(folhas);
  return grupo;
}

function criarRampa(alta) {
  const f=formas(), luz=formas(), {largura:l,tamanho:t,altura:h}=alta?RAMPA_ALTA:RAMPA;
  const ang=Math.atan2(h,t);
  // A origem é a borda de saída. O início da chapa toca o asfalto.
  f.caixa(0x414758,0,h/2-.051,t/2,l,.12,Math.hypot(h,t),ang);
  f.caixa(0x1c2031,0,h/2,0,l,h,.12);
  for (const lado of [-1,1]) {
    const x=lado*(l/2-.17);
    f.caixa(0x12121a,x,h/2+.025,t/2,.34,.045,t,ang);
    luz.caixa(alta?0xff5c16:0x41faff,lado*(l/2-.025),h/2+.067,t/2,.06,.063,t,ang);
    for (let j=0;j<12;j++) {
      const z=(j+.5)*t/12;
      luz.caixa(0xffc014,x,h*(1-z/t)+.07,z,.31,.045,.32,ang,.32*lado);
    }
    for (let j=1;j<=3;j++) {
      const z=t*j/4;
      luz.caixa(alta?0xff6716:0xffdd25,lado*.47,h*(1-z/t)+.059,z,1.13,.058,.36,ang,-lado*.55);
    }
  }
  const m=f.malha(fosco);
  m.add(luz.malha(luzPropria));
  return m;
}

export function criarEstrada(cena) {
  const piso = corredor(cena);
  // Quatro repetições dos doze moldes. Aumentar o alcance não exige
  // uma chamada de desenho por poste ou por trecho adicional.
  const laterais=Array.from({length:48},()=>({position:new T.Vector3(),visible:false}));
  const matriz=new T.Matrix4();
  const moldesLaterais=Array.from({length:12},(_,i)=>{
    const base=paisagem(i);
    return [base,...base.children].map(parte=>{
      const lote=new T.InstancedMesh(parte.geometry,parte.material,4);
      lote.entrada=aplicarDither(lote);
      lote.frustumCulled=false;
      lote.castShadow=false;
      lote.instanceMatrix.setUsage(T.DynamicDrawUsage);
      cena.add(lote);
      return lote;
    });
  });
  const estados=criarEstados(cena,centro,altura),capivara=criarCapivara(cena,posicionar);
  const arredores=criarEntorno(cena,margem);
  const cores = [0xffbf1c,0x2099cf,0xec5353,0xece5cd,0x7243d9,0xf48228,0x46cfb6];
  const moldes=cores.map((cor,i)=>criarCarro(cor,i,luzCarro));
  let teste=null;
  function carroTeste(s,x) {
    teste ??= moldes[0].clone();
    teste.userData={x,metros:s+3.1};
    cena.add(teste);
    posicionar(teste,s,3.1,x);
    return {x,z:-3.1,velocidade:13};
  }
  const maximo=NIVEIS_DIFICULDADE.at(-1);
  const objetos=[], rampas=[];
  let nivel=NIVEIS_DIFICULDADE[0], noite=0;
  function registrar(tipo,modelo,raio,alto,largura) {
    modelo.visible=false;
    cena.add(modelo);
    const o={ tipo,modelo,raio,alto,largura,velocidade:0,atingido:true,metros:Infinity,
      freio:modelo.getObjectByName('Freio'),seta:modelo.getObjectByName('Seta') };
    objetos.push(o);
    return o;
  }
  const especiais=new Map([[1,0],[4,2],[7,4],[9,1],[12,0],[13,3],[15,1]]);
  function veiculo(i){
    if(!especiais.has(i))return registrar('carro',moldes[i%cores.length].clone(),3.04,1.56,1.365);
    const modelo=criarUtilitario(especiais.get(i),luzCarro);
    const {w,z,h}=modelo.userData;
    return registrar('carro',modelo,z+.94,h,w+.405);
  }
  const trafego=Array.from({length:maximo.carros},(_,i)=>veiculo(i));
  const {renovar,pronta:frotaPronta,modelos:catalogo}=criarFrota(cena,trafego,luzCarro,g=>ocorrencias.equipar(g));
  // A carreta entra na mesma fila que os demais veículos e pode frear.
  const carreta=registrar('carro',criarUtilitario(4,luzCarro),8.24,3.92,1.685);
  Object.assign(carreta,{opcoes:['scania'],vez:0,reservas:new Map(),cor:0,alvoRampa:true});
  trafego.push(carreta);
  for(let i=0;i<2;i++) {
    const modelo=criarRampa(i===1);
    cena.add(modelo);
    rampas.push({modelo,alta:i===1});
  }
  const atualizarTransito=criarTransito(trafego,rampas);
  const bonus=criarBonus(cena,posicionar,assentarBoost);
  const ocorrencias=criarOcorrencias(registrar,criarCarro(0x132139,2,luzCarro),trafego,rampas);
  const itens = Array.from({length:Math.ceil((fim+8)/COMBATE.intervaloColeta)},criarColetavel);
  cena.add(...itens.map(item => item.raiz));
  let relogio, proximaColeta;

  function sortearItem(item,primeiro = false) {
    item.metros = proximaColeta;
    item.x = (primeiro ? .5 : sortearFaixa())*faixa;
    // Um dos pilotos próximos e outro do pelotão disputam a trajetória.
    item.pilotoProximo=Math.floor(Math.random()*3);
    item.pilotoPelotao=3+Math.floor(Math.random()*5);
    item.sortear();
    item.raiz.visible = false;
    proximaColeta += COMBATE.intervaloColeta + Math.random()*COMBATE.variacaoColeta;
  }

  function atualizarItens(s,dt) {
    relogio += dt;
    for (const item of itens) {
      const d = item.metros-s;
      if (d < -8) { sortearItem(item); continue; }
      item.raiz.visible = d < fim;
      if (!item.raiz.visible) continue;
      // Mantém a aura paralela ao piso mesmo nas subidas.
      item.raiz.position.set(centro(s,d)+item.x,altura(s,d),-d);
      item.raiz.rotation.x = altura(s,d+.5)-altura(s,d-.5);
      item.animar(relogio);
    }
  }

  // Todos já avançaram neste quadro. A fração de entrada resolve empates
  // sem dar vantagem ao primeiro piloto da lista, mesmo a 350 km/h.
  function recolherArmas(s,dt,moto,rivais){
    for(const item of itens){
      if(!item.raiz.visible)continue;
      let melhor=Infinity,vencedor=null;
      for(let i=-1;i<rivais.length;i++){
        const r=i<0?null:rivais[i];
        if(r && (r.arma||r.queda||r.ataque||r.impulso||r.recuperacao>0))continue;
        const veiculo=r?r.moto:moto;
        if(veiculo.caindo||veiculo.altura>=1.55)continue;
        const x=r?r.x:moto.raiz.position.x;
        if(Math.abs(item.x-x)>=1.24)continue;
        const d=item.metros-(r?r.metros:s);
        const passo=(r?r.velocidade:moto.velocidade)*dt;
        if(d>1.65||d< -1.65-passo)continue;
        const entrada=Math.max(0,1+(d-1.65)/Math.max(.001,passo));
        if(entrada<melhor){melhor=entrada;vencedor=r;}
      }
      if(melhor===Infinity)continue;
      if(vencedor){
        vencedor.arma=item.tipo;
        vencedor.usos=COMBATE.usos;
        vencedor.piloto.equipar(item.tipo,false);
        if(!moto.poderes.aviso)moto.aviso(vencedor.amigo.nome.toUpperCase()+' PEGOU '+ARMAS[item.tipo].nome.toUpperCase());
      }else moto.equipar(item.tipo);
      sortearItem(item);
    }
  }

  const faixa=P.larguraFaixa;
  const sortearFaixa=()=>Math.floor(Math.random()*P.faixas)-1.5;
  const faixaCarro=()=>Math.random()<.5 ? .5 : 1.5;
  function sortearDesvio(pista,largura){
    if(Math.abs(pista)<1){
      const dir=-Math.sign(pista);
      return largura<=1.4 ? dir*(-.22+Math.random()*.78) : dir*(-.18+Math.random()*.50);
    }
    return (Math.random()-.5)*.64;
  }
  function colocar(o,metros,pista,velocidade=0) {
    renovar(o);
    const desvio=o.especial?0:sortearDesvio(pista,o.largura);
    const xAlvo=pista*faixa+desvio;
    if(velocidade>0){
      // O carro entra a montante com tempo para sinalizar ou já após a rampa.
      while(true){
        const r=rampas.find(r=>Math.abs(r.x-xAlvo)<2.7 && metros>r.metros-42 && metros<r.metros+8);
        if(r){metros=r.metros+8;continue;}
        const vizinho=trafego.find(c=>c!==o && !c.atingido && c.velocidade>=0 &&
          Math.abs(c.metros-metros)<13.99 && (Math.abs(c.x-xAlvo)<2.2 || Math.abs((c.mudanca?.destino??Infinity)-xAlvo)<2.2));
        if(!vizinho)break;
        metros=vizinho.metros+14;
      }
    }
    o.metros=metros;
    o.desvio=desvio;
    o.x=xAlvo;
    o.velocidade=velocidade;
    o.atingido=false;
    o.mudanca=null;
    o.podeMudar=velocidade>0 && Math.random()<nivel.troca;
    o.sinal=0;
    if (o.seta) o.seta.visible=o.freio.visible=false;
  }
  function agendarRampa(r,metros,primeira=false) {
    r.metros=metros;
    r.tentou=false;
    r.x=(primeira ? .5 : faixaCarro())*faixa;
    // Uma rampa nova ainda está fora de vista. Não a materialize
    // embaixo de um carro nem no destino de uma troca já iniciada.
    const ocupado=x=>trafego.some(c=>!c.atingido && c.velocidade>=0 &&
      c.metros>r.metros-42 && c.metros<r.metros+8 &&
      (Math.abs(c.x-x)<2.7 || c.mudanca?.destino===x));
    if(ocupado(r.x))r.x=r.x>faixa ? .5*faixa : 1.5*faixa;
    while(ocupado(r.x))r.metros+=12;
  }
  function definirNivel(novo,s,reinicio=false) {
    nivel=novo;
    if (reinicio) {
      curvas=nivel.curvas; relevo=nivel.relevo;
      for (const o of objetos) { o.atingido=true; o.metros=Infinity; o.modelo.visible=false; }
      agendarRampa(rampas[0],s+76,true);
      agendarRampa(rampas[1],s+76+nivel.intervaloRampa);
    } else {
      // Preserva rampas que já entraram no campo de visão.
      const primeira=rampas[0].metros<rampas[1].metros ? rampas[0] : rampas[1];
      if (primeira.metros>s+fim) agendarRampa(primeira,s+fim);
      const outra=primeira===rampas[0]?rampas[1]:rampas[0];
      if (outra.metros>s+fim) agendarRampa(outra,primeira.metros+nivel.intervaloRampa);
    }
    const mesma=nivel.carros-nivel.contramao;
    for(let i=0;i<nivel.carros;i++) {
      // Reserva o fim da lista para a contramão. Nenhum carro visível
      // troca de sentido ou desaparece ao cruzar um marco de distância.
      const contra=i>=mesma;
      const o=trafego[contra ? maximo.carros-1-(i-mesma) : i];
      if (!reinicio && Number.isFinite(o.metros)) continue;
      let d=contra ? 75+(i-mesma)*fim/nivel.contramao : 40+i*fim/mesma;
      const externa=reinicio && i<3 && !contra && d<165;
      const pista=contra ? -.5-(i-mesma)%2 : externa ? 1.5 : faixaCarro();
      if (!reinicio) {
        d=Math.max(145,d);
        while (trafego.some(a=>Math.abs(a.metros-s-d)<22 && Math.abs(a.x-pista*faixa)<1.8)) d+=22;
      }
      colocar(o,s+d,pista,contra?-17:13);
      // Os primeiros carros na faixa externa deixam a aterrissagem livre.
      if(externa)o.podeMudar=false;
      if (reinicio && i===3 && !contra && nivel.troca) o.podeMudar=true;
    }
  }

  function reiniciar(s=0,novo=NIVEIS_DIFICULDADE[0]) {
    teste?.removeFromParent();
    relogio=0;
    capivara.limpar();
    bonus.reiniciar(s);
    ocorrencias.reiniciar(s);
    // Na faixa interna a primeira arma fica logo depois do pouso.
    proximaColeta=s+93+velocidadeBase(s)*1.1;
    itens.forEach((item,i)=>sortearItem(item,i===0));
    definirNivel(novo,s,true);
  }
  reiniciar();

  function posicionar(grupo,s,d,x) {
    grupo.position.set(centro(s,d)+x,altura(s,d),-d);
    grupo.rotation.x=altura(s,d+.5)-altura(s,d-.5);
    grupo.rotation.y=centro(s,d-.5)-centro(s,d+.5);
  }

  function reciclar(o,s) {
    let ultimo=s+210;
    for (const outro of trafego) {
      if (!outro.especial && !outro.alvoRampa && Number.isFinite(outro.metros) && (outro.velocidade<0)===(o.velocidade<0)) ultimo=Math.max(ultimo,outro.metros);
    }
    const total=o.velocidade<0?nivel.contramao:nivel.carros-nivel.contramao;
    const metros=ultimo+(fim+16)/total;
    const pista=o.velocidade<0?-faixaCarro():faixaCarro();
    colocar(o,metros,pista,o.velocidade>=0 ? 13 : o.velocidade);
  }
  function prepararCarreta(r,d,moto){
    if(!r.alta||r.tentou||d>155||d<90||!carreta.atingido)return;
    r.tentou=true;
    const v=Math.max(30,velocidadeBase(r.metros),moto.velocidade);
    const t=tempoAteTeto(3.92);
    // Mirar no primeiro terço do baú. A partir daqui a física e o trânsito decidem.
    const alvo=r.metros+v*t+4.7;
    const viagem=d/v+t;
    const velocidade=Math.min(23,(alvo-r.metros-18)/viagem);
    const inicio=alvo-velocidade*viagem;
    if(trafego.some(c=>!c.atingido&&Math.abs(c.metros-inicio)<c.raio+13&&
      (Math.abs(c.x-r.x)<2.7||Math.abs(c.mudanca?.destino-r.x)<2.7)))return;
    renovar(carreta);
    Object.assign(carreta,{x:r.x,metros:inicio,atingido:false,velocidade,cruzeiro:velocidade,
      sinal:0,podeMudar:false,mudanca:null,desvio:0});
    carreta.freio.visible=carreta.seta.visible=false;
  }
  function avancarSalto(moto,metros,x,ritmo,dt) {
    if (moto.caindo) return false;
    const rampa=rampas.find(r=>metros>=r.metros-RAMPA.tamanho && metros<r.metros &&
      Math.abs(r.x-x)<RAMPA.largura*.5);
    return moto.atualizarSalto(dt,metros,rampa,ritmo,x,trafego);
  }

  // Mesma caixa para os 17 pilotos. A roda dianteira alinhada à carroceria
  // bate de frente. Só a ponta do guidão ou um toque na porta são raspões.
  function contatoCarro(metros,x,alturaMoto,velocidade,dt,empurrado=false,ignorar=null) {
    let lateral=null;
    for (const carro of objetos) {
      if (carro===ignorar || carro.tipo!=='carro' || carro.atingido || alturaMoto>=carro.alto) continue;
      const d=carro.metros-metros, dx=x-carro.x;
      if (Math.abs(d)>carro.raio || Math.abs(dx)>=carro.largura) continue;
      // Recupera a face de entrada mesmo a 350 km/h contra o trânsito.
      const antes=d+(velocidade-carro.velocidade)*dt;
      const dianteira=antes>=carro.raio || d>=carro.raio-.99 || (d>=0 && Math.abs(dx)<.77);
      const lado=Math.sign(dx) || (x>0 ? -1 : 1);
      if (dianteira && (Math.abs(dx)<=carro.largura-.365 || empurrado)) {
        carro.podeMudar=false;
        return {carro,lado,direto:true};
      }
      lateral={carro,lado,direto:false};
    }
    return lateral;
  }

  function atualizar(s,dt,moto,escuro=0) {
    const uf=moto?temaDoNivel(nivel).uf:null;
    noite=escuro;
    curvas=moto?T.MathUtils.damp(curvas,nivel.curvas,1.4,dt):1;
    relevo=moto?T.MathUtils.damp(relevo,nivel.relevo,1.4,dt):1;
    const agua=cena.userData.agua||0;
    asfaltoBase.userData.agua.value=agua;
    asfaltoBase.normalScale.setScalar(.52-.24*agua);
    asfaltoBase.roughness=.98-.32*noite;
    luzPropria.color.setScalar(1.25+noite*3);
    luzCarro.color.setScalar(1+noite*4.5);
    piso(s,uf);
    const limiteLat=alcance();
    cena.userData.curvas=curvas;
    // Preserva o alcance original do pós-processamento, independente do cenário.
    cena.userData.alcancePop=[135,180,230,280][qualidade];
    for(const partes of moldesLaterais){
      partes[0].castShadow=false;
      partes[1].material.color.copy(luzPropria.color);
      for(const lote of partes) lote.count=0;
    }
    const ciclo=laterais.length*P.trecho;
    for(let i=0;i<laterais.length;i++) {
      const d=(i*P.trecho-s%ciclo+ciclo+P.trecho)%ciclo-P.trecho;
      const trecho=laterais[i];
      trecho.position.set(centro(s,d),altura(s,d),-d);
      trecho.visible=(!!moto||d>35)&&d<limiteLat;
      if(!trecho.visible)continue;
      const entrada=cobertura(d);
      matriz.makeTranslation(trecho.position.x,trecho.position.y,-d);
      const partes=moldesLaterais[i%12];
      if(d<34)partes[0].castShadow=true;
      for(const lote of partes){
        lote.entrada.setX(lote.count,entrada);
        lote.setMatrixAt(lote.count++,matriz);
      }
    }
    for(const partes of moldesLaterais){
      for(const lote of partes){
        lote.visible=lote.count>0 && (lote!==partes[2]||!moto||uf==='RJ');
        if(!lote.visible)continue;
        lote.instanceMatrix.needsUpdate=lote.entrada.needsUpdate=true;
      }
    }
    arredores(s,laterais,noite,!moto,uf);
    estados(uf,s,dt,laterais,noite);
    capivara.atualizar(s,dt,uf==='PR'?moto:null,rampas);
    for (const r of rampas) {
      if (r.metros<s-80) {
        const ultima=Math.max(rampas[0].metros,rampas[1].metros);
        agendarRampa(r,ultima+nivel.intervaloRampa*(.87+.26*Math.random()));
      }
      const d=r.metros-s;
      if(moto)prepararCarreta(r,d,moto);
      r.modelo.visible=!!moto && d<fim && d>-10;
      if (r.modelo.visible) posicionar(r.modelo,s,d,r.x);
    }
    bonus.atualizar(s,dt,moto,rampas,itens);
    if (!moto) {
      for (const o of objetos) o.modelo.visible=false;
      for (const item of itens) item.raiz.visible=false;
      return false;
    }

    moto.iluminar(noite);
    atualizarItens(s,dt);
    let impacto=false;
    let ejecao=null, raspao=null;
    if (teste?.parent) {
      const dados=teste.userData;
      dados.metros+=13*dt;
      posicionar(teste,s,dados.metros-s,dados.x);
      if (!moto.caindo) teste.removeFromParent();
    }
    ocorrencias.atualizar(s,dt,moto,nivel);
    atualizarTransito(s,dt);
    for (const o of objetos) {
      o.metros+=dt*o.velocidade;
      let d=o.metros-s;
      if(o.alvoRampa&&d< -25){o.atingido=true;o.metros=Infinity;o.modelo.visible=false;continue}
      if (!o.especial && !o.alvoRampa && d < -14) {
        reciclar(o,s);
        d=o.metros-s;
      }
      o.modelo.visible=d<fim && d>-14 && !o.atingido;
      if (!o.modelo.visible) continue;
      posicionar(o.modelo,s,d,o.x);
      if (o.velocidade<0) o.modelo.rotation.y+=Math.PI;
    }
    const pousou=avancarSalto(moto,s,moto.raiz.position.x,moto.velocidade,dt);
    if (!moto.caindo && !moto.invencivel && !moto.quedaTrilho) {
      const velocidade=moto.velocidade;
      const contato=contatoCarro(s,moto.raiz.position.x,moto.altura,velocidade,dt,false,moto.saindoDe);
      const ladoCapivara=!contato?.direto&&capivara.contato(s,moto.raiz.position.x,moto.altura,velocidade,dt);
      if(ladoCapivara){
        impacto=true;
        ejecao={tipo:'capivara',velocidade,lado:ladoCapivara};
      }else if (contato?.direto) {
        const {carro,lado}=contato;
        // Preserve a posição real do carro, inclusive quando freia na fila.
        impacto=true;
        if(moto.baterNoCarro())ejecao={tipo:'carro',velocidade,lado,
          carro:{origem:carro,x:carro.x,z:s-carro.metros,velocidade:carro.velocidade}};
      } else if (contato) {
        if (moto.rasparCarro(contato.lado)) raspao=contato;
      }
    }
    return {impacto,pousou,ejecao,raspao};
  }
  // Na garagem a pista já está montada no km zero. Só percorremos os
  // elementos visuais, sem avançar a corrida, o tráfego ou os eventos.
  let preparado=-1;
  async function prepararCenarios(render,camera,sombras,progresso){
    if(preparado===qualidade){
      sombras.atualizar();
      if(render.compileAsync)await render.compileAsync(cena,camera);
      return;
    }
    const alvo=new T.WebGLRenderTarget(1,1);
    const anterior=render.getRenderTarget();
    const vista=camera.clone();
    vista.position.set(0,3,8);
    vista.rotation.set(0,0,0);
    vista.fov=100;
    vista.aspect=2;
    vista.updateProjectionMatrix();
    const temas=Object.values(ESTADOS);
    function montar(uf){
      arredores(0,laterais,1,false,uf);
      estados(uf,0,0,laterais,1);
    }
    try{
      // Cria as cópias dos marcos e os atributos de cor antes da compilação.
      for(const tema of temas)montar(tema.uf);
      sombras.atualizar();
      if(render.compileAsync)await render.compileAsync(cena,vista);
      for(const [i,tema] of temas.entries()){
        montar(tema.uf);
        render.setRenderTarget(alvo);
        render.render(cena,vista);
        render.setRenderTarget(anterior);
        progresso(i+1,temas.length);
        await new Promise(resolve=>requestAnimationFrame(resolve));
      }
      preparado=qualidade;
    }finally{
      render.setRenderTarget(anterior);
      alvo.dispose();
      arredores(0,laterais,0,true,null);
      estados(null,0,0,laterais,0);
    }
  }
  return {
    amostrasLargada(){
      return {
        veiculos:[...new Set([...catalogo.values(), ...trafego.map(o=>o.modelo)])],
        pista:[...itens.map(i=>i.raiz), ...rampas.map(r=>r.modelo), ...bonus.amostras]
      };
    },
    prepararCenarios, atualizar, reiniciar, frotaPronta, objetos, armas:itens, recolherArmas, definirNivel, avancarSalto, posicionar, carroTeste, contatoCarro, contatoCapivara:capivara.contato,
    get nivel() { return nivel; }, get noite() { return noite; },
    curva: s => T.MathUtils.clamp(centro(s,42)/2.45,-1,1),
    direcao: s => curvas*(15/83*Math.cos(s/83-.85)+6/51*Math.cos(s/51+2.9))
  };
}
