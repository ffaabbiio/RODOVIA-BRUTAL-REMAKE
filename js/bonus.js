import * as T from 'three';
import { PISTA, NIVEIS_DIFICULDADE, proximoMarco } from './config.js';

const cores={velocidade:'#29e6ff',colete:'#579fff',reparo:'#43ff91',capacete:'#ffcb42',adrenalina:'#ff5c39'};
const rotulo={colete:'COLETE',reparo:'REPARO',capacete:'CAPACETE',adrenalina:'ADRENALINA'};
const icones={
  colete:'M76 54 L102 47 Q128 85 154 47 L180 54 L173 86 L188 104 L180 163 H76 L68 104 L83 86 Z',
  reparo:'M108 44 H148 V84 H188 V124 H148 V164 H108 V124 H68 V84 H108 Z',
  capacete:'M62 134 Q40 62 113 46 Q182 31 197 96 L120 96 L140 124 L194 128 L188 158 L109 166 Z',
  adrenalina:'M132 38 L175 38 L139 92 H180 L91 174 L115 114 H80 Z'
};
function material(tipo){
  const tela=document.createElement('canvas');
  tela.width=tela.height=256;
  const c=tela.getContext('2d'),cor=cores[tipo];
  c.fillStyle='#091628ea';
  c.strokeStyle=cor;
  c.lineWidth=9;
  c.shadowBlur=14;c.shadowColor=cor;
  c.beginPath();
  c.roundRect(14,14,228,228,tipo==='velocidade'?12:50);
  c.fill();c.stroke();
  if(tipo==='velocidade'){
    c.lineWidth=18;
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(43,90+i*61);c.lineTo(128,48+i*61);c.lineTo(213,90+i*61);
      c.strokeStyle=i===0?'white':cor;c.stroke();
    }
  }else{
    c.fillStyle=cor;c.fill(new Path2D(icones[tipo]));
    c.shadowBlur=0;
    if(tipo==='colete'){
      c.fillStyle='#142f61';
      for(const y of [95,119,143])c.fillRect(88,y,80,7);
    }
    c.fillStyle='white';c.textAlign='center';c.font='900 28px Arial';
    c.fillText(rotulo[tipo],128,212,209);
  }
  const map=new T.CanvasTexture(tela);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
}

export function criarBonus(cena,posicionar,assentarBoost){
  const materiais=Object.fromEntries(Object.keys(cores).map(t=>[t,material(t)]));
  const sequencia=['velocidade','colete','reparo','velocidade','capacete','adrenalina'];
  const plano=new T.PlaneGeometry();
  const itens=Array.from({length:4},()=>{
    const placa=new T.Mesh(plano,materiais.velocidade);
    placa.visible=false;
    cena.add(placa);
    return {placa,piso:new T.PlaneGeometry(1,1,1,3)};
  });
  let indice,proximo,tempo;
  // Um kit por metade de nível. O último nível continua após os 35 km,
  // mas o marco da velocidade máxima encerra a distribuição de reparos.
  let reparos=[];
  function planejarReparos(s){
    reparos=[];
    for(const nivel of NIVEIS_DIFICULDADE){
      const metade=(proximoMarco(nivel)-nivel.inicio)/2;
      for(let i=0;i<2;i++){
        const metros=nivel.inicio+(i+.35+Math.random()*.3)*metade;
        if(metros>=s)reparos.push(metros);
      }
    }
  }
  function colocar(item){
    // Os espaços de reparo não usados ficam vazios, sem aumentar a
    // frequência das proteções. Perder um kit também consome a oportunidade.
    if(sequencia[indice%sequencia.length]==='reparo'){
      indice++;
      proximo+=105+Math.random()*18;
    }
    if(reparos.length && proximo>=reparos[0]){
      item.tipo='reparo';
      reparos.shift();
    }else{
      item.tipo=sequencia[indice%sequencia.length];
    }
    item.metros=proximo;
    item.faixa=indice===0 ? .5 : (Math.random()<.25?-1:1)*(Math.random()<.5 ? .5 : 1.5);
    item.placa.geometry=item.tipo==='velocidade'?item.piso:plano;
    item.placa.material=materiais[item.tipo];
    item.placa.name='Bonus-'+item.tipo;
    item.placa.visible=false;
    item.fixado=false;
    indice++;
    proximo+=105+Math.random()*18;
  }
  function reiniciar(s){
    planejarReparos(s);
    indice=tempo=0;
    proximo=s+168;
    itens.forEach(colocar);
  }
  function atualizar(s,dt,moto,rampas,armas){
    tempo+=dt;
    for(const item of itens){
      const {placa,tipo}=item;
      const d=item.metros-s;
      if(d< -6){colocar(item);continue;}
      placa.visible=!!moto && d<220;
      if(!placa.visible)continue;
      if(!item.fixado){
        item.x=item.faixa*PISTA.larguraFaixa;
        for(const r of rampas){
          if(Math.abs(r.metros-item.metros)<55 && Math.abs(r.x-item.x)<2)item.x=-item.x;
        }
        for(const a of armas){
          if(Math.abs(a.metros-item.metros)<15 && Math.abs(a.x-item.x)<2)
            item.x=Math.sign(item.x)*2*PISTA.larguraFaixa-item.x;
        }
        item.fixado=true;
      }
      posicionar(placa,s,d,item.x);
      const piso=tipo==='velocidade';
      if(piso){
        assentarBoost(placa,s,d,item.x);
      }else{
        placa.position.y+=1.14+.09*Math.sin(tempo*4);
        placa.scale.setScalar(1.43);
      }
      if(!moto.caindo && moto.altura<(piso ? .32 : 1.55) && Math.abs(d)<(piso?2.7:Math.max(1.8,moto.velocidade*dt*.51))
        && Math.abs(moto.raiz.position.x-item.x)<(piso?1.6:1.22)){
        moto.coletarBonus(tipo);
        colocar(item);
      }
    }
  }
  // Reutiliza os mesmos materiais e pisos que serão usados na pista.
  const amostras=Object.values(materiais).map((mat,i)=>new T.Mesh(itens[i]?.piso??plano,mat));
  return {amostras,reiniciar,atualizar,perto:s=>itens.some(i=>Math.abs(i.metros-s)<22)};
}
