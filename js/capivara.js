import * as T from 'three';
import {formas,sombra} from './formas.js';

export function criarCapivara(cena,posicionar){
  const f=formas(),pelo=0xb77740,escuro=0x694023;
  f.oval(0x9d602f,-.12,.65,0,.78,.46,.4);
  f.oval(pelo,.27,.72,0,.52,.39,.356);
  f.oval(pelo,.61,.96,0,.38,.34,.32);
  f.oval(0x945632,.87,.91,0,.295,.254,.276);
  f.oval(0x633921,1.083,.933,0,.102,.168,.224);
  for(const l of [-1,1]){
    f.oval(escuro,.48,1.238,l*.213,.087,.112,.079);
    f.oval(0x382215,.535,1.25,l*.243,.042,.074,.043);
    f.oval(0x180f0b,.764,1.063,l*.279,.052,.051,.046);
    f.oval(0xffeed5,.785,1.081,l*.314,.014,.013,.012);
    f.oval(0x291911,1.158,1.009,l*.09,.023,.028,.033);
    f.tubo(0x3c2316,[1.16,.864,l*.064],[1.084,.842,l*.205],.012,.009,5);
  }
  const raiz=new T.Group(),corpo=f.malha(),pernas=[];
  const perna=formas();
  perna.tubo(escuro,[0,-.06,0],[0,-.47,0],.118,.063,7);
  perna.oval(0x92562c,0,-.126,0,.164,.22,.132);
  perna.oval(0x43291b,.043,-.492,0,.119,.057,.084);
  const molde=perna.malha();
  for(const x of [-.53,.38])for(const l of [-1,1]){
    const p=molde.clone();p.position.set(x,.55,.22*l);pernas.push(p);corpo.add(p);
  }
  raiz.name='Capivara';raiz.add(corpo,sombra(2.95,1.58));cena.add(raiz);
  let metros,x,lado,passo,queda,espera,voo;
  function limpar(){
    metros=Infinity;espera=2.5;raiz.visible=false;queda=passo=0;
  }
  limpar();
  function atualizar(s,dt,moto,rampas){
    if(!moto){limpar();return;}
    if(metros===Infinity){
      espera-=dt;
      if(espera>0||moto.caindo)return;
      const d=Math.max(108,moto.velocidade*4.4);
      if(rampas.some(r=>Math.abs(r.metros-s-d)<56)){espera=.6;return;}
      metros=s+d;lado=Math.random()<.5?1:-1;
      x=-lado*10;passo=queda=0;
      corpo.rotation.set(0,lado<0?Math.PI:0,0);
    }
    if(queda){
      queda+=dt;x+=voo*dt*Math.exp(-queda*1.2);
      corpo.rotation.z=lado*Math.min(1.45,queda*4);
      corpo.position.y=.81*Math.min(1,queda*4)+Math.max(0,queda*(6-9*queda));
    }else{
      passo+=dt*9;x+=lado*dt*2.14;
      corpo.position.y=.035*Math.abs(Math.sin(passo));
      for(let i=0;i<4;i++)pernas[i].rotation.z=.39*Math.sin(passo)*(i===0||i===3?1:-1);
    }
    const d=metros-s;
    if(d< -14||Math.abs(x)>12){
      limpar();espera=8+Math.random()*9;return;
    }
    raiz.visible=d<245;posicionar(raiz,s,d,x);
  }
  function contato(s,px,altura,v,dt){
    if(queda||altura>0||metros===Infinity||Math.abs(x-px-.14*lado)>1.37)return 0;
    const d=metros-s;
    if(d>1.34||d< -1.34-v*dt)return 0;
    const dir=Math.sign(x-px)||lado;
    voo=dir*Math.min(21,9+v*.16);queda=.001;
    return -dir;
  }
  return {atualizar,contato,limpar};
}
