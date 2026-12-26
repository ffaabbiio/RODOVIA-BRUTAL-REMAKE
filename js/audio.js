// Um único contexto para o motor, os efeitos, a trilha e as gravações opcionais.
const chaveMudo='rodoviaBrutal.mudo';
const chaveMusica='rodoviaBrutal.musica';
// Índice zero é compartilhado pela abertura e pela garagem.
const trilhas=['Tela inicial','Nivel 1','Nivel 2','Nivel 3','Nivel 4','Nivel 5']
  .map((nome,i)=>'./Musicas/'+encodeURIComponent(nome)+'.mp3'+(i===0?'?v=2':''));
let faixa=0,carregamento=null;

let ctx, master, compressor, ruido, motor, corrida=false, mudo=false, musicaAtiva=true, pitch=1;
let voz, geracao=0, proximaVoz=0, ultimaBatida=-1;
const gravacoes=new Map();

// Estado da trilha sonora (MP3 opcional ou rock anos 2000 sintetizado).
let musicaGanho, musicaSaida, guitarraBus, distorcaoGuitarra, baixoBus, bateriaBus;
let trilhaTimer=null, proximoPasso=0, passoAtual=0;
// Gravações opcionais de voz dos pilotos.
const mp3Disponiveis=new Set([]);
let mp3Estado='pendente';
let mp3Buffer=null, mp3Fonte=null, mp3Gain=null, mp3Inicio=0, mp3Pausa=0;
let mp3Fade=null, geracaoTrilha=0;
const mp3Cache=new Map();
const CROSSFADE=1.6;

const volumeTrilha=()=>mp3Estado==='ausente' ? .166 : .50;

try { mudo=localStorage.getItem(chaveMudo)==='1'; } catch {}
try {
  const salvo=localStorage.getItem(chaveMusica);
  if (salvo==='0') musicaAtiva=false;
  else if (salvo==='1') musicaAtiva=true;
} catch {}

const audivel=()=>corrida && !document.hidden && !mudo;
const musicaAudivel=()=>!document.hidden && !mudo && musicaAtiva;
const pronto=()=>audivel() && ctx?.state==='running';

const volumes={musica:100,motor:85,efeitos:90,pilotos:65};
const canais={},ativos=new Set();
let ambiente,ultimaReacao=-1,ultimaMarcha=-1,velAnterior=0;
for(const nome of Object.keys(volumes)){
  const controle=document.getElementById('vol-'+nome);
  const chave='rodoviaBrutal.volume.'+nome;
  try{
    const v=localStorage.getItem(chave);
    if(v!==null&&Number.isFinite(+v))volumes[nome]=Math.max(0,Math.min(100,+v));
  }catch{}
  if(!controle)continue;
  controle.value=volumes[nome];
  const mostrar=()=>controle.nextElementSibling.textContent=controle.value+'%';
  mostrar();
  controle.oninput=()=>{
    volumes[nome]=+controle.value;
    mostrar();
    if(nome==="efeitos"&&canais.interface)canais.interface.gain.setTargetAtTime(volumes[nome]/100,ctx.currentTime,.025);
    if(canais[nome])canais[nome].gain.setTargetAtTime(volumes[nome]/100,ctx.currentTime,.025);
    try{localStorage.setItem(chave,controle.value)}catch{}
  };
}
document.addEventListener('click',e=>{
  if(!ctx||mudo||document.hidden||!e.target.closest('button')||e.target.closest('#touch'))return;
  nota(480,820,.075,.047,0,'triangle',canais.interface);
});
function misturar(){
  for(const nome of [...Object.keys(volumes),'interface']){
    const canal=canais[nome]=ctx.createGain();
    canal.gain.value=volumes[nome==='interface'?'efeitos':nome]/100;
    canal.connect(nome==='musica'||nome==='interface'?compressor:master);
  }
}
function volume() {
  if (!ctx) return;
  const agora=ctx.currentTime;
  master.gain.setTargetAtTime(audivel() ? .72 : 0,agora,.012);
  if (!audivel()) {
    ambiente?.(null);ultimaMarcha=-1;velAnterior=0;
    for(const fonte of ativos)fonte.stop();
    ativos.clear();
    geracao++;
    voz?.stop();
    voz=null;
    proximaVoz=0;
    motor.nivel.gain.cancelScheduledValues(agora);
    motor.nivel.gain.setTargetAtTime(0,agora,.012);
  }
  atualizarMusica();
}

export function estadoAudio(ativo) {
  corrida=ativo;
  if (!ativo) pitch=1;
  volume();
}

function botoesSom() {
  for (const b of document.querySelectorAll('.som')) {
    b.setAttribute('aria-pressed',String(mudo));
    b.title=mudo?'Ativar som':'Silenciar';
    b.setAttribute('aria-label',b.title);
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="'+
      (mudo?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14')+'"/></svg>';
    b.onclick=alternarSom;
  }
}

function botoesMusica() {
  for (const b of document.querySelectorAll('.musica')) {
    b.setAttribute('aria-pressed',String(!musicaAtiva));
    b.title=musicaAtiva?'Desligar música':'Ligar música';
    b.setAttribute('aria-label',b.title);
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M9 18V5l12-2v13"/>' +
      '<circle cx="6" cy="18" r="3" fill="currentColor" stroke="none"/>' +
      '<circle cx="18" cy="16" r="3" fill="currentColor" stroke="none"/>' +
      (musicaAtiva?'':'<line x1="3" y1="3" x2="21" y2="21" stroke-width="2.4"/>') +
      '</svg>';
    b.onclick=alternarMusica;
  }
}

function alternarSom() {
  liberarAudio();
  mudo=!mudo;
  try { localStorage.setItem(chaveMudo,mudo?'1':'0'); } catch {}
  volume();
  botoesSom();
}

function alternarMusica() {
  liberarAudio();
  musicaAtiva=!musicaAtiva;
  try { localStorage.setItem(chaveMusica,musicaAtiva?'1':'0'); } catch {}
  atualizarMusica();
  botoesMusica();
}

botoesSom();
botoesMusica();
document.addEventListener('visibilitychange',volume);
window.addEventListener('keydown',e=>{
  if (e.code==='KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey) alternarSom();
});

// Executar diretamente no gesto, inclusive ao voltar de uma interrupção do iOS.
export function liberarAudio() {
  const Contexto=window.AudioContext || window.webkitAudioContext;
  if (!Contexto) return;
  try {
    if (!ctx) {
      ctx=new Contexto();
      ctx.onstatechange=()=>{ if (ctx?.state==='running') atualizarMusica(); };
      compressor=ctx.createDynamicsCompressor();
      compressor.connect(ctx.destination);
      master=ctx.createGain();
      master.gain.value=0;
      master.connect(compressor);
      ruido=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
      const dados=ruido.getChannelData(0);
      for(let i=0;i<dados.length;i++) dados[i]=Math.random()*2-1;
      misturar();motor=criarMotor();ambiente=criarAmbiente();
      criarBarramentoMusica();
      volume();
    }
    if (ctx.state!=='running') {
      ctx.resume().then(()=>atualizarMusica()).catch(()=>{});
    }
    const pulso=ctx.createBufferSource();
    pulso.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
    pulso.connect(compressor);
    pulso.start();
  } catch { /* O jogo continua em navegadores sem áudio disponível. */ }
}
// Tenta iniciar assim que o jogo carrega (funciona onde autoplay é permitido).
liberarAudio();
for (const evento of ['pointerdown','touchstart','touchend','click','keydown']) {
  document.addEventListener(evento,liberarAudio,{capture:true,passive:true});
}

function criarMotor() {
  const filtro=ctx.createBiquadFilter(), nivel=ctx.createGain();
  nivel.gain.value=0;
  filtro.type='lowpass';
  filtro.frequency.value=380;
  filtro.connect(nivel).connect(canais.motor);
  function camada(tipo,ganho) {
    const fonte=tipo?ctx.createOscillator():ctx.createBufferSource();
    if (tipo) fonte.type=tipo;
    else { fonte.buffer=ruido; fonte.loop=true; }
    const g=ctx.createGain();
    g.gain.value=ganho;
    fonte.connect(g).connect(filtro);
    fonte.start();
    return fonte;
  }
  camada(null,.48);
  return {filtro,nivel,grave:camada('triangle',.82),ronco:camada('sawtooth',.54)};
}

// ---------- TRILHA SONORA ROCK ANOS 2000 (~152 BPM) ----------
function curvaDistorcao(quantidade) {
  const n=1024, curva=new Float32Array(n);
  for (let i=0;i<n;i++) {
    const x=(i*2)/n-1;
    curva[i]=Math.tanh(x*quantidade)/Math.tanh(quantidade);
  }
  return curva;
}

function criarBarramentoMusica() {
  musicaSaida=ctx.createGain();
  musicaSaida.gain.value=.72;
  musicaSaida.connect(canais.musica);
  musicaGanho=ctx.createGain();
  musicaGanho.gain.value=0;
  musicaGanho.connect(musicaSaida);

  // Guitarra base com distorção suave + simulação de gabinete 4x12 (não estridente).
  guitarraBus=ctx.createGain();
  guitarraBus.gain.value=.52;
  const passaAlta=ctx.createBiquadFilter();
  passaAlta.type='highpass';
  passaAlta.frequency.value=105;
  distorcaoGuitarra=ctx.createWaveShaper();
  distorcaoGuitarra.curve=curvaDistorcao(4.6);
  distorcaoGuitarra.oversample='2x';
  const gabinete=ctx.createBiquadFilter();
  gabinete.type='lowpass';
  gabinete.frequency.value=1650;
  gabinete.Q.value=.95;
  const medio=ctx.createBiquadFilter();
  medio.type='peaking';
  medio.frequency.value=680;
  medio.Q.value=1.1;
  medio.gain.value=2.4;
  guitarraBus.connect(passaAlta).connect(distorcaoGuitarra).connect(medio).connect(gabinete).connect(musicaGanho);

  // Baixo marcante.
  baixoBus=ctx.createGain();
  baixoBus.gain.value=.58;
  const filtroBaixo=ctx.createBiquadFilter();
  filtroBaixo.type='lowpass';
  filtroBaixo.frequency.value=410;
  filtroBaixo.Q.value=.8;
  baixoBus.connect(filtroBaixo).connect(musicaGanho);

  // Bateria rock pulsante.
  bateriaBus=ctx.createGain();
  bateriaBus.gain.value=.92;
  bateriaBus.connect(musicaGanho);
}

const BPM=152;
const COLCHEIA=60/BPM/2; // ~0.1974s por passo (8 passos por compasso)
const TOTAL_PASSOS=16*8; // 16 compassos em loop

// Notas em Hz (afinação padrão para power chords rock/skate-punk em Mi menor).
const NOTAS={
  E2:82.41, G2:98.00, A2:110.00, B2:123.47, C2:65.41, C3:130.81, D2:73.42, D3:146.83
};

// 16 compassos divididos em 4 seções para variar e não enjoar rápido:
// 0-3: Intro/Drive (Em - C - G - D)
// 4-7: Verso rápido (Em - G - D - C)
// 8-11: Refrão aberto (C - D - Em - G)
// 12-15: Ponte/Turnaround (Am - C - D - B)
const ACORDES=[
  NOTAS.E2, NOTAS.C3, NOTAS.G2, NOTAS.D3,
  NOTAS.E2, NOTAS.G2, NOTAS.D3, NOTAS.C3,
  NOTAS.C3, NOTAS.D3, NOTAS.E2, NOTAS.G2,
  NOTAS.A2, NOTAS.C3, NOTAS.D3, NOTAS.B2
];

// Baixo acompanha uma oitava abaixo (mantendo peso grave entre ~41–73 Hz).
const BAIXOS=[
  NOTAS.E2*.5, NOTAS.C2, NOTAS.G2*.5, NOTAS.D2,
  NOTAS.E2*.5, NOTAS.G2*.5, NOTAS.D2, NOTAS.C2,
  NOTAS.C2, NOTAS.D2, NOTAS.E2*.5, NOTAS.G2*.5,
  NOTAS.A2*.5, NOTAS.C2, NOTAS.D2, NOTAS.B2*.5
];

function tocarPowerChord(freq,t,duracao,volumeChord,abafado=false) {
  const g=ctx.createGain();
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(volumeChord,t+.006);
  const fim=t+duracao;
  if (abafado) {
    g.gain.exponentialRampToValueAtTime(.0008,fim);
  } else {
    g.gain.setValueAtTime(volumeChord*.86,t+duracao*.45);
    g.gain.exponentialRampToValueAtTime(.0008,fim);
  }
  g.connect(guitarraBus);

  // Fundamental + quinta + oitava leve com micro-desafinação (parede de guitarras).
  const vozes=[
    [freq,-5],
    [freq*1.498,4],
    [freq*2.0,-3]
  ];
  for (const [hz,cents] of vozes) {
    const osc=ctx.createOscillator();
    osc.type='sawtooth';
    osc.frequency.setValueAtTime(hz,t);
    osc.detune.setValueAtTime(cents,t);
    osc.connect(g);
    osc.start(t);
    osc.stop(fim+.015);
  }
}

function tocarBaixo(freq,t,duracao,forca=.65) {
  const g=ctx.createGain();
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(forca,t+.008);
  g.gain.exponentialRampToValueAtTime(.001,t+duracao);
  g.connect(baixoBus);

  const osc1=ctx.createOscillator();
  osc1.type='sawtooth';
  osc1.frequency.setValueAtTime(freq,t);
  const osc2=ctx.createOscillator();
  osc2.type='triangle';
  osc2.frequency.setValueAtTime(freq,t);
  const g2=ctx.createGain();
  g2.gain.value=.55;
  osc1.connect(g);
  osc2.connect(g2).connect(g);
  osc1.start(t); osc2.start(t);
  osc1.stop(t+duracao+.015); osc2.stop(t+duracao+.015);
}

function tocarBumbo(t,forca=.95) {
  const g=ctx.createGain();
  g.gain.setValueAtTime(forca,t);
  g.gain.exponentialRampToValueAtTime(.001,t+.16);
  g.connect(bateriaBus);
  const osc=ctx.createOscillator();
  osc.type='sine';
  osc.frequency.setValueAtTime(155,t);
  osc.frequency.exponentialRampToValueAtTime(44,t+.085);
  osc.connect(g);
  osc.start(t);
  osc.stop(t+.17);
  // Estalo curto do batedor.
  const click=ctx.createBufferSource();
  click.buffer=ruido;
  const f=ctx.createBiquadFilter();
  f.type='bandpass';
  f.frequency.value=2600;
  f.Q.value=1.2;
  const gc=ctx.createGain();
  gc.gain.setValueAtTime(forca*.22,t);
  gc.gain.exponentialRampToValueAtTime(.001,t+.016);
  click.connect(f).connect(gc).connect(bateriaBus);
  click.start(t);
  click.stop(t+.02);
}

function tocarCaixa(t,forca=.68) {
  // Ruído forte da esteira.
  const src=ctx.createBufferSource();
  src.buffer=ruido;
  const filtro=ctx.createBiquadFilter();
  filtro.type='bandpass';
  filtro.frequency.value=1850;
  filtro.Q.value=.75;
  const g=ctx.createGain();
  g.gain.setValueAtTime(forca,t);
  g.gain.exponentialRampToValueAtTime(.001,t+.14);
  src.connect(filtro).connect(g).connect(bateriaBus);
  src.start(t);
  src.stop(t+.15);

  // Corpo da pele.
  const osc=ctx.createOscillator();
  osc.type='triangle';
  osc.frequency.setValueAtTime(215,t);
  osc.frequency.exponentialRampToValueAtTime(118,t+.065);
  const go=ctx.createGain();
  go.gain.setValueAtTime(forca*.55,t);
  go.gain.exponentialRampToValueAtTime(.001,t+.085);
  osc.connect(go).connect(bateriaBus);
  osc.start(t);
  osc.stop(t+.095);
}

function tocarChimbal(t,aberto=false,forca=.16) {
  const dur=aberto?.19:.048;
  const src=ctx.createBufferSource();
  src.buffer=ruido;
  const filtro=ctx.createBiquadFilter();
  filtro.type='highpass';
  filtro.frequency.value=aberto?5800:7600;
  const g=ctx.createGain();
  g.gain.setValueAtTime(forca,t);
  g.gain.exponentialRampToValueAtTime(.001,t+dur);
  src.connect(filtro).connect(g).connect(bateriaBus);
  src.start(t);
  src.stop(t+dur+.01);
}

function tocarCrash(t,forca=.26) {
  const src=ctx.createBufferSource();
  src.buffer=ruido;
  const filtro=ctx.createBiquadFilter();
  filtro.type='highpass';
  filtro.frequency.value=4800;
  const g=ctx.createGain();
  g.gain.setValueAtTime(forca,t);
  g.gain.exponentialRampToValueAtTime(.001,t+.85);
  src.connect(filtro).connect(g).connect(bateriaBus);
  src.start(t);
  src.stop(t+.86);
}

function agendarPasso(passo,t) {
  const compasso=Math.floor(passo/8);
  const col=passo%8; // 0..7 (tempos 1, 1&, 2, 2&, 3, 3&, 4, 4&)
  const secao=Math.floor(compasso/4); // 0: intro, 1: verso, 2: refrão, 3: ponte
  const raiz=ACORDES[compasso];
  const baixo=BAIXOS[compasso];
  const virada=(compasso===15 && col>=4);

  // Guitarra base por seção.
  if (secao===0) {
    // Drive com acentos abertos nos tempos fortes e palm-mute no restante.
    const aberto=(col===0 || col===3 || col===6);
    tocarPowerChord(raiz,t,aberto?COLCHEIA*1.45:COLCHEIA*.62,aberto?.36:.23,!aberto);
  } else if (secao===1) {
    // Skate-punk rápido com abafados marcando o ritmo.
    if (col===0 || col===4) tocarPowerChord(raiz,t,COLCHEIA*1.35,.34,false);
    else if (col===2 || col===3 || col===6 || col===7) tocarPowerChord(raiz,t,COLCHEIA*.58,.21,true);
  } else if (secao===2) {
    // Refrão aberto e energético.
    if (col===0 || col===3 || col===4 || col===6) tocarPowerChord(raiz,t,COLCHEIA*1.75,.4,false);
    else tocarPowerChord(raiz,t,COLCHEIA*.8,.24,true);
  } else {
    // Ponte crescente com preparação para voltar ao início.
    if (virada) {
      tocarPowerChord(raiz,t,COLCHEIA*.85,.35,false);
    } else if (col%2===0) {
      tocarPowerChord(raiz,t,COLCHEIA*1.55,.37,false);
    }
  }

  // Baixo seguindo o riff.
  if (col===0 || col===2 || col===4 || col===6 || (secao>=1 && col===7)) {
    tocarBaixo(baixo,t,COLCHEIA*(secao===2?1.2:.92),col===0?.74:.58);
  }

  // Bateria.
  if (virada) {
    // Virada de caixa no fim do 16º compasso.
    tocarCaixa(t,col===7?.82:.55+(col-4)*.08);
    if (col===4) tocarBumbo(t,.85);
    return;
  }

  // Crash abrindo seções (compassos 0, 4, 8, 12) e reforço no refrão.
  if (col===0 && (compasso%4===0 || (secao===2 && compasso%2===0))) {
    tocarCrash(t,secao===2?.3:.24);
  }

  // Bumbo seco e pulsante.
  if (col===0 || col===4 || (secao!==1 && col===5) || (secao===1 && col===3)) {
    tocarBumbo(t,col===0?.96:.82);
  }
  // Caixa forte nos tempos 2 e 4 (col 2 e 6).
  if (col===2 || col===6) {
    tocarCaixa(t,.72);
  }
  // Chimbal conduzindo (mais aberto no refrão).
  tocarChimbal(t,secao===2 && col%2===0,col%2===0?.2:.12);
}

function iniciarSynth() {
  if (trilhaTimer || !ctx) return;
  proximoPasso=Math.max(proximoPasso,ctx.currentTime+.04);
  trilhaTimer=setInterval(()=>{
    if (!ctx || !musicaAudivel() || ctx.state!=='running') {
      pararSynth();
      return;
    }
    const limite=ctx.currentTime+.16;
    while (proximoPasso<limite) {
      agendarPasso(passoAtual,proximoPasso);
      proximoPasso+=COLCHEIA;
      passoAtual=(passoAtual+1)%TOTAL_PASSOS;
    }
  },40);
}

function pararSynth() {
  if (trilhaTimer) {
    clearInterval(trilhaTimer);
    trilhaTimer=null;
  }
  proximoPasso=0;
}

function encerrarFade() {
  if (!mp3Fade) return;
  clearTimeout(mp3Fade.timer);
  try { mp3Fade.fonte.stop(); } catch {}
  try { mp3Fade.fonte.disconnect(); mp3Fade.gain.disconnect(); } catch {}
  mp3Fade=null;
}

function fadeOutMp3(duracao=CROSSFADE) {
  if (!mp3Fonte) return;
  encerrarFade();
  const fonte=mp3Fonte, g=mp3Gain;
  mp3Fonte=null; mp3Gain=null;
  if (!ctx || !g) {
    try { fonte.stop(); } catch {}
    try { fonte.disconnect(); } catch {}
    return;
  }
  const agora=ctx.currentTime;
  const atual=Math.max(0.0001,g.gain.value);
  g.gain.cancelScheduledValues(agora);
  g.gain.setValueAtTime(atual,agora);
  g.gain.linearRampToValueAtTime(0,agora+duracao);
  const timer=setTimeout(()=>{
    if (mp3Fade?.fonte===fonte) encerrarFade();
  },(duracao+0.12)*1000);
  mp3Fade={fonte,gain:g,timer};
}

const decodificando=new Map();
export function prepararAudioCorrida(){
  return preCarregarTrilha(1);
}
function preCarregarTrilha(indice) {
  if (!ctx || indice<0 || indice>=trilhas.length || mp3Cache.has(indice)) return;
  if(decodificando.has(indice))return decodificando.get(indice);
  const url=trilhas[indice];
  const tarefa=fetch(url)
    .then(r=>r.ok?r.arrayBuffer():null)
    .then(buf=>buf?ctx.decodeAudioData(buf):null)
    .then(dec=>{ if (dec && !mp3Cache.has(indice)) mp3Cache.set(indice,dec); })
    .catch(()=>{}).finally(()=>decodificando.delete(indice));
  decodificando.set(indice,tarefa);
  return tarefa;
}

export function selecionarTrilha(nivel,reiniciar=false) {
  if(faixa===nivel && !reiniciar)return;
  const mesmaFaixa=faixa===nivel;
  carregamento?.abort();
  carregamento=null;
  const pedido=++geracaoTrilha;
  faixa=nivel;
  mp3Pausa=0;
  if (!mesmaFaixa || !mp3Buffer) {
    mp3Buffer=mp3Cache.get(nivel)||null;
    mp3Estado=mp3Buffer?'pronto':'pendente';
  }
  if (mp3Estado==='pronto') {
    pararSynth();
    if (musicaAudivel() && ctx?.state==='running') {
      fadeOutMp3(CROSSFADE);
      iniciarMp3(CROSSFADE);
    } else {
      pararMp3();
    }
    preCarregarTrilha(faixa+1);
    return;
  }
  // Enquanto carrega a próxima faixa, mantém a anterior tocando suavemente até o crossfade.
  if (pedido===geracaoTrilha) atualizarMusica();
}

async function tentarCarregarMp3() {
  if (mp3Estado!=='pendente') return;
  const alvo=faixa;
  if (mp3Cache.has(alvo)) {
    mp3Buffer=mp3Cache.get(alvo);
    mp3Estado='pronto';
    if (musicaAudivel() && ctx?.state==='running') {
      pararSynth();
      fadeOutMp3(CROSSFADE);
      iniciarMp3(CROSSFADE);
    }
    preCarregarTrilha(alvo+1);
    return;
  }
  const pedido=new AbortController();
  const geracao=geracaoTrilha;
  carregamento=pedido;
  mp3Estado='carregando';
  try {
    const resp=await fetch(trilhas[alvo],{signal:pedido.signal});
    if(!resp.ok)throw new Error('HTTP '+resp.status);
    const buffer=await ctx.decodeAudioData(await resp.arrayBuffer());
    mp3Cache.set(alvo,buffer);
    if(pedido!==carregamento || geracao!==geracaoTrilha)return;
    mp3Buffer=buffer;
    mp3Estado='pronto';
    carregamento=null;
    if (musicaAudivel() && ctx?.state==='running') {
      pararSynth();
      fadeOutMp3(CROSSFADE);
      iniciarMp3(CROSSFADE);
    }
    preCarregarTrilha(alvo+1);
    return;
  } catch {
    if(pedido!==carregamento || geracao!==geracaoTrilha)return;
    mp3Estado='ausente';
  }
  carregamento=null;
  atualizarMusica();
}

function iniciarMp3(fade=0.35) {
  if (!mp3Buffer || mp3Fonte || !ctx) return;
  const fonte=ctx.createBufferSource();
  const g=ctx.createGain();
  const agora=ctx.currentTime;
  fonte.buffer=mp3Buffer;
  fonte.loop=true;
  g.gain.setValueAtTime(0,agora);
  g.gain.linearRampToValueAtTime(1,agora+fade);
  fonte.connect(g).connect(musicaGanho);
  const offset=mp3Pausa%mp3Buffer.duration;
  mp3Inicio=agora-offset;
  fonte.start(0,offset);
  mp3Fonte=fonte;
  mp3Gain=g;
}

function pararMp3() {
  encerrarFade();
  if (!mp3Fonte) return;
  if (ctx && mp3Buffer) {
    mp3Pausa=(ctx.currentTime-mp3Inicio)%mp3Buffer.duration;
  }
  try { mp3Fonte.stop(); } catch {}
  try { mp3Fonte.disconnect(); mp3Gain?.disconnect(); } catch {}
  mp3Fonte=null;
  mp3Gain=null;
}

function atualizarMusica() {
  if (!ctx || !musicaGanho) return;
  const agora=ctx.currentTime;
  if (musicaAudivel() && ctx.state==='running') {
    if (mp3Estado==='pendente') tentarCarregarMp3();
    musicaGanho.gain.cancelScheduledValues(agora);
    musicaGanho.gain.setTargetAtTime(volumeTrilha(),agora,.12);
    if (mp3Estado==='pronto') {
      pararSynth();
      iniciarMp3();
    } else if(mp3Estado==='ausente') {
      pararMp3();
      iniciarSynth();
    }
  } else {
    musicaGanho.gain.cancelScheduledValues(agora);
    musicaGanho.gain.setTargetAtTime(0,agora,.09);
    pararSynth();
    pararMp3();
  }
}

export function tempoAudio(escala) { pitch=.76+.24*escala; }

// Cinco fontes contínuas, atualizadas a 25 Hz. Os carros compartilham uma por lado.
function criarAmbiente(){
  function faixa(onda,pan=0){
    const fonte=onda?ctx.createOscillator():ctx.createBufferSource();
    const filtro=ctx.createBiquadFilter(),g=ctx.createGain();
    if(onda)fonte.type=onda;
    else{fonte.buffer=ruido;fonte.loop=true}
    filtro.type=onda?'lowpass':'bandpass';
    filtro.Q.value=.65;
    g.gain.value=0;
    fonte.connect(filtro).connect(g);
    if(pan&&ctx.createStereoPanner){
      const p=ctx.createStereoPanner();p.pan.value=pan;
      g.connect(p).connect(canais.efeitos);
    }else g.connect(canais.efeitos);
    fonte.start();
    return (v,hz,corte=hz)=>{
      const t=ctx.currentTime;
      g.gain.setTargetAtTime(v,t,.065);
      filtro.frequency.setTargetAtTime(corte,t,.09);
      if(onda)fonte.frequency.setTargetAtTime(hz,t,.09);
    };
  }
  const vento=faixa(),pneu=faixa(),chuva=faixa();
  const lados=[-1,1].map(s=>({som:faixa('sawtooth',s*.76),s,c:null}));
  let prox=0,buzina=0,rotor=0,agua=0;
  return function atualizar(moto,objetos,s,clima,freando){
    const t=ctx.currentTime;
    if(!moto){prox=0;for(const l of lados){l.som(0,50);l.c=null}vento(0,300);pneu(0,300);chuva(0,300);return}
    if(t<prox)return;
    prox=t+.04;
    const x=moto.raiz.position.x,v=Math.min(1,moto.velocidade/95);
    const contato=moto.noAr||moto.caindo?0:v,molhado=clima.agua||0;
    vento(.18*v*v,240+620*v);
    pneu(contato*(.052+.11*molhado+.09*freando),740+molhado*1650+freando*800);
    chuva((clima.chuva||0)*.063,clima.granizo?4600:2800);
    if(molhado>.48&&contato>.28&&t>agua){
      agua=t+1.2+Math.random()*2.8;
      sopro(3400,610,.33,.23*molhado*v);
    }
    if(clima.heliAtivo&&t>rotor){
      rotor=t+.145;
      const k=1/(1+(clima.distHeli||0)*.052);
      nota(87,36,.16,.23*k);sopro(480,110,.16,.32*k);
    }
    for(const l of lados){
      let alvo=null,d=35;
      for(const c of objetos){
        if(c.atingido||c.tipo!=='carro'||(c.x-x<0?-1:1)!==l.s)continue;
        const r=Math.abs(c.metros-s)+Math.abs(c.x-x)*.88;
        if(r<d){alvo=c;d=r}
      }
      if(!alvo){l.som(0,60);l.c=null;continue}
      const grave=alvo.alto>2,dist=alvo.metros-s,rel=moto.velocidade-alvo.velocidade;
      const k=(1-d/35)**2;
      const doppler=1+Math.tanh(dist*.24)*Math.max(-.26,Math.min(.26,rel/310));
      l.som(k*(grave?.074:.043),(grave?44:73)*doppler+Math.abs(alvo.velocidade)*.68,grave?210:368);
      if(l.c===alvo&&dist*l.d<=0&&Math.abs(rel)>8){
        nota(1540,265,.43,.44*k,0,'ruido',canais.efeitos,l.s*.78);
      }
      if(d<10&&dist>0&&t>buzina&&!alvo.especial&&Math.abs(alvo.x-x)<2.5){
        buzina=t+8+Math.random()*12;
        const f=grave?168:349;
        for(const h of [f,f*1.22])nota(h,h*.985,.29,.056*k,0,'triangle',canais.efeitos,l.s*.7);
      }
      l.c=alvo;l.d=dist;
    }
  };
}

const timbres={vespa:1.33,esportiva:1.19,chopper:.72,motocross:1.08,urbana:1};
export function atualizarMotor(moto,objetos,s,clima){
  if (!pronto()) return;
  const t=ctx.currentTime, km=moto.velocidade*3.6;
  const marcha=Math.min(5,Math.floor(km/60));
  const freando=Number(km<velAnterior-.04),acelerando=km>velAnterior+.03;
  velAnterior=km;
  const tom=timbres[moto.banco.userData.modelo?.categoria]||1;
  if(!moto.caindo&&ultimaMarcha>=0&&marcha!==ultimaMarcha){
    nota(142,54,.081,.14,0,'triangle',canais.motor);
    nota(1600,415,.055,.09,0,'ruido',canais.motor);
  }
  ultimaMarcha=moto.caindo?-1:marcha;
  const giro=tom*(moto.caindo?33:41+km*.43-marcha*16+(moto.noAr?18:0)
    +(acelerando?5:0)-freando*4+Math.sin(t*11)*.72);
  motor.grave.frequency.setTargetAtTime(giro*pitch,t,.07);
  motor.ronco.frequency.setTargetAtTime(giro*(tom<1?1.51:2.01)*pitch,t,.07);
  motor.filtro.frequency.setTargetAtTime(165+giro*3.25+(acelerando?165:0),t,.08);
  motor.nivel.gain.setTargetAtTime(moto.caindo?.031:acelerando?.163:freando?.084:.126,t,.05);
  ambiente(moto,objetos,s,clima,freando);
}

// Envelope curto com varredura de frequência, tonal ou de ruído filtrado.
function nota(hz,fim,duracao,forca,atraso=0,tipo='sine',canal=canais.efeitos,pan=0) {
  if (!ctx||mudo||document.hidden||ctx.state!=='running'||!canal||(!corrida&&canal!==canais.interface)||ativos.size>=28||forca<=0)return;
  const t=ctx.currentTime+atraso, d=duracao/pitch;
  const g=ctx.createGain();
  const fonte=tipo==='ruido'?ctx.createBufferSource():ctx.createOscillator();
  let freq;
  if (tipo==='ruido') {
    fonte.buffer=ruido;
    fonte.loop=true;
    const filtro=ctx.createBiquadFilter();
    filtro.type='bandpass';
    filtro.Q.value=.85;
    fonte.connect(filtro).connect(g);
    freq=filtro.frequency;
  } else {
    fonte.type=tipo;
    fonte.connect(g);
    freq=fonte.frequency;
  }
  freq.setValueAtTime(hz*pitch,t);
  freq.exponentialRampToValueAtTime(fim*pitch,t+d);
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(forca,t+.004);
  g.gain.exponentialRampToValueAtTime(.0001,t+d);
  if(pan&&ctx.createStereoPanner){
    const p=ctx.createStereoPanner();p.pan.value=pan;
    g.connect(p).connect(canal);
  }else g.connect(canal);
  ativos.add(fonte);fonte.onended=()=>ativos.delete(fonte);
  fonte.start(t);
  fonte.stop(t+d+.01);
}
const sopro=(hz,fim,d,v,a)=>nota(hz,fim,d,v,a,'ruido');
export function somEvento(tipo,dist=0){
  const k=1/(1+Math.abs(dist)*.034);
  if(tipo==='roubo'){
    nota(88,285,1.2,.115*k,0,'sawtooth');
    nota(150,414,1.35,.07*k,.21,'triangle');
    sopro(780,185,.36,.26*k);
  }else if(tipo==='abducao'){
    nota(154,988,1.65,.16*k);
    nota(238,1460,1.75,.12*k,.08,'triangle');
    nota(560,1290,.61,.09*k,.62);
  }else if(tipo==='raio'){
    sopro(5400,780,.22,.8*k);
    nota(420,67,.29,.21*k,0,'triangle');
    trovao(.86*k,.13+Math.abs(dist)/343);
  }else{
    sopro(970,210,.12,.42*k);
    nota(134,47,.16,.22*k,.01,'triangle');
  }
}
export function trovao(forca,atraso=0){
  // Estalo inicial e reverberações graves no mesmo canal dos demais efeitos.
  sopro(1750,270,.33,.59*forca,atraso);
  sopro(390,74,2.8,1.34*forca,atraso+.04);
  sopro(210,62,3.3,1.12*forca,atraso+.29);
  sopro(156,54,2.4,.78*forca,atraso+.73);
}
export function sirene(agudo,volume,dx=0){
  if(volume<.02)return;
  const pan=Math.tanh(dx/4)*.75;
  const inicio=agudo?1020:570,fim=agudo?570:1020;
  nota(inicio,fim,.48,.092*volume,0,'triangle',canais.efeitos,pan);
  nota(inicio*1.49,fim*1.49,.4,.028*volume*volume,.03,'sine',canais.efeitos,pan);
}
export function sinal(vai) {
  const f=vai?1046:523;
  if(vai)nota(1568,1568,.37,.085,.045);
  nota(f,f,vai ? .46 : .18,.16,0,'triangle');
}
const sinais={velocidade:[330,660,1320],colete:[247,370,494],capacete:[880,1175],reparo:[523,659,784,1046],adrenalina:[196,392,294,588]};
export function coleta(tipo) {
  if(tipo==='velocidade')sopro(320,3200,.68,.38);
  if(tipo==='adrenalina'){nota(96,44,.24,.32);nota(86,42,.18,.24,.22)}
  (sinais[tipo]||[523,784,1046]).forEach((f,i)=>nota(f,f,.21,.2,i*.055,'triangle'));
}
export function pouso() {
  nota(139,46,.18,.48);
  sopro(1300,230,.13,.46);
}
function metal(arma) { return arma==='chave'||arma==='cabra'; }
export function movimento(tipo,arma,amigo){
  const chute=tipo==='chute';
  sopro(arma?3400:chute?1600:2300,360,arma?.25:chute?.2:.12,.28);
  if(Math.random()<.32)reacao(amigo,'esforco');
}
function reacao(amigo,tipo,k=1){
  if(!pronto()||ctx.currentTime-ultimaReacao<(tipo==='queda'?.32:1.25))return;
  ultimaReacao=ctx.currentTime;
  const robo=amigo?.id==='marcelo',queda=tipo==='queda',d=queda?.49:.19;
  const f=(queda?218:tipo==='dor'?158:114)*(.88+Math.random()*.24);
  const som=(a,b,v,onda,delay=0)=>nota(a,b,d,v*k,delay,onda,canais.pilotos);
  if(robo){
    som(830,125,.097,'square');som(1490,410,.082,'triangle',.072);
    som(6500,900,.31,'ruido');
  }else{
    som(f,f*.56,.12,'triangle');som(f*2.02,f*1.17,.048,'sine');
    som(950,310,.29,'ruido',.016);
  }
}
export function golpe(tipo,arma,amigo) {
  reacao(amigo,'dor');
  if(arma)nota(({bastao:292,caibro:162,chave:1830,cabra:874})[arma]||380,123,.21,.18,0,'triangle');
  if (arma) {
    nota(160,49,.23,.48);
    if (metal(arma)) {
      sopro(4100,1100,.11,.46);
      [595,936,1580,2380].forEach((f,i)=>nota(f,f*.97,.68-i*.1,.18/(i+1)));
    } else {
      nota(354,178,.14,.36,0,'triangle');
      sopro(2350,520,.18,.83);
    }
  } else if (tipo==='chute') {
    sopro(520,1800,.19,.49);
    nota(152,39,.32,.68,.055);
    sopro(920,260,.16,.6,.055);
  } else {
    nota(207,62,.14,.54);
    sopro(1620,380,.105,.78);
  }
}
export function quebra(arma) {
  for(let i=0;i<5;i++) {
    const t=.06+i*.042;
    if (metal(arma)) nota(1350+i*415,1210+i*390,.32,.14,t);
    sopro(metal(arma)?5500:2400,450,.1,.55,t);
  }
}
export function batida(leve=false,k=1,tipo="carro") {
  if (!pronto() || ctx.currentTime-ultimaBatida<.18) return;
  ultimaBatida=ctx.currentTime;
  if(tipo==='trilho'){
    sopro(3900,520,.88,.74*k);
    nota(1180,495,.52,.12*k,0,'sawtooth');
  }else if (!leve) {
    if(tipo==='carro'&&k>.58)for(let i=0;i<4;i++)nota(4100-i*415,1640,.18,.085*k,.055+i*.032);
    nota(178,36,.48,.82*k);
    sopro(2900,200,.5,.93*k);
    nota(505,166,.25,.32*k,.045,'triangle');
  }
  sopro(3200,950,leve ? .29 : .87,.45*k,.04);
  nota(1420,870,.38,.06*k,.08);
}

// Só carrega cada arquivo uma vez. Falhas de rede ou MP3 inválidos viram silêncio.
export async function tocarGritoAmigo(amigo) {
  if (!pronto() || !amigo?.audioQueda || voz || ctx.currentTime<proximaVoz) return;
  const url=amigo.audioQueda, pedido=geracao;
  if (!mp3Disponiveis.has(url)) return;
  if (!gravacoes.has(url)) {
    gravacoes.set(url,fetch(url).then(r=>r.ok?r.arrayBuffer():null)
      .then(buf=>buf?ctx.decodeAudioData(buf):null).catch(()=>null));
  }
  const inicio=ctx.currentTime;
  const buffer=await gravacoes.get(url);
  if (!buffer || !pronto() || pedido!==geracao || voz || ctx.currentTime-inicio>1.2 ||
      ctx.currentTime<proximaVoz) return;
  const fonte=ctx.createBufferSource();
  fonte.buffer=buffer;
  fonte.connect(canais.pilotos);
  fonte.onended=()=>{if (voz===fonte) voz=null;};
  voz=fonte;
  proximaVoz=ctx.currentTime+1.6;
  fonte.start(0,0,Math.min(4,buffer.duration));
}
export function queda(amigo,colisao,tipo,velocidade=40,dist=0) {
  if (!pronto()) return;
  if(dist>42)return;
  const k=Math.min(1.12,.33+Math.abs(velocidade)/93)/(1+dist*.09);
  reacao(amigo,'queda',k);
  sopro(1800,260,1.35,.52*k,.18);
  if (colisao) batida(false,k,tipo);
  else nota(128,46,.17,.37*k);
  nota(110,38,.32,.37*k,.44);
  sopro(710,170,.36,.45*k,.44);
  tocarGritoAmigo(amigo);
}
export function tachao(forca = 1) {
  if (!pronto()) return;
  nota(92, 42, .055, .14 * forca);
  sopro(680, 180, .04, .11 * forca);
}
