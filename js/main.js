import {criarTempo} from './tempo.js';
import {cascatas} from './sombras.js';
import {criarRastro} from './particulas.js';
import {pipeline} from './posprocessamento.js';
import {qualidade} from './qualidade.js';
import * as T from 'three';
import { LIMITE_TRILHO, FISICA, AMIGOS, PERSONAGEM_PADRAO, ARMAS, COMBATE, MOTOS,
  sortearEstados, temaDoNivel, NIVEIS_DIFICULDADE, nivelEm, proximoMarco, velocidadeBase } from './config.js';
import { criarParticulas } from './armas.js';
import { criarRivais } from './rivais.js';
import { criarCombate } from './combate.js';
import { criarRagdolls } from './ragdoll.js';
import { carregarPersonagem } from './personagem.js';
import { criarControles } from './controles.js';
import { criarMoto, criarStreetCapa } from './moto.js';
import { criarEventosEstado } from './eventosEstado.js';
import { criarEstrada } from './estrada.js';
import { criarUI, criarGaragem } from './ui.js';
import { prepararAudioCorrida, selecionarTrilha, liberarAudio, sinal, estadoAudio, atualizarMotor, tempoAudio, pouso, batida } from './audio.js';
import { criarClima } from './ceu.js';

const porId = id => document.getElementById(id);
const tela = porId('jogo');
const cena = new T.Scene();
const camera = new T.PerspectiveCamera(49,1,.1,800);
const render = new T.WebGLRenderer({ canvas:tela, antialias:false, alpha:false, powerPreference:'high-performance' });
cena.fog = new T.FogExp2(0xf29295,.0098);
const sol = new T.DirectionalLight(0xffd396,2.27);
sol.position.set(7,9,-6);
const recorte = new T.DirectionalLight(0xff7468,1.2);
recorte.position.set(-5,3,-4);
const ambiente=new T.HemisphereLight(0xfff0ff,0xbba5f7,1.74);
cena.add(sol,recorte,ambiente);
render.outputColorSpace=T.SRGBColorSpace;
render.toneMapping=T.ACESFilmicToneMapping;
const perfil=qualidade(render,redimensionar);
const pos=pipeline(render);
const clima=criarClima(cena,sol,ambiente,recorte,NIVEIS_DIFICULDADE,render);
const tempo=criarTempo(cena,sol,ambiente,recorte);
const rastro=criarRastro(cena);
const sombras=cascatas(cena,camera,sol);
const poeira=criarParticulas(cena), rodaTraseira=new T.Vector3();

const estrada = criarEstrada(cena);
const parametros = new URLSearchParams(location.search);

const TELA_INICIAL = 'TELA_INICIAL', SELECAO = 'SELECAO', CORRIDA = 'CORRIDA', PAUSADO = 'PAUSADO';
const FIM='FIM_DE_CORRIDA', PLACAR='PLACAR';
const padrao = AMIGOS.find(a => a.id===parametros.get('piloto')) ?? PERSONAGEM_PADRAO;
const preferida = MOTOS.find(m => m.nome===parametros.get('moto')) ?? padrao.moto;
const fisica = criarRagdolls(cena);
const gorePausa=document.getElementById('gorePausa');
const chaveGore='rodoviaBrutal.gore';
let gore=true;
try { gore=localStorage.getItem(chaveGore)!=='OFF'; } catch {}
function aplicarGore(){
  fisica.definirGore(gore);
  gorePausa.setAttribute('aria-pressed',String(gore));
  gorePausa.textContent='Modo Gore (Sangue/Desmembramento): '+(gore?'ON':'OFF');
}
gorePausa.onclick=()=>{
  gore=!gore;
  aplicarGore();
  try { localStorage.setItem(chaveGore,gore?'ON':'OFF'); } catch {}
  if(!gore)desenharPista();
};
aplicarGore();
const combate = criarCombate(cena,fisica);
const especiais=criarEventosEstado(cena,camera,combate);
const garagem = criarGaragem();
clima.preparar(garagem.cena);
const vitrine = await criarStreetCapa(MOTOS[0],PERSONAGEM_PADRAO.corMoto);
const luzVitrine = new T.DirectionalLight(0xffebdf,2.85);
luzVitrine.position.set(-3,5,4);
cena.add(vitrine.raiz,luzVitrine);

let estado, moto, rivais, montagem, versao=0, preparando=false;
let marcha=0, pulso=0, balanco=0;
let anterior=0, distancia=0, impacto=0, dica=7, passeio=0, largada=0;
let usouAtalho=false;
const carga = porId('carga'), aviso = porId('carregando'), contagem = porId('contagem');
const ui = criarUI(padrao,preferida,{ abrir, montar, correr, pausar, continuar, sair, repetir, verPlacar });
const controles = criarControles(tela,navegar,()=>estado===CORRIDA,modo=>{
  porId('touch').hidden = modo!=='toque';
  porId('dica').innerHTML = {
    teclado:'<kbd>←</kbd><kbd>→</kbd> Pilotar <span></span> Atacar <kbd>Z X</kbd> ou <kbd>, .</kbd> ou mouse',
    toque:'', controle:'Analógico ou direcional <span></span> LB / RB para atacar'
  }[modo];
  ui.modo(modo);
  dica=7;
},()=>!!moto?.arma);

function mudar(proximo) {
  estado=proximo;
  if(estado===TELA_INICIAL||estado===SELECAO)selecionarTrilha(0);
  estadoAudio(estado===CORRIDA);
  anterior=0;
  controles.limpar();
  porId('inicio').hidden=estado!==TELA_INICIAL;
  porId('garagem').hidden=estado!==SELECAO && estado!==PLACAR;
  porId('corrida').hidden=estado!==CORRIDA;
  porId('menu').hidden=estado!==PAUSADO && estado!==FIM && estado!==PLACAR;
  if (estado!==PLACAR) porId('menu').classList.remove('placar');
  vitrine.raiz.visible=luzVitrine.visible=estado===TELA_INICIAL;
}
function navegar(acao) {
  if (preparando) return;
  if (estado===TELA_INICIAL) abrir();
  else if (estado===CORRIDA) {
    if (acao==='pausa') pausar();
  } else ui.navegar(acao,estado===PAUSADO || estado===FIM || estado===PLACAR);
}
function abrir() {
  if (estado!==TELA_INICIAL) return;
  liberarAudio();
  mudar(SELECAO);
  ui.abrir();
}
function verPlacar() {
  if (estado!==SELECAO || preparando) return;
  liberarAudio();
  mudar(PLACAR);
  ui.verPlacar();
}
function pausar() {
  if (estado!==CORRIDA) return;
  mudar(PAUSADO);
  ui.pausar();
}
function continuar() {
  if (estado===PAUSADO) mudar(CORRIDA);
  else if (estado===PLACAR) mudar(SELECAO);
}
function descartarPrevia() {
  montagem?.moto.descartar();
  montagem=null;
  garagem.limpar();
}
function sair() {
  if (preparando) return;
  sombras.desligar();
  fisica.limpar();
  versao++;
  pendente=null;
  descartarPrevia();
  fisica.registrar([]);
  especiais.reiniciar();
  rivais?.descartar();
  moto?.descartar();
  camera.fov=49;
  if(moto)clima.acompanhar(moto,0);
  rivais=moto=null;
  distancia=impacto=passeio=largada=0;
  poeira.limpar();rastro.limpar();
  tempo.reiniciar(false);
  recorte.intensity=1.2;
  clima.atualizar(NIVEIS_DIFICULDADE[2],0,true);
  dica=7;
  combate.reiniciar();
  estrada.reiniciar();
  estrada.atualizar(0,0,null);
  mudar(TELA_INICIAL);
  redimensionar();
  carga.hidden=true;
}

// Apenas a última troca pode substituir a prévia, mesmo com respostas
// de rede fora de ordem. Geometrias e texturas dos GLBs ficam no cache.
let pendente;
function montar(amigo,modelo) {
  const pedido=++versao;
  aviso.hidden=false;
  aviso.textContent='Carregando…';
  pendente=(async()=>{
    let nova;
    try {
      nova=await criarMoto(amigo.corMoto,modelo);
      if (pedido!==versao) { nova.descartar(); return; }
      const piloto=await carregarPersonagem(amigo.arquivoGlb,nova.banco,cena);
      nova.definirPiloto(piloto);
      if (pedido!==versao) { nova.descartar(); return; }
      descartarPrevia();
      const restaurar=modelo===MOTOS[0] ? nova.exibirNaGaragem(vitrine.modeloExposicao) : null;
      montagem={ moto:nova,amigo,modelo,restaurar,piloto };
      garagem.exibir(nova,piloto);
      aviso.hidden=true;
      return montagem;
    } catch (erro) {
      nova?.descartar();
      if (pedido===versao) aviso.textContent='Falha ao carregar. Troque a seleção.';
      console.error(erro);
    }
  })();
}

const telaLargada=porId('largadaCarga');
function progresso(valor,etapa) {
  const n=Math.round(valor);
  porId('percentual').textContent=n+'%';
  porId('etapa').textContent=etapa;
  porId('progresso').setAttribute('aria-valuenow',n);
  telaLargada.style.setProperty('--feito',n+'%');
}

// Simula a passagem da câmera por lotes pequenos. Só altera a apresentação
// durante cada desenho privado, sem avançar física, relógio, sorteios ou placar.
async function aquecerLargada(escolhida){
  const {veiculos,pista}=estrada.amostrasLargada();
  const efeitos=cena.children.filter(o=>o.userData.aquecer||(gore&&o.userData.aquecerGore));
  efeitos.push(...fisica.sombras);
  const personagens=[escolhida.piloto,...rivais.lista.map(r=>r.piloto)];
  const proximos=rivais.lista.slice(0,6);
  for(const piloto of personagens)piloto.atualizar(0,0,null);
  await Promise.all(proximos.map(r=>r.piloto.detalhe(0)));
  const pilotos=[escolhida.moto.raiz,...rivais.lista.map(r=>r.moto.raiz)];
  const lotes=[];
  function dividir(lista,etapa){
    for(let i=0;i<lista.length;i+=6)lotes.push({grupo:lista.slice(i,i+6),etapa});
  }
  dividir(veiculos,'Aquecendo a frota');
  dividir([...pista,...efeitos],'Preparando itens e efeitos');
  dividir(pilotos,'Preparando as motos');
  if(gore){
    await Promise.all(personagens.map(p=>p.pecasProntas));
    const partes=[];
    for(const p of personagens){
      for(const parte of p.corpo.pecasPiloto.values())if(parte.visual)partes.push(parte.visual);
    }
    for(let i=0;i<partes.length;i+=36)lotes.push({grupo:partes.slice(i,i+36),etapa:'Preparando efeitos'});
  }
  lotes.push({grupo:proximos.map(r=>r.moto.raiz),etapa:'Preparando o grid',detalhado:true});
  const vista=camera.clone();
  const alvo=new T.WebGLRenderTarget(32,32);
  try{
    for(const [i,{grupo,etapa,detalhado}] of lotes.entries()){
      if(detalhado)for(const r of proximos)r.piloto.detalhe(0);
      const ocultos=cena.children.filter(o=>o.visible&&!o.isLight&&!grupo.includes(o));
      const adicionados=[],restaurar=[];
      try{
        for(const o of ocultos)o.visible=false;
        for(const raiz of grupo){
          if(raiz.parent!==cena){
            adicionados.push([raiz,raiz.parent]);
            cena.add(raiz);
          }
          raiz.traverse(o=>{
            restaurar.push([o,o.visible,o.frustumCulled,o.count]);
            if(o.isInstancedMesh && o.count===0)o.count=1;
            o.visible=true;
            o.frustumCulled=false;
          });
        }
        vista.position.set(0,2.6,12-i/lotes.length*6);
        vista.rotation.set(-.13,0,0);
        pos.aquecer(cena,vista,alvo,grupo.some(o=>pilotos.includes(o)));
      }finally{
        for(const [o,visivel,corte,quantidade] of restaurar){
          if(o.isInstancedMesh)o.count=quantidade;
          o.visible=visivel;o.frustumCulled=corte;
        }
        for(const [o,pai] of adicionados){
          o.removeFromParent();
          pai?.add(o);
        }
        for(const o of ocultos)o.visible=true;
      }
      progresso(75+23*(i+1)/lotes.length,etapa+'…');
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
  }finally{
    for(const r of proximos)r.piloto.detalhe(Infinity);
    alvo.dispose();
  }
}

async function correr() {
  if (estado!==SELECAO || preparando) return;
  liberarAudio();
  preparando=true;
  porId('garagem').inert=true;
  porId('dupla').textContent='';
  progresso(0,'Preparando a moto…');
  telaLargada.hidden=false;
  try {
    const audioPronto=prepararAudioCorrida();
    const escolhida=await pendente;
    if (!escolhida) return;
    porId('dupla').textContent=escolhida.amigo.nome+'  /  '+escolhida.modelo.nome;
    progresso(5,'Preparando pilotos…');
    await new Promise(resolve=>requestAnimationFrame(resolve));
    rivais=await criarRivais(cena,escolhida.amigo,n=>{
      progresso(5+45*n/(AMIGOS.length-1),'Pilotos · '+(n+1)+' / '+AMIGOS.length);
    },escolhida.modelo);
    progresso(50,'Preparando veículos…');
    await estrada.frotaPronta;
    progresso(60,'Preparando cenários…');
    await estrada.prepararCenarios(render,camera,sombras,(n,total)=>{
      progresso(60+15*n/total,'Cenários · '+n+' / '+total);
    });
    await aquecerLargada(escolhida);
    progresso(99,'Preparando áudio…');
    // Uma conexão lenta não deve bloquear a largada por causa da música.
    await Promise.race([audioPronto,new Promise(resolve=>setTimeout(resolve,500))]);
    progresso(100,'Tudo pronto para a largada!');
    await new Promise(resolve=>setTimeout(resolve,260));
    // Transfere o próprio conjunto exibido no palco para a pista.
    escolhida.restaurar?.();
    moto=escolhida.moto;
    moto.amigo=escolhida.amigo;
    montagem=pendente=null;
    garagem.limpar();
    cena.add(moto.raiz);
    fisica.registrar([moto.banco.getObjectByName('Piloto'),...rivais.lista.map(r=>r.piloto.corpo)].filter(Boolean));
    repetir();
  } catch (erro) {
    console.error(erro);
    aviso.hidden=false;
    aviso.textContent='Erro na largada. Tente novamente.';
  } finally {
    tempoQuadros=amostras=anterior=0;
    preparando=false;
    porId('garagem').inert=false;
    telaLargada.hidden=true;
  }
}

// Uma nova tentativa reutiliza as motos, os pilotos e a pista já carregados.
function repetir() {
  especiais.reiniciar();
  selecionarTrilha(1,true);
  sortearEstados();
  fisica.limpar();
  distancia=impacto=0;
  usouAtalho=false;
  dica=7;
  largada=3;
  contagem.textContent='';
  contagem.hidden=false;
  poeira.limpar();rastro.limpar();
  combate.reiniciar();
  moto.reiniciar(true);
  rivais.reiniciar();
  estrada.reiniciar();
  ui.nivel(estrada.nivel,true);
  const inicio=temaDoNivel(estrada.nivel);
  const noiteInicial=clima.atualizar(estrada.nivel,0,true,inicio);
  tempo.reiniciar(true);
  tempo.atualizar(0,noiteInicial,true,inicio.uf);
  clima.acompanhar(moto,0);
  marcha=pulso=balanco=0;
  const nova=estado!==FIM;
  mudar(CORRIDA);
  if (nova) redimensionar();
  estrada.atualizar(0,0,moto,noiteInicial);
  hud(0,{},rivais.renderizar(0,0,estrada));
  posicionarCamera(0);
  desenharPista();
  if (document.hidden) pausar();
}

window.addEventListener('keydown', e => {
  if (estado!==CORRIDA || largada>0 || !moto.integridade || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code==='KeyR' && !moto.caindo) {
    controles.limpar();
    const x=moto.raiz.position.x;
    combate.ejetarJogador(moto,{tipo:'carro',velocidade:220/3.6,teste:true,
      lado:Math.abs(x)>3.3?Math.sign(x):x>0?-1:1,carro:estrada.carroTeste(distancia,x)});
  }
  if (e.code==='KeyH') moto.registrarAcertoArma();
  if (e.code==='KeyC') tempo.trocar();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
tela.addEventListener('webglcontextlost', () => {
  pausar();
  carga.hidden=false;
  carga.textContent='Restaurando a pista…';
});
tela.addEventListener('webglcontextrestored', () => {
  carga.hidden=true;
  redimensionar();
});

let resolucao, teto, tempoQuadros = 0, amostras = 0;
function redimensionar() {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  moto?.enquadrar(camera.aspect);
  clima.redimensionar(camera.aspect,estado===TELA_INICIAL || estado===SELECAO);
  teto = perfil.teto();
  resolucao = teto;
  render.setPixelRatio(resolucao);
  render.setSize(innerWidth,innerHeight,false);
  if (estado===SELECAO) garagem.enquadrar();
  if (estado===PAUSADO || estado===FIM) desenharPista();
}
window.addEventListener('resize',redimensionar);

// Ajusta apenas a resolução do WebGL. HUD e controles continuam em resolução nativa.
function ajustarQualidade(delta) {
  tempoQuadros += delta;
  if (++amostras < 90) return;
  const media = tempoQuadros/amostras;
  const fator = media > .0205 ? .85 : media < .0173 ? 1.06 : 1;
  const nova = T.MathUtils.clamp(resolucao*fator,teto*.6,teto);
  if (nova !== resolucao) render.setPixelRatio(resolucao = nova);
  if(media>.029 && resolucao<=teto*.61)perfil.reduzir();
  tempoQuadros = amostras = 0;
}

function hud(dt,entrada,posicao) {
  ui.estadoMoto(moto,dt);
  const lugar = posicao+'º';
  if (porId('lugar').textContent!==lugar) porId('lugar').textContent = lugar;
  const nome = ARMAS[moto.arma]?.nome ?? 'Mãos Livres';
  const usos = moto.arma ? moto.usosRestantes+'/'+COMBATE.usos : 'Toque: Soco | Segure: Chute';
  if (porId('equipamento').textContent !== nome) {
    porId('equipamento').textContent = nome;
    porId('combate').classList.toggle('armado',!!moto.arma);
  }
  if (porId('usos').textContent !== usos) porId('usos').textContent = usos;
  if (entrada.ataque || entrada.eixo) dica = Math.min(dica,1.6);
  dica -= dt;
  porId('dica').style.opacity = dica>0 ? 1 : 0;
  porId('impacto').style.opacity = moto.caindo ? 0 : Math.max(impacto*impacto*.86,combate.alerta);
  const velocidade = largada>0 ? '0' : String(Math.round(moto.velocidade*3.6));
  const km = (distancia/1000).toFixed(2).replace('.',',');
  if (porId('velocidade').textContent !== velocidade) {
    porId('velocidade').textContent = velocidade;
  }
  if (porId('distancia').textContent !== km) porId('distancia').textContent = km;
  porId('nivel').style.clipPath = 'inset(0 ' + Math.max(0,100-100*(largada>0?0:moto.velocidade)/FISICA.maxima) + '% 0 0)';
}


function desenharPista(){
  if(moto)sombras.atualizar();
  const velocidade=moto&&largada<=0?moto.velocidade/FISICA.maxima:0;
  pos.desenhar(cena,camera,distancia,velocidade,estado===TELA_INICIAL?camera.position.z:0);
}

function abertura(dt) {
  passeio+=dt*.38;
  const a=Math.sin(passeio), largura=camera.aspect;
  const raio=Math.max(3.68,2.93/largura);
  const x=a*raio*.22;
  camera.position.set(x,.97+.16*Math.cos(passeio),raio-.23*Math.cos(passeio));
  camera.lookAt(0,.61+raio*.106,0);
  vitrine.raiz.rotation.y=-2.12+.28*a;
  clima.atualizar(NIVEIS_DIFICULDADE[2],dt);
  clima.deslocar(.07-a*.015);
  desenharPista();
}

const pontoQueda=new T.Vector3(), centroQueda=new T.Vector3(), olharQueda=new T.PerspectiveCamera();
function posicionarCamera(agora) {
  const retrato = T.MathUtils.clamp((1-camera.aspect)*1.85,0,1);
  const vibra = moto.caindo ? 0 : (moto.vibracaoCentral || 0);
  const tremer = Math.sin(agora*.084)*(impacto*.084+combate.tremor*.052) + Math.sin(agora*.19)*vibra*.036;
  const x = moto.saidaLateral ? moto.ladoQueda*(LIMITE_TRILHO-1.15) : moto.raiz.position.x;
  const destaque = T.MathUtils.smoothstep(combate.lenta,0,.42)*
    T.MathUtils.smoothstep(combate.duracaoLenta-combate.lenta,0,.21);
  const deslocamento = (combate.foco-x)*destaque;
  const lateral = !moto.caindo && Math.abs(combate.foco)>LIMITE_TRILHO ? destaque : 0;
  // No retrato a câmera acompanha a vítima. Em telas largas cabem as duas motos.
  camera.position.set(x*(.84+.14*retrato)+tremer+deslocamento*(.42+.42*retrato),
    2.64+retrato*.81+tremer+moto.altura*.78,6.28+retrato*2.28-destaque*.34+moto.altura*.3+lateral*1.4);
  camera.rotation.set(-.133+.019*destaque-.021*moto.altura+.055*lateral,-deslocamento*.022,tremer*.21);
  if (moto.caindo) {
    const t=moto.tempoRealQueda, alvo=moto.focoQueda;
    const peso=T.MathUtils.smoothstep(t,0,.57)*(1-T.MathUtils.smoothstep(t,FISICA.retornoQueda-.45,FISICA.retornoQueda));
    // Mantém o carro fora da linha de visão e recua antes da remontagem.
    centroQueda.copy(alvo);
    if(moto.saidaLateral){
      // Numa batida frontal o piloto pode avançar vários metros além da moto.
      // Recuar e elevar a câmera mantém os dois no quadro por cima da defensa.
      const separacao=Math.max(0,-alvo.z);
      centroQueda.x=.6*alvo.x+.4*moto.raiz.position.x;
      centroQueda.z=alvo.z*.55;
      centroQueda.y=.65*alvo.y+.35*moto.chassi.position.y;
      pontoQueda.set(x-moto.ladoQueda*(1.4+.19*separacao),
        3.65+alvo.y*.68+.44*separacao,5.25+retrato*2.2);

    }else pontoQueda.set(alvo.x+moto.ladoQueda*2.55,2.8+alvo.y*.73,alvo.z+4.6+retrato*1.7);
    camera.position.lerp(pontoQueda,peso);
    olharQueda.position.copy(camera.position);
    olharQueda.lookAt(centroQueda);
    camera.quaternion.slerp(olharQueda.quaternion,peso);
  }
  const v=moto.velocidade/FISICA.maxima;
  const faixa=Math.floor(moto.velocidade*3.6/45);
  if(faixa===marcha+1&&largada<=0)pulso=.035;
  marcha=faixa;
  pulso*=.86;
  balanco=T.MathUtils.lerp(balanco,moto.chassi.rotation.z*.046,.21);
  camera.fov=T.MathUtils.lerp(camera.fov,49+7*v*v-destaque*3+(moto.turbo>0?2:0),.09);
  camera.updateProjectionMatrix();
  if(!moto.caindo){
    camera.position.y+=Math.sin(agora*.127)*v*.003;
    camera.position.z+=pulso;
    camera.rotation.z+=balanco;
  }
  rivais.enquadrarPlacas(camera,moto.caindo);
  clima.deslocar(.07 + estrada.direcao(distancia)*.18);
}

function contar(delta) {
  const texto=largada>0 ? String(Math.ceil(largada)) : 'VAI!';
  if (contagem.textContent!==texto) {
    contagem.textContent=texto;
    sinal(largada<=0);
    contagem.animate([{transform:'scale(1.32)'},{transform:'scale(1)'}],{duration:190});
  }
  largada-=delta/.7;
  if (largada<=-.84) contagem.hidden=true;
}

function quadro(agora) {
  const entrada=controles.ler();
  if (estado===PAUSADO || estado===FIM || estado===PLACAR) return;
  const delta=anterior ? Math.min(.1,(agora-anterior)*.001) : 1/60;
  anterior=agora;
  if (delta<=0) return;
  if(!preparando)ajustarQualidade(delta);
  if (estado===TELA_INICIAL) return abertura(delta);
  if (estado===SELECAO) return garagem.desenhar(pos,delta);
  if (!contagem.hidden) {
    const parado=largada>0;
    contar(delta);
    if (parado) {
      tempo.desenhar(delta,moto,rivais,0,true);
      desenharPista();
      return;
    }
  }
  // Limitar o avanço também evita atravessar um obstáculo em um quadro lento.
  const escala = combate.relogio(delta);
  tempoAudio(escala);
  const dt = Math.min(delta,1/30) * escala;
  moto.atualizar(dt,entrada,estrada.curva(distancia),velocidadeBase(distancia),delta);
  const distanciaAnterior=distancia;
  distancia += moto.velocidade*dt;
  const nivel=nivelEm(distancia);
  if (nivel!==estrada.nivel) {
    estrada.definirNivel(nivel,distancia);
    selecionarTrilha(nivel.numero);
    ui.nivel(nivel,true);
  } else if (nivel.inicioMaxima!=null && distanciaAnterior<nivel.inicioMaxima && distancia>=nivel.inicioMaxima) {
    ui.nivel(nivel,true,nivel.inicioMaxima);
  }
  const noite=clima.atualizar(nivel,delta,false,temaDoNivel(nivel));
  tempo.atualizar(delta,noite,false,temaDoNivel(nivel).uf);
  fisica.atualizar(dt,distancia-distanciaAnterior,distancia,estrada);
  impacto = Math.max(0,impacto-dt*2.6);
  clima.acompanhar(moto,noite);
  const eventos=estrada.atualizar(distancia,dt,moto,noite);
  const ejecao=moto.quedaTrilho || eventos.ejecao;
  if (ejecao) combate.ejetarJogador(moto,ejecao);
  poeira.atualizar(dt);
  rastro.atualizar(dt,moto,eventos.pousou,noite);
  if (eventos.raspao) {
    batida(true);
    poeira.emitir(rodaTraseira.set(moto.raiz.position.x-eventos.raspao.lado*.32,.4,0),0xffad29);
  }
  if (eventos.pousou) {
    pouso();
    poeira.emitir(rodaTraseira.set(moto.raiz.position.x,.05,.82),0xffc65a);
    impacto=Math.max(impacto,.44);
  }
  if (eventos.impacto) impacto=1;
  rivais.atualizar(dt,distancia,moto,estrada);
  estrada.recolherArmas(distancia,dt,moto,rivais.lista);
  combate.atualizar(dt,moto,distancia,rivais.lista,estrada);
  const posicao = rivais.renderizar(dt,distancia,estrada);

  tempo.desenhar(dt,moto,rivais,noite,false,estrada.objetos);
  atualizarMotor(moto,estrada.objetos,distancia,cena.userData);
  posicionarCamera(agora);
  especiais.atualizar(dt,distancia,moto,rivais.lista,estrada);
  hud(dt,entrada,posicao);
  desenharPista();
  if (moto.integridade===0 && (!moto.caindo || (moto.saidaLateral?moto.tempoQueda>=.96:moto.tempoRealQueda>=.8))) {
    fisica.limpar();
    ui.resultado(distancia,nivel,combate.derrubados,usouAtalho);
    ui.pausar(true);
    mudar(FIM);
  }
}
sair();
render.setAnimationLoop(quadro);
