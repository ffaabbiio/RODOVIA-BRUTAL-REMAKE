import * as T from 'three';
import {sirene} from './audio.js';
import {PISTA,velocidadeBase} from './config.js';
import {formas} from './formas.js';

const faixa=PISTA.larguraFaixa;
export function criarOcorrencias(registrar,modelo,trafego,rampas){
  const aviso=document.getElementById('ocorrencia');
  const viatura=registrar('carro',modelo,3.04,1.56,1.365);
  viatura.especial=true;
  trafego.push(viatura);
  modelo.name='Polícia Rodoviária';
  const barra=new T.BoxGeometry(.57,.13,.24);
  const luzes=[0x267aff,0xff1736].map((cor,i)=>{
    const led=new T.Mesh(barra,new T.MeshBasicMaterial({color:cor}));
    led.position.set(i?.3:-.3,1.60,.17);
    modelo.add(led);
    return led;
  });
  // Um único halo aditivo, sem mudar o número de luzes da cena.
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'white');g.addColorStop(1,'transparent');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const pulsoLuz=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(canvas),
    depthWrite:false,blending:T.AdditiveBlending}));
  pulsoLuz.scale.set(2.8,1.4,1);
  pulsoLuz.position.set(0,1.74,.17);
  modelo.add(pulsoLuz);
  const faixaBranca=formas();
  for(const lado of [-1,1]){
    faixaBranca.caixa(0xffffff,lado*.941,.72,0,.022,.22,1.88);
    faixaBranca.caixa(0xffca27,lado*.958,.72,0,.024,.33,.32,Math.PI/4);
  }
  faixaBranca.caixa(0xffffff,0,.67,2.086,1.12,.16,.03);
  const pintura=faixaBranca.malha();
  modelo.add(pintura);
  function equipar(g){
    const {w,z,h}=g.userData;
    const base=modelo.children.slice(0,6);
    modelo.remove(...base,...luzes,pulsoLuz,pintura);
    modelo.add(...g.children.slice(),...luzes,pulsoLuz);
    modelo.userData=g.userData;
    Object.assign(viatura,{largura:w+.405,alto:h,raio:z+.94,
      seta:modelo.getObjectByName('Seta'),freio:modelo.getObjectByName('Freio')});
    for(const luz of luzes){
      luz.position.set(Math.sign(luz.position.x)*.263,h-.037,.19);
      luz.scale.set(.87,.7,1.04);
    }
    pulsoLuz.position.y=h+.06;
  }
  let proxima,tempo,pulso,escapou,alternar;
  function guardar(o){
    o.atingido=true;o.modelo.visible=false;o.metros=Infinity;
  }
  function reiniciar(s){
    guardar(viatura);
    proxima=s+260;
    tempo=pulso=escapou=0;alternar=false;aviso.hidden=true;
  }
  function atualizar(s,dt,moto,nivel){
    const v=viatura,x=moto.raiz.position.x;
    let texto='';
    if(v.atingido && s>=proxima && !moto.caindo && moto.velocidade>29){
      const alvo=x>faixa?1.5*faixa:.5*faixa;
      const livre=p=>!trafego.some(c=>!c.atingido&&Math.abs(c.x-p)<2.4&&Math.abs(c.metros-s+11)<c.raio+10)
        &&!rampas.some(r=>Math.abs(r.x-p)<2.6&&Math.abs(r.metros-s)<65);
      const pista=livre(alvo)?alvo:2*faixa-alvo;
      if(livre(pista)){
        Object.assign(v,{x:pista,metros:s-11,velocidade:moto.velocidade+5,atingido:false,
          sinal:0,mudanca:null,podeMudar:false});
        tempo=pulso=0;
      }
    }
    if(!v.atingido){
      tempo+=dt;pulso-=dt;
      const d=v.metros-s;
      const estrelas=Math.min(5,Math.ceil(nivel.numero/2)+Math.floor(tempo/5));
      const fugiu=d< -39;
      if(fugiu||d>315||moto.caindo){
        guardar(v);proxima=s+650+Math.random()*450;
        if(fugiu&&!moto.caindo){escapou=2.2;moto.coletarBonus('adrenalina');}
      }else{
        // Aproxima, passa pela faixa livre e tenta acompanhar o piloto.
        const perto=Math.abs(v.x-x)<1.65;
        const meta=perto&&d<0?-5.7:7;
        const ritmo=velocidadeBase(s)+4+estrelas*1.4;
        v.cruzeiro=tempo>15?Math.max(13,v.velocidade-6*dt):Math.min(ritmo,Math.max(0,moto.velocidade+(meta-d)*1.2));
        if(perto&&d< -3.1)v.cruzeiro=Math.min(v.cruzeiro,moto.velocidade+Math.max(0,-d-5));
        if(!v.mudanca && !v.sinal && d< -4 && perto && tempo>.5)v.podeMudar=true;
        if(pulso<=0){
          alternar=!alternar;pulso=.39;
          sirene(alternar,Math.max(0,1-Math.abs(d)/48),v.x-x);
        }
        const azul=tempo%.32<.16;
        luzes[0].material.color.setHex(0x267aff).multiplyScalar(azul?7:.25);
        luzes[1].material.color.setHex(0xff1736).multiplyScalar(azul?.25:7);
        pulsoLuz.material.color.setHex(azul?0x206aff:0xff1239);
        pulsoLuz.material.opacity=tempo%.16<.11?.92:.24;
        if(!texto)texto='POLÍCIA '+'★'.repeat(estrelas)+' · '+Math.round(Math.abs(d))+' m';
      }
    }
    escapou=Math.max(0,escapou-dt);
    if(!texto&&escapou)texto='FUGA BEM-SUCEDIDA';
    aviso.hidden=!texto;
    if(aviso.textContent!==texto)aviso.textContent=texto;
  }
  return {reiniciar,atualizar,equipar};
}
