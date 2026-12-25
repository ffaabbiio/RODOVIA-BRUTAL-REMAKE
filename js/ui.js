import {montarEstudio} from './estudio.js';
import {sombraDinamica} from './qualidade.js';
import { carregarPlacar, salvarRecorde, offline } from './placar.js';
import {temaDoNivel} from './config.js';
import * as T from 'three';
import { AMIGOS, MOTOS } from './config.js';
import { formas } from './formas.js';

const id = nome => document.getElementById(nome);
const numero = n => String(n).padStart(2,'0');
const circular = (i,n) => (i+n)%n;
const km = metros => (metros/1000).toFixed(2).replace('.',',')+' km';
const chaveRecorde = 'rodoviaBrutal.recordeMetros';
let melhor=0;

let sessao=0;
const campo=id('apelido'), salvar=id('salvar'), statusPlacar=id('statusPlacar');
campo.oninput=()=>{
  if (!campo.matches(':disabled')) campo.value=campo.value.normalize('NFC').toUpperCase()
    .replace(/[^\p{L} ]/gu,'').slice(0,10);
};
// Impede que a digitação acione comandos da corrida ou o atalho de som.
campo.onkeydown=e=>{
  e.stopPropagation();
  if (e.key==='Escape') campo.blur();
};
campo.onkeyup=e=>e.stopPropagation();

function mostrarPlacar(lista,novo) {
  const corpo=id('ranking');
  corpo.replaceChildren();
  let marcado=false;
  lista.forEach((item,i)=>{
    const linha=corpo.insertRow();
    if (!marcado && novo && item.nome===novo.nome && item.distancia===novo.distancia &&
        item.derrubadas===novo.derrubadas && item.nivel===novo.nivel) {
      linha.className='novo';
      marcado=true;
    }
    for (const valor of [i+1,item.nome,item.distancia.toFixed(2).replace('.',','),item.derrubadas]) {
      linha.insertCell().textContent=valor;
    }
  });
  return marcado;
}

function consultarPlacarSomente() {
  const atual=++sessao;
  id('envio').hidden=true;
  mostrarPlacar([]);
  statusPlacar.textContent='Carregando…';
  carregarPlacar().then(lista=>{
    if (sessao!==atual) return;
    mostrarPlacar(lista);
    statusPlacar.textContent=offline ? (lista.length?'Offline · Placar salvo':'Placar indisponível') :
      lista.length?'':'Ainda não há recordes.';
  });
}

function abrirPlacar(metros,nivel,derrubadas,teste) {
  const atual=++sessao, distancia=Number((metros/1000).toFixed(2));
  let enviando=false;
  id('envio').hidden=teste;
  campo.value='';
  campo.disabled=salvar.disabled=false;
  salvar.textContent='SALVAR RECORDE';
  mostrarPlacar([]);
  statusPlacar.textContent='Carregando…';
  carregarPlacar().then(lista=>{
    if (sessao!==atual || enviando) return;
    mostrarPlacar(lista);
    statusPlacar.textContent=offline ? (lista.length?'Offline · Placar salvo':'Placar indisponível') :
      lista.length?'':'Ainda não há recordes.';
  });
  id('envio').onsubmit=async e=>{
    e.preventDefault();
    const nome=campo.value.trim();
    if (teste || enviando || !nome) return;
    enviando=true;
    campo.blur();
    campo.disabled=salvar.disabled=true;
    salvar.textContent='SALVANDO…';
    statusPlacar.textContent='Salvando...';
    try {
      const lista=await salvarRecorde(nome,distancia,nivel,derrubadas);
      if (sessao!==atual) return;
      const entrou=mostrarPlacar(lista,{nome,distancia,nivel,derrubadas});
      statusPlacar.textContent=entrou?'Recorde salvo!':'Salvo · Fora do Top 10';
      salvar.textContent='SALVO';
    } catch {
      if (sessao!==atual) return;
      enviando=false;
      campo.disabled=salvar.disabled=false;
      salvar.textContent='SALVAR RECORDE';
      statusPlacar.textContent='Envio não confirmado. Tente novamente.';
    }
  };
}

// Acompanha a área disponível quando o teclado virtual abre.
function ajustarMenu() {
  const tela=window.visualViewport;
  if (!tela) return;
  id('menu').style.setProperty('--altura',tela.height+'px');
  id('menu').style.setProperty('--topo',tela.offsetTop+'px');
}
window.visualViewport?.addEventListener('resize',ajustarMenu);
window.visualViewport?.addEventListener('scroll',ajustarMenu);
ajustarMenu();

function resultado(distancia,nivel,derrubados,usouAtalho) {
  try {
    const anterior=Number(localStorage.getItem(chaveRecorde));
    if (Number.isFinite(anterior)) melhor=Math.max(melhor,anterior);
    if (!usouAtalho && distancia>melhor) localStorage.setItem(chaveRecorde,String(distancia));
  } catch { /* Armazenamento bloqueado. Mantém o recorde da sessão. */ }
  if (!usouAtalho) melhor=Math.max(melhor,distancia);
  abrirPlacar(distancia,nivel.numero,derrubados,usouAtalho);
  id('teste').hidden=!usouAtalho;
  id('totalKm').textContent=km(distancia);
  id('totalNv').textContent=nivel.numero;
  id('totalRivais').textContent=derrubados;
  id('recorde').textContent=melhor ? km(melhor) : '—';
}

function indicador(nome,ativo,texto){
  const el=document.getElementById(nome);
  if(el.hidden===!!ativo)el.hidden=!ativo;
  if(ativo && el.textContent!==texto)el.textContent=texto;
}

export function criarUI(jogador,modelo,acoes) {
  let piloto = AMIGOS.indexOf(jogador), moto = MOTOS.indexOf(modelo);
  const seletores = [id('piloto'),id('modeloMoto')];
  const garagem = [...seletores,id('correr'),id('grafGaragem')], pausa = [id('voltar'),id('sair')];
  let foco = 0, fim=false, modoPlacar=false, tempoMarco=0;
  function destacar(lista,i) {
    foco = circular(i,lista.length);
    lista.forEach((el,j) => el.classList.toggle('foco',j===foco));
  }
  function mostrar() {
    const amigo = AMIGOS[piloto], veiculo = MOTOS[moto];
    for (const [i,item] of [amigo,veiculo].entries()) {
      const seletor = seletores[i];
      seletor.querySelector('b').textContent = item.nome;
      seletor.querySelector('span').textContent = numero(1+(i ? moto : piloto))+' / '+numero(i ? MOTOS.length : AMIGOS.length);
    }
    id('categoria').textContent = veiculo.categoria;
    // Perfil recreativo. Não altera os atributos usados pela física ou IA.
    const dados = [Math.round(amigo.agressividade*10),
      Math.round(6+(amigo.velocidade-1)*100),4+(piloto*5+3)%7];
    id('atributos').querySelectorAll('meter').forEach((barra,i) => barra.value=dados[i]);
    acoes.montar(amigo,veiculo);
  }
  function trocar(i,passo) {
    destacar(garagem,i);
    if (i===0) piloto = circular(piloto+passo,AMIGOS.length);
    else moto = circular(moto+passo,MOTOS.length);
    mostrar();
  }
  id('inicio').onclick = acoes.abrir;
  seletores.forEach((seletor,i) => seletor.querySelectorAll('button').forEach((b,j) => {
    b.onclick = () => trocar(i,j ? 1 : -1);
  }));
  id('correr').onclick = acoes.correr;
  id('verPlacar').onclick = acoes.verPlacar;
  id('pausa').onclick = acoes.pausar;
  pausa[0].onclick = () => fim ? acoes.repetir() : acoes.continuar();
  pausa[1].onclick = acoes.sair;
  for (const [i,b] of pausa.entries()) b.onpointermove = () => destacar(pausa,i);
  const final=[...pausa,salvar], opcoesPausa=[...pausa,id('grafPausa'),id('climaPausa'),id('gorePausa'),...document.querySelectorAll('#mix input')];
  opcoesPausa.forEach((b,i)=>b.onpointerdown=()=>{if(!fim&&!modoPlacar)destacar(opcoesPausa,i)});
  function navegar(acao,pausado) {
    const emPlacar=pausado && modoPlacar;
    const podeSalvar=fim && !id('envio').hidden && !salvar.disabled;
    const lista = emPlacar ? [pausa[0]] : pausado ? (fim ? (podeSalvar ? final : pausa) : opcoesPausa) : garagem;
    if (pausado && foco>=lista.length) destacar(lista,0);
    if (pausado && podeSalvar && (acao==='esquerda'||acao==='direita')) {
      const i=AMIGOS.findIndex(a=>a.nome.toUpperCase()===campo.value);
      campo.value=AMIGOS[circular(i<0?piloto:i+(acao==='direita'?1:-1),AMIGOS.length)].nome.toUpperCase();
      destacar(final,2);
      salvar.scrollIntoView({block:'nearest'});
    }
    if (pausado && !fim && !emPlacar && (acao==='esquerda'||acao==='direita')) {
      const el=lista[foco];
      if(el.type==='range'){
        el.value=Number(el.value)+(acao==='direita'?5:-5);
        el.dispatchEvent(new Event('input'));
      }else id('somPausa').click();
    }
    if (acao==='cima' || acao==='baixo') destacar(lista,foco+(acao==='cima'?-1:1));
    if (acao==='confirmar' || acao==='start') {
      if (emPlacar) acoes.continuar();
      else if (pausado && fim && foco===2 && !campo.value.trim()) campo.focus();
      else if (pausado || foco===3) lista[foco].click();
      else acoes.correr();
    }
    if (pausado) {
      if (acao==='pausa'||acao==='voltar') fim ? acoes.sair() : acoes.continuar();
    } else {
      if (acao==='voltar'||acao==='pausa') acoes.sair();
      if (foco<2 && (acao==='direita'||acao==='esquerda')) trocar(foco,acao==='direita'?1:-1);
    }
  }
  function modo(tipo) {
    id('comandos').innerHTML = {
      teclado:'<kbd>↑ ↓</kbd> Escolher <kbd>← →</kbd> Trocar <kbd>Enter</kbd> Correr',
      controle:'Direcional para escolher &nbsp; · &nbsp; A / Start para correr',
      toque:''
    }[tipo];
  }
  return { navegar, modo,
    abrir() { destacar(garagem,0); mostrar(); },
    pausar(final=false) {
      fim=final;
      modoPlacar=false;
      salvar.classList.remove('foco');
      id('menu').scrollTop=0;
      id('menu').classList.remove('placar');
      id('menu').classList.toggle('final',fim);
      id('resultado').hidden=!fim;
      id('titulo').textContent=fim?'FIM DE CORRIDA':'PAUSADO';
      pausa[0].textContent=fim?'CORRER NOVAMENTE':'CONTINUAR';
      destacar(fim?pausa:opcoesPausa,0);
    },
    verPlacar() {
      fim=false;
      modoPlacar=true;
      id('menu').scrollTop=0;
      id('menu').classList.remove('final');
      id('menu').classList.add('placar');
      id('resultado').hidden=true;
      id('titulo').textContent='TOP 10';
      pausa[0].textContent='VOLTAR';
      destacar([pausa[0]],0);
      consultarPlacarSomente();
    },
    resultado,
    nivel(n,anunciar,marco=n.inicio) {
      const tema=temaDoNivel(n);
      id('nv').textContent='NV '+n.numero+' · '+tema.uf;
      id('nv').title=tema.nome;
      tempoMarco=anunciar ? 2.65 : 0;
      id('marco').hidden=!anunciar;
      if(anunciar){
        id('marco').style.opacity=1;
        id('marco').textContent='NÍVEL '+n.numero+' — '+tema.nome+(marco===n.inicio?'':' · '+marco/1000+' KM');
      }
    },
    estadoMoto(moto,dt) {
      const barra=id('integridade');
      if (Number(barra.getAttribute('aria-valuenow'))!==moto.integridade) {
        barra.setAttribute('aria-valuenow',moto.integridade);
        barra.classList.toggle('critica',moto.integridade<=1);
        for (let i=0;i<barra.children.length;i++) {
          const fracao=T.MathUtils.clamp(moto.integridade-i,0,1);
          barra.children[i].style.setProperty('--carga',fracao*100+'%');
        }
      }
      id('turbo').hidden=moto.turbo<=0;
      const p=moto.poderes;
      id('protecaoCabeca').hidden=!p.capacete;
      indicador('nitro',p.boost,'NITRO '+Math.ceil(p.boost)+' s');
      indicador('protecaoColete',p.colete,'COLETE ×'+p.colete);
      indicador('forcaExtra',p.adrenalina,'ADRENALINA '+Math.ceil(p.adrenalina)+' s');
      indicador('avisoBonus',p.aviso,p.texto);
      if (tempoMarco>0) {
        tempoMarco=Math.max(0,tempoMarco-dt);
        id('marco').style.opacity=Math.min(1,tempoMarco*3);
        id('marco').hidden=!tempoMarco;
      }
    }
  };
}

// Palco independente da pista. Câmara deslocada para reservar o espaço dos menus.
export function criarGaragem() {
  const cena = new T.Scene(), camera = new T.PerspectiveCamera(34,1,.1,60);
  const palco = new T.Group();
  cena.add(palco);
  const holofote = new T.SpotLight(0xfff4dc,53,12,.64,.82);
  holofote.position.set(-1.4,4.8,2.1);
  const recorte = new T.DirectionalLight(0x89cdff,3.2);
  recorte.position.set(2,2,-3);
  cena.add(holofote,recorte,new T.HemisphereLight(0xe9efff,0xab86a5,1.65));

  montarEstudio(cena,holofote);
  const base = new T.Mesh(new T.CylinderGeometry(1.74,1.83,.23,80),new T.MeshStandardMaterial({color:0x343946,roughness:.235,metalness:.66}));
  base.position.y=-.116;
  const disco = new T.Group();
  base.receiveShadow=true;disco.add(base);
  palco.add(disco);
  const luzes = formas();
  for (const [raio,altura,largura,cor] of [[1.72,.001,.018,0x9ae7ff],[1.79,-.104,.022,0x51baff],[1.49,.002,.009,0xffc542]]) {
    luzes.incluir(new T.TorusGeometry(raio,largura,5,96),cor,0,altura,0,Math.PI/2);
  }
  for(let i=0;i<72;i++) {
    const t = i*Math.PI/36;
    luzes.caixa(i%6 ? 0x77869b : 0xffd447,1.6*Math.sin(t),.001,1.6*Math.cos(t),.025,.005,i%6?.045:.123,0,t);
  }
  disco.add(luzes.malha(new T.MeshBasicMaterial({vertexColors:true})));
  let piloto;
  function enquadrar() {
    const w = innerWidth, h = innerHeight;
    const retrato = matchMedia('(max-aspect-ratio: 11/10)').matches;
    const painel = document.querySelector('.opcoes').getBoundingClientRect();
    const largura = retrato ? w : painel.left;
    const altura = retrato ? painel.top : h;
    const alto = Math.max(piloto?.altura ?? 2.1,1.96);
    const escala = Math.min(largura/3.58,altura/(alto+(retrato ? 1.56 : 2)));
    disco.scale.set(.84,1,.84);
    const dist = h/(2*escala*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
    const alvo = alto*.46;
    camera.position.set(0,alvo+dist*.158,dist*.987);
    camera.lookAt(0,alvo,0);
    camera.setViewOffset(w,h,(w-largura)/2,h/2-altura*(retrato ? .555 : .465),w,h);
  }
  return {
    cena,enquadrar,
    exibir(moto,personagem) {
      piloto=personagem;
      palco.add(moto.raiz);
      palco.rotation.y=2.11;
      enquadrar();
    },
    limpar() { piloto=null; },
    desenhar(render,dt) {
      sombraDinamica(holofote,4);
      palco.rotation.y+=dt*.39;
      piloto?.atualizar(dt,0,null);
      render.desenhar(cena,camera,0,0,camera.position.z);
    }
  };
}
