import { PISTA, RAMPA, velocidadeBase } from './config.js';

const faixa=PISTA.larguraFaixa;
const cruzeiro=13;
const alcance=100, inicioDesvio=60;
const recuo=RAMPA.tamanho+10; // Centro do carro antes da entrada da rampa.
const intervalo=(a,b)=>a.raio+b.raio+2.92; // Cerca de 5 m livres entre para-choques.

function ocupa(c,x){
  const m=c.mudanca;
  return Math.abs(c.x-x)<2.2 || (m && (Math.abs(m.origem-x)<2.2 || Math.abs(m.destino-x)<2.2));
}

function distanciaRampa(c,x,rampas){
  let d=Infinity;
  for(const r of rampas){
    if(Math.abs(r.x-x)>RAMPA.largura/2+c.largura-.245)continue;
    const frente=r.metros-c.metros;
    if(frente>=-c.raio)d=Math.min(d,frente);
  }
  return d;
}

// Reserva as duas faixas durante a manobra. Considera também quem está
// chegando por trás, para que a via de passagem não precise parar.
function livre(c,x,carros,desvio){
  for(const outro of carros){
    if(outro===c || outro.atingido || outro.velocidade<0 || !ocupa(outro,x))continue;
    const d=outro.metros-c.metros;
    const aproximacao=d<0 ? outro.velocidade-c.velocidade : c.velocidade-outro.velocidade;
    if(Math.abs(d)<(intervalo(c,outro)+(desvio?2:10))+Math.max(0,aproximacao)*1.6)return false;
  }
  return true;
}

function decidir(c,carros,rampas,s,dt){
  const d=distanciaRampa(c,c.x,rampas);
  const desvio=d<=alcance;
  if(!c.mudanca){
    const lado=c.x>faixa?-1:1;
    const baseDestino=lado>0?1.5*faixa:.5*faixa;
    const desvioDest=c.especial?0:(lado>0?Math.max(-.32,Math.min(.32,c.desvio||0)):Math.max(c.largura>1.4?-.32:-.56,Math.min(.22,c.desvio||0)));
    const destino=baseDestino+desvioDest;
    const visivel=c.metros-s;
    const opcional=c.podeMudar && (c.especial || visivel>30) && visivel<Math.max(95,velocidadeBase(c.metros)*2.65);
    if(desvio || opcional){
      c.podeMudar=false;
      if(desvio)c.sinal+=dt;
      // Quem aguarda atrás mantém o espaço para o primeiro da fila entrar.
      const fila=desvio && carros.some(a=>a!==c && a.metros>c.metros &&
        a.metros-c.metros<16 && ocupa(a,c.x) && a.sinal>0);
      if(!fila && distanciaRampa(c,destino,rampas)>alcance &&
         (!desvio || d<=inicioDesvio) && livre(c,destino,carros,desvio)){
        c.mudanca={origem:c.x,destino,tempo:0,espera:Math.max(0,.85-c.sinal)};
      }
      c.seta.position.x=lado*(c.seta.userData.afastamento??(c.largura-.635));
    }
  }
  const m=c.mudanca;
  if(m){
    m.tempo+=dt;
    if(m.tempo>dt)c.sinal+=dt;
    const t=Math.min(1,Math.max(0,(m.tempo-m.espera)/1.35));
    c.x=m.origem+(m.destino-m.origem)*t*t*(3-2*t);
    if(t>=1){c.mudanca=null;c.sinal=0;}
  }else if(!desvio)c.sinal=0;
  c.seta.visible=c.sinal>0 && c.sinal%.64<.34;

  const rampa=distanciaRampa(c,c.x,rampas);
  let limite=rampa-recuo-(c.raio-3.04);
  let meta=c.cruzeiro??cruzeiro;
  if(c.especial && limite<100){
    // Frear com antecedência se não houver faixa livre para contornar a rampa.
    meta=Math.min(meta,Math.sqrt(16*Math.max(0,limite)));
  }
  if(limite<inicioDesvio-recuo){
    // Se não surgiu espaço, ceda a vez e pare antes da chapa.
    meta=Math.min(meta,Math.sqrt(2*3.1*Math.max(0,limite)));
  }
  for(const outro of carros){
    if(outro===c || outro.atingido || outro.velocidade<0 || outro.metros<=c.metros)continue;
    if(!ocupa(outro,c.x) && !(c.mudanca && ocupa(outro,c.mudanca.destino)))continue;
    const folga=outro.metros-c.metros-intervalo(c,outro);
    limite=Math.min(limite,folga);
    meta=Math.min(meta,Math.sqrt(outro.velocidade**2+6*Math.max(0,folga-2)));
  }
  const v=c.velocidade;
  c.velocidade=Math.min(Math.max(0,limite)/Math.max(dt,.0001),c.especial?Math.min(meta,v+6*dt):Math.max(v-5*dt,Math.min(meta,v+3.6*dt)));
  c.freio.visible=c.velocidade<.1 || c.velocidade<v-.001;
}

export function criarTransito(carros,rampas){
  const ordem=[];
  return function atualizar(s,dt){
    if(dt<=0)return;
    ordem.length=0;
    for(const c of carros)if(!c.atingido && c.velocidade>=0)ordem.push(c);
    // O primeiro da fila escolhe antes dos demais.
    ordem.sort((a,b)=>b.metros-a.metros);
    for(const c of ordem)decidir(c,ordem,rampas,s,dt);
  };
}
