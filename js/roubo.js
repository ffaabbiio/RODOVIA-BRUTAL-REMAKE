import * as T from 'three';
import {formas} from './formas.js';
import {motoDaDupla} from './moto.js';
import {somEvento} from './audio.js';
import {LIMITE_TRILHO,PISTA} from './config.js';

const {smoothstep,lerp,clamp}=T.MathUtils;
const escuro=0x161923;
function ocupante(jaqueta,capacete){
  const raiz=new T.Group(),f=formas(),pernas=formas();
  f.tubo(jaqueta,[0,.04,0],[0,.54,-.18],.18,.258,9);
  f.oval(jaqueta,0,.5,-.17,.32,.16,.19);
  f.oval(escuro,0,.65,-.22,.121,.15,.12);
  f.oval(capacete,0,.82,-.25,.192,.219,.22);
  f.oval(0x152534,0,.84,-.326,.196,.115,.189);
  f.caixa(0xffdd7d,0,.79,-.037,.16,.035,.024);
  f.caixa(0xeee8d6,0,.45,.066,.37,.051,.036,-.3);
  for(const l of [-1,1]){
    pernas.tubo(0x22283a,[l*.11,.04,0],[l*.31,-.23,-.27],.124,.099);
    pernas.tubo(0x22283a,[l*.31,-.23,-.27],[l*.32,-.53,.035],.095,.073);
    pernas.oval(escuro,l*.32,-.55,-.023,.092,.076,.169);
  }
  const tronco=f.malha(),base=pernas.malha();
  raiz.add(tronco,base);
  const bracos=[-1,1].map(l=>{
    const b=formas();
    b.tubo(jaqueta,[0,0,0],[l*.089,-.23,-.125],.091,.077);
    b.tubo(jaqueta,[l*.089,-.23,-.125],[l*.11,-.37,-.43],.08,.058);
    b.oval(escuro,l*.11,-.37,-.43,.074,.07,.091);
    const m=b.malha();
    m.position.set(l*.24,.51,-.17);tronco.add(m);return m;
  });
  return {raiz,tronco,base,bracos};
}

export function criarRoubo(cena,combate){
  const dupla=motoDaDupla(),condutor=ocupante(0x282d38,0x111722);
  const garupa=ocupante(0xeb4b1b,0xffb022);
  const moto=dupla.raiz,g=garupa.raiz;
  moto.name='Dupla de São Paulo';g.name='Garupa';
  condutor.raiz.position.set(0,.95,.015);moto.add(condutor.raiz);
  cena.add(moto,g);
  const origem=new T.Vector3(),banco=new T.Vector3();
  let lado,dono,x,distancia,via,desvio;
  function limpar(){
    if(dono?.queda?.roubada)dono.moto.raiz.visible=false;
    dono=null;lado=0;moto.visible=g.visible=false;
  }
  limpar();

  // Ignora abordagens sem espaço para emparelhar.
  function cabe(r,dir,s,jogador,estrada,rivais){
    const px=r.x+dir*1.43;
    if(Math.abs(px)>LIMITE_TRILHO-.4||Math.abs(px-jogador.raiz.position.x)<1.1)return false;
    for(const outro of rivais){
      if(outro!==r&&!outro.queda&&Math.abs(outro.x-px)<1.05&&
        outro.metros>s-2&&outro.metros<r.metros+2)return false;
    }
    return !estrada.objetos.some(c=>!c.atingido&&Math.abs(c.x-px)<c.largura&&
      c.metros>s-c.raio&&c.metros<r.metros+c.raio+2);
  }

  function atualizar(t,dt,s,jogador,r,estrada,rivais){
    if(!lado){
      lado=r.x>0?-1:1;
      if(!cabe(r,lado,s,jogador,estrada,rivais))lado*=-1;
      if(!cabe(r,lado,s,jogador,estrada,rivais))return 'cancelar';
      moto.visible=g.visible=true;
    }
    if(!dono){
      const chegada=smoothstep(t,0,1.08);
      x=r.x+lado*1.43;
      if(Math.abs(x)>LIMITE_TRILHO-.28)return 'cancelar';
      distancia=lerp(-4,r.metros-s+.55,chegada);
      if(distancia<2.2&&Math.abs(x-jogador.raiz.position.x)<1.04)return 'cancelar';
      if(rivais.some(outro=>outro!==r&&!outro.queda&&Math.abs(outro.x-x)<.93&&
        Math.abs(outro.metros-s-distancia)<1.9))return 'cancelar';
      if(estrada.objetos.some(c=>!c.atingido&&Math.abs(c.x-x)<c.largura&&
        Math.abs(c.metros-s-distancia)<c.raio))return 'cancelar';
      if(t>=1.58){
        dono=r;
        // Saem por corredores distintos, conservando a ordem lateral.
        const faixa=PISTA.larguraFaixa;
        via=clamp(Math.round(r.x/faixa),-1,1)*faixa;
        desvio=lado*faixa;
        if(Math.abs(via+desvio)>faixa)via=0;
        combate.atingirRival(r,'roubo',s,estrada,-lado);
        r.placa.sprite.visible=false;
        somEvento('roubo',r.metros-s);
        if(!jogador.poderes.aviso)jogador.aviso('ROUBARAM A MOTO DE '+r.amigo.nome.toUpperCase()+'!');
      }
    }
    const fuga=Math.max(0,t-1.58);
    if(fuga>2.91||dono&&!dono.queda?.roubada)return 'fim';
    const partida=smoothstep(fuga,.36,1.48);
    const destino=x-lado*1.43;
    const frente=distancia+12*Math.max(0,fuga-.36)**2;
    const lateral=lerp(x,via+desvio,partida);
    estrada.posicionar(moto,s,frente+partida*7,lateral);
    moto.rotation.z=-lado*.095*Math.sin(partida*Math.PI);
    for(const roda of dupla.rodas)roda.rotation.x-=dt*(jogador.velocidade+24*fuga)/.373;
    if(dono){
      const roubada=r.moto;
      estrada.posicionar(roubada.raiz,s,frente-.55,lerp(destino,via,partida));
      roubada.chassi.rotation.set(0,0,lado*.15*Math.sin(partida*Math.PI));
      roubada.girarRodas((jogador.velocidade+24*fuga)*dt);
      roubada.iluminar(estrada.noite,jogador.velocidade);
      roubada.raiz.visible=true;
    }
    // O garupa transfere o peso antes de saltar e alcança o guidão da outra moto.
    const salto=smoothstep(t,1.38,2.02),arco=Math.sin(Math.PI*salto);
    const pegar=smoothstep(t,.93,1.58)*(1-smoothstep(t,1.68,2.08));
    origem.set(0,1.02,.59);moto.localToWorld(origem);
    r.moto.banco.getWorldPosition(banco);
    g.position.lerpVectors(origem,banco,salto);
    g.position.y+=arco*.68;
    g.quaternion.slerpQuaternions(moto.quaternion,r.moto.raiz.quaternion,salto);
    garupa.tronco.rotation.z=lado*.46*pegar;
    garupa.base.rotation.x=-.74*arco;
    garupa.bracos[lado>0?0:1].rotation.z=-lado*1.26*pegar;
    garupa.bracos[lado>0?0:1].rotation.x=.64*pegar;
    garupa.bracos[lado>0?1:0].rotation.x=.39*(1-salto);
    return dono?'fuga':'chegada';
  }
  return {atualizar,limpar};
}
