import {criarRoubo} from './roubo.js';
import {instalarMD500} from './md500.js';
import * as T from 'three';
import {temaDoNivel,ESTADOS} from './config.js';
import {formas} from './formas.js';
import {criarParticulas} from './armas.js';
import {somEvento} from './audio.js';

const basico=cor=>new T.MeshBasicMaterial({color:cor});
const neon=cor=>new T.MeshBasicMaterial({color:new T.Color(cor).multiplyScalar(4)});
const peca=(geo,mat)=>new T.Mesh(geo,mat);
const eixo=new T.Vector3(0,1,0);
const {smoothstep,damp}=T.MathUtils;

function disco(){
  const f=formas(),led=formas();
  f.tubo(0x293349,[0,-.43,0],[0,-.02,0],.74,2.24,20);
  f.tubo(0x939fa8,[0,-.02,0],[0,.33,0],2.24,1.22,20);
  f.oval(0x165267,0,.29,0,1.12,.79,1.12);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    led.caixa(i%3?0x00ffff:0x4eff69,2*Math.sin(a),-.09,2*Math.cos(a),.39,.17,.23,0,a);
  }
  led.tubo(0x32ff93,[0,-.49,0],[0,-.41,0],.66,.68);
  const nave=f.malha(new T.MeshStandardMaterial({vertexColors:true,metalness:.62,roughness:.27}));
  const luz=neon(0xffffff);luz.vertexColors=true;
  nave.add(led.malha(luz));
  return nave;
}

function criarHeli(){
  const f=formas(),b=f.caixa;
  f.oval(0x202837,0,0,0,1.13,1.05,2.04);
  f.oval(0x375c70,0,.26,1.04,1.06,.73,1.22);
  b(0x11141c,0,.3,2.21,.095,.76,.1);
  f.tubo(0x2c3641,[0,.1,-1],[0,.54,-5.8],.67,.16);
  b(0x192130,0,1,-5.65,.16,1.64,.63,-.27);
  b(0x171823,0,1,0,.2,.98,.2);
  for(const l of [-1,1]){
    b(0x151922,l*.95,-1.27,0,.12,.1,3.65);
    for(const z of [-.87,.87])b(0x181923,l*.79,-.93,z,.08,.8,.09,0,0,l*.33);
  }
  const heli=f.malha(),rotor=peca(new T.BoxGeometry(10,.05,.21),basico(0x131823));
  const cauda=peca(new T.BoxGeometry(.06,1.96,.13),rotor.material);
  const led=peca(new T.SphereGeometry(.105,6,4),neon(0xff2010));
  rotor.position.y=1.37;cauda.position.set(.23,.73,-5.62);led.position.set(0,1.83,-5.8);
  heli.add(rotor,cauda,led);
  instalarMD500(heli,rotor,cauda,led);
  return {heli,rotor,cauda,led};
}

function feixe(cor){
  return peca(new T.ConeGeometry(1.65,1,14,1,true).translate(0,-.5,0),
    new T.MeshBasicMaterial({color:cor,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
}

export function criarEventosEstado(cena,camera,combate){
  const roubo=criarRoubo(cena,combate);
  const nave=disco(),{heli,rotor,cauda,led}=criarHeli();
  const verde=feixe(0x33ff9a),branco=feixe(0xfff8dd);
  const aviso=peca(new T.IcosahedronGeometry(.2,1),neon(0x92dcff));
  const zig=formas();
  let x=0;
  for(let i=0;i<20;i++){
    const nx=Math.sin(i*33+7)*(.41+i*.06);
    zig.tubo(0xffffff,[x,i*.86,0],[nx,(i+1)*.86,0],.074,.061,5);
    if(i%4===2)zig.tubo(0xffffff,[nx,(i+1)*.86,0],[nx+1.5,i*.86-.66,0],.041,.008,4);
    x=nx;
  }
  const raio=zig.malha(neon(0x92dfff));
  const tiro=peca(new T.CylinderGeometry(.041,.028,1,5),neon(0xff9b13));
  const visuais=[nave,verde,heli,branco,raio,aviso,tiro];
  cena.add(...visuais);
  const faiscas=criarParticulas(cena);
  const foco=new T.Vector3(),origem=new T.Vector3(),dir=new T.Vector3(),proj=new T.Vector3();
  const inicio=new T.Vector3(),rotacao=new T.Quaternion();
  const candidatos=[];
  let estado,espera,t,alvo,segundo,corpo,atingido,indice,tempoTiro,lado;
  function encerrar(){
    roubo.limpar();
    for(const m of visuais)m.visible=false;
    if(corpo){corpo.visible=false;corpo=null;}
    cena.userData.heliAtivo=false;
    alvo=segundo=null;
  }
  function reiniciar(){
    encerrar();faiscas.limpar();espera=8+7*Math.random();estado=null;
  }
  reiniciar();
  function elegivel(r,s){
    const d=r.metros-s;
    if(estado===ESTADOS.SAO_PAULO&&(r.moto.altura>.01||d<4||d>22))return false;
    if(r.queda||r.impulso||r.protecaoRetorno>0||!r.moto.raiz.visible||d<2||d>33)return false;
    proj.copy(r.moto.raiz.position);proj.y+=1.15;
    proj.project(camera);
    return Math.abs(proj.x)<.91&&Math.abs(proj.y)<.92&&Math.abs(proj.z)<1;
  }
  function apontar(m,de,ate){
    dir.subVectors(de,ate);
    m.position.copy(de);m.scale.y=dir.length();
    m.quaternion.setFromUnitVectors(eixo,dir.normalize());
  }
  function iniciar(){
    const i=Math.floor(Math.random()*candidatos.length);
    alvo=candidatos[i];
    segundo=estado===ESTADOS.RIO_DE_JANEIRO&&candidatos.length>1&&Math.random()<.55?
      candidatos[(i+1)%candidatos.length]:null;
    espera=8+Math.random()*7;
    lado=alvo.x>0?-1:1;
    t=indice=0;atingido=false;tempoTiro=.91;
    foco.copy(alvo.moto.raiz.position);
    heli.position.set(foco.x+lado*18,10,foco.z-32);
  }
  function abduzir(s,estrada){
    nave.visible=true;
    const chegada=1-smoothstep(t,0,.9),saida=smoothstep(t,2.52,3.34);
    nave.position.copy(foco);
    nave.position.x+=lado*(17*chegada-12*saida);
    nave.position.y+=4.9+chegada*9+saida*24;
    nave.position.z-=chegada*40+saida*19;
    if(t>=.9&&!atingido){
      atingido=true;
      corpo=alvo.piloto.corpo;
      cena.attach(corpo);inicio.copy(corpo.position);rotacao.copy(corpo.quaternion);
      combate.atingirRival(alvo,'abducao',s,estrada);
      somEvento('abducao',foco.z);
    }
    verde.visible=t>=.9&&t<2.59;
    if(verde.visible){
      apontar(verde,nave.position,foco);
      verde.material.opacity=.29*smoothstep(t,.9,1.05)*(1-smoothstep(t,2.31,2.59));
      const a=smoothstep(t,.93,2.45);
      corpo.position.lerpVectors(inicio,nave.position,a);
      corpo.quaternion.copy(rotacao);corpo.rotateY(a*Math.PI*4);corpo.rotateZ(a*.87);
      corpo.scale.setScalar(Math.max(.001,1-smoothstep(a,.71,1)));
      corpo.visible=a<1;
    }
    if(t>=3.34)encerrar();
  }
  function descarga(s,estrada){
    aviso.visible=t<.4;
    aviso.position.copy(foco);aviso.position.y+=2.36;
    aviso.scale.setScalar(1+.54*Math.sin(t*46));
    if(t<.4)return;
    if(!atingido){
      atingido=true;
      tempoTiro=.58;
      raio.position.copy(foco);raio.position.y+=.62;
      combate.atingirRival(alvo,'raio',s,estrada);
      faiscas.emitir(raio.position,0x54bcff);
      somEvento('raio',foco.z);
    }
    raio.visible=t<.58;
    const flash=Math.max(0,1-(t-.4)*4);
    cena.userData.exposicao*=1+.35*flash;
    cena.fog.color.lerp(aviso.material.color,.085*flash);
    // Acompanha o ponto de contato da moto enquanto o chassi raspa no piso.
    if(t>.57&&t<.94&&tempoTiro<=t&&alvo.moto.raiz.visible){
      origem.copy(alvo.moto.raiz.position);origem.y+=.12;
      faiscas.emitir(origem,0xffac36);tempoTiro=t+.14;
    }
    if(t>1)encerrar();
  }
  function perseguir(dt,s,estrada){
    heli.visible=branco.visible=cena.userData.heliAtivo=true;
    rotor.rotation.y+=dt*54;cauda.rotation.x+=dt*69;led.visible=t%.52<.25;
    const fugir=smoothstep(t,3.7,4.75);
    heli.position.x=damp(heli.position.x,foco.x+lado*(4+22*fugir),4,dt);
    heli.position.y=damp(heli.position.y,foco.y+5.45+fugir*16,4,dt);
    heli.position.z=damp(heli.position.z,foco.z-4-18*fugir,4,dt);
    heli.rotation.set(.11,lado*(-.63+2.9*fugir),lado*(.12+.46*fugir));
    cena.userData.distHeli=heli.position.distanceTo(camera.position);
    origem.copy(heli.position);origem.y-=.76;
    apontar(branco,origem,foco);branco.material.opacity=.123*(1-fugir);
    if(t>=tempoTiro&&indice<4){
      indice++;tempoTiro+=.135;
      tiro.visible=true;
      apontar(tiro,origem,foco);tiro.position.lerp(foco,.5);
      faiscas.emitir(foco,0xff932b);somEvento('rajada',foco.z);
      if(indice===4){
        atingido=true;
        combate.atingirRival(alvo,'rajada',s,estrada);
      }
    }else if(t>tempoTiro-.067)tiro.visible=false;
    if(atingido&&segundo&&t>1.83){
      if(elegivel(segundo,s)){
        alvo=segundo;atingido=false;indice=0;tempoTiro=2.26;
      }
      segundo=null;
    }
    if(t>=4.75)encerrar();
  }
  function atualizar(dt,s,moto,rivais,estrada){
    const tema=temaDoNivel(estrada.nivel);
    if(tema!==estado){reiniciar();estado=tema;}
    faiscas.atualizar(dt);
    switch(tema){
      case ESTADOS.PARANA:return; // A estrada controla a travessia da capivara.
      case ESTADOS.NOVA_YORK:return; // Clima natalino leve, sem evento contra rivais.

    }
    if(!alvo){
      if(moto.caindo)return;
      candidatos.length=0;
      for(const r of rivais)if(elegivel(r,s))candidatos.push(r);
      if(!candidatos.length)return;
      espera-=dt;
      if(espera>0)return;
      iniciar();
    }else espera-=dt;
    t+=dt;
    if(!atingido){
      if(!elegivel(alvo,s)){
        encerrar();espera=.65;return;
      }
      foco.copy(alvo.moto.raiz.position);
      foco.y+=alvo.moto.altura;
    }
    switch(tema){
      case ESTADOS.SAO_PAULO:{
        const fase=roubo.atualizar(t,dt,s,moto,alvo,estrada,rivais);
        if(fase==='fuga')atingido=true;
        if(fase==='fim'||fase==='cancelar'){
          encerrar();
          if(fase==='cancelar')espera=1;
        }
        break;
      }
      case ESTADOS.MINAS_GERAIS:nave.rotation.y+=dt*3.2;abduzir(s,estrada);break;
      case ESTADOS.SANTA_CATARINA:descarga(s,estrada);break;
      case ESTADOS.RIO_DE_JANEIRO:perseguir(dt,s,estrada);break;
    }
  }
  return {atualizar,reiniciar};
}

