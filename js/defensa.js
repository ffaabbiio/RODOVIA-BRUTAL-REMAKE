import { PISTA } from './config.js';

const borda=PISTA.faixas*PISTA.larguraFaixa/2+PISTA.acostamento;
export const defensa=borda+.27;
export const alturaDefensa=.78;

// Mesmo perfil transversal das duas faixas de terreno em estrada.js.
export function nivelDoSolo(x){
  const d=Math.max(0,Math.abs(x)-borda);
  return -.11*Math.min(1,d/3)-.59*Math.max(0,d-3)/65;
}

// Só uma ejeção já confirmada pode deixar a pista. O impulso precisa
// apontar para a defensa próxima, salvo na batida direta contra ela.
export function saidaLateral(x,lado,tipo,velocidade){
  if(!lado)return null;
  const distancia=defensa-x*lado;
  if(tipo!=='trilho'&&(distancia>PISTA.larguraFaixa||velocidade<10))return null;
  const energia=Math.min(1,Math.max(0,velocidade)/90);
  return {x,lado,distancia,alcance:distancia+3.1+energia,vertical:9.3+energia};
}

// O contato com a defensa converte parte do movimento lateral em elevação.
// O chassi rola no ar e perde o movimento lateral ao tocar o terreno.
export function voarMoto(q,chassi){
  const {x,lado,alcance,vertical}=q.saida,t=q.tempo;
  const duracao=vertical/11;
  const u=Math.min(1,t/duracao),progresso=u*u*(3-2*u);
  const altura=Math.max(0,q.altura+t*(vertical-11*t));
  chassi.position.y=altura+.26*progresso;
  chassi.rotation.z=(q.inclinacao||0)*(1-u)-lado*1.52*progresso;
  chassi.rotation.x=.32*Math.sin(2*Math.PI*u);
  chassi.rotation.y=lado*1.18*progresso;
  return x+lado*alcance*progresso;
}
