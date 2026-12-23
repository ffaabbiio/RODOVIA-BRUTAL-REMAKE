import * as T from 'three';
import {formas,sombra} from './formas.js';

// Perfis longitudinais em metros. A frente fica no sentido -Z.
const perfis=[
  {nome:'Vértice GT',altura:1.29,cintura:.84,frente:-.39,teto:.42,vidro:1.61,aro:.34},
  {nome:'Orla Sportback',altura:1.43,cintura:.91,frente:-.51,teto:.83,vidro:1.73,aro:.346},
  {nome:'Serra Cross',altura:1.54,cintura:.98,frente:-.61,teto:1.23,vidro:1.88,aro:.365},
  {nome:'Brisa RS',altura:1.45,cintura:.92,frente:-.62,teto:1.16,vidro:1.83,aro:.338}
];
const grafite=0x121923,preto=0x0b1017,liga=0xa5afb8;
const pintura=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.26,metalness:.47,clearcoat:.88,clearcoatRoughness:.16});
const vidro=new T.MeshStandardMaterial({vertexColors:true,roughness:.135,metalness:.63,envMapIntensity:1.45});
const acabamento=new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.21});
const pisca=new T.MeshBasicMaterial({color:new T.Color(4,1.22,.016)});
const luzFreio=new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(4,2,1)});
const caixaSeta=new T.BoxGeometry(.26,.081,.045);

// Seções de largura variável, com vincos longitudinais e cantos arredondados.
function casca(f,cor,secoes){
  const pontos=[],indices=[];
  for(const [z,w,base,h] of secoes){
    const inicio=pontos.length/3;
    const lado=[[.78,0],[.919,.05],[.986,.19],[1,.59],[.977,.79],[.936,.91],[.81,.983],[.44,1]];
    for(const [x,y] of lado)pontos.push(x*w,base+(h-base)*y,z);
    for(const [x,y] of lado.reverse())pontos.push(-x*w,base+(h-base)*y,z);
    if(inicio)for(let i=0;i<16;i++){
      const a=inicio+i,b=inicio+(i+1)%16;
      indices.push(a-16,b-16,a,b-16,b,a);
    }
  }
  const fim=pontos.length/3-16;
  for(let i=1;i<15;i++)indices.push(0,i+1,i,fim,fim+i,fim+i+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pontos,3));
  g.setIndex(indices);g.computeVertexNormals();
  f.incluir(g,cor,0,0,0);
}

function recorte(f,cor,z,pontos){
  const perfil=new T.Shape(pontos.map(([x,y])=>new T.Vector2(x,y)));
  const g=new T.ExtrudeGeometry(perfil,{depth:.022,bevelThickness:.006,bevelSize:.006,bevelSegments:1});
  f.incluir(g,cor,0,0,z);
}

function rodas(f,r,tipo){
  for(const s of [-1,1])for(const z of [-1.32,1.31]){
    const eixo=(a,b,raio,cor)=>f.tubo(cor,[s*a,r,z],[s*b,r,z],raio,raio,24);
    eixo(.755,.995,r,0x101217);
    eixo(.994,.999,r*.745,liga);
    eixo(.998,1.002,r*.694,0x171b24);
    eixo(1.002,1.004,r*.49,0x575a61);
    f.caixa(0xb52819,1.005*s,r,z+.121,.009,.143,.058);
    for(let j=0;j<5+tipo;j++){
      const a=j*2*Math.PI/(5+tipo);
      f.caixa(tipo===2?0x646d79:liga,s*1.009,r+.115*Math.cos(a),z+.115*Math.sin(a),
        .017,r*.638,.042,a+.17);
    }
    eixo(1.009,1.022,.058,grafite);
  }
}

export function criarCarro(cor,i,luzes){
  const tipo=i%4,p=perfis[tipo],gt=tipo===0,cross=tipo===2;
  const {altura:h,cintura:b,frente:a,teto:t,vidro:v}=p;
  const lata=formas(),janela=formas(),f=formas(),led=formas();
  const base=[
    [-2.075,.79,.255,b-.19],[-2.025,.903,.19,b-.114],[-1.878,.948,.18,b-.078],
    [-1.34,.964,.183,b+.019],[-1.03,.938,.184,b+.029],
    [-.41,.915,.18,b],[.41,.924,.18,b+.026],[1.27,.97,.18,b+.085],
    [1.76,.966,.188,b+.084],[1.98,.935,.198,b+.055],[2.066,.83,.26,b+.018]
  ];
  casca(lata,cor,base);
  // Vidros contínuos, para-brisa inclinado e conjunto do teto.
  const cabine=[
    [-1.267,.824,b-.078,b+.026],[a-.13,.794,b-.062,h-.104],
    [a,.806,b-.055,h-.035],[.04,.824,b-.051,h-.004],
    [t,.805,b-.043,h-.032],[t+.13,.791,b-.03,h-.096],[v,.799,b-.014,b+.083]
  ];
  casca(janela,0x162637,cabine);
  const teto=tipo===3||cross?grafite:cor;
  casca(lata,teto,[[a-.105,.69,h-.096,h-.063],[a,.717,h-.069,h-.008],
    [.03,.726,h-.041,h+.017],[t,.718,h-.071,h-.008],[t+.134,.69,h-.106,h-.069]]);
  rodas(f,p.aro,tipo);
  f.caixa(preto,0,.2,0,1.68,.114,3.99);
  f.caixa(grafite,0,.272,2.025,1.66,.188,.153);
  f.caixa(preto,0,b-.117,2.061,1.645,.148,.048);
  const largura=cross?.58:gt?.41:.51, topo=cross?.725:tipo===1?.43:.544;
  recorte(f,preto,-2.098,[[-.56,.265],[.56,.265],[largura,topo-.07],
    [largura-.085,topo],[-largura+.085,topo],[-largura,topo-.07]]);
  for(let j=0;j<(cross?7:3);j++)f.caixa(0x3d454e,0,.301+j*.054,-2.107,(largura-.067)*2,.013,.012);
  if(tipo===1)led.caixa(0xd9faff,0,b-.157,-2.104,.825,.024,.022);
  if(gt||tipo===3)f.caixa(grafite,0,.213,-2.021,1.763,.046,.145);
  f.caixa(liga,0,b-.118,2.096,.078,.078,.022,0,0,.785);
  f.caixa(grafite,0,b-.118,2.112,.042,.042,.012,0,0,.785);
  f.caixa(0x26313a,0,b-.292,2.079,.525,.161,.025);
  f.caixa(0xe8e8e0,0,b-.296,2.095,.436,.113,.013);
  f.caixa(0x1261b0,0,b-.244,2.104,.436,.019,.009);
  for(let j=0;j<7;j++)f.caixa(grafite,(j-3)*.05,b-.302,2.104,.027,.05,.005);
  for(let j=-3;j<=3;j++)f.caixa(preto,j*.128,.204,2.065,.021,.116,.133,-.17);
  for(const s of [-1,1]){
    const barra=(c,x1,y1,z1,x2,y2,z2,r)=>lata.tubo(c,[s*x1,y1,z1],[s*x2,y2,z2],r,r,8);
    const angulo=cross?.11:gt?-.36:-.22;
    f.caixa(preto,s*.705,.427,-2.075,.152,.263,.033,0,0,s*angulo);
    for(let j=0;j<3;j++)f.caixa(0x45515a,s*.705,.381+j*.046,-2.096,.121,.012,.011);
    if(cross||tipo===3)led.caixa(0xf8ffd8,s*.71,.389,-2.103,.115,.031,.013);
    f.caixa(0x3a414b,s*.719,.421,2.066,.26,.052,.035,0,0,s*.094);
    led.caixa(0xc51c14,s*.719,.421,2.087,.195,.019,.018,0,0,s*.094);
    f.caixa(grafite,s*.834,b-.14,2.005,.11,.124,.16,0,s*.35);
    if(cross)f.caixa(liga,s*.23,.24,2.106,.451,.041,.022);
    if(gt)lata.caixa(grafite,s*.422,b-.012,-1.662,.14,.013,.368,-.178,0,s*.03);
    barra(cor,.815,b,-1.19,.706,h-.05,a,.044);
    barra(grafite,.82,b,.11,.746,h-.049,.16,.043);
    barra(cor,.709,h-.054,t,.82,b+.068,v,.076);
    barra(0x65737c,.853,b+.002,-1.08,.853,b+.063,1.4,.012);
    if(cross)barra(liga,.59,h+.016,a+.09,.59,h+.016,t-.08,.022);
    f.caixa(grafite,s*.93,.232,0,.07,.094,1.93);
    for(const z of gt?[.32]:[.012,.937])f.caixa(0x4c5960,s*(z>.7?.94:.92),b-.124,z,.027,.031,.171);
    barra(grafite,.81,b,-.855,1.02,b+.118,-.793,.031);
    lata.oval(cor,1.036*s,b+.128,-.79,.119,.059,.082);
    f.caixa(grafite,s*1.04,b+.129,-.724,.18,.081,.012);
    f.caixa(preto,s*.614,b-.149,-2.054,.484,.13,.059,0,-s*.115,-s*.08);
    led.caixa(0xe0f7ff,s*.614,b-.142,-2.09,.435,.043,.033,0,-s*.115,-s*.08);
    led.caixa(0xe0f7ff,s*.821,b-.197,-2.064,.039,.14,.035,0,0,s*.19);
    if(tipo===3){
      led.caixa(0xff0b14,s*.643,b-.118,2.095,.317,.037,.029,0,0,-s*.198);
      led.caixa(0xff0b14,s*.762,b-.154,2.095,.122,.036,.029);
    }else if(gt){
      for(let j=0;j<3;j++)led.caixa(0xff0812,s*(.47+.123*j),b-.117,2.096,.066,.112,.028,0,0,-.28*s);
      f.caixa(preto,s*.581,b+.071,1.884,.058,.197,.064);
    }else{
      led.caixa(0xff0713,s*.63,b-.101,2.091,.381,.041,.024,0,0,.074*s);
      led.caixa(0xff1722,s*.795,b-.149,2.09,.047,.106,.026,0,0,-.18*s);
    }
    if(tipo!==1){
      f.tubo(liga,[s*.63,.284,2.06],[s*.63,.284,2.126],.073,.073,12);
      f.tubo(preto,[s*.63,.284,2.12],[s*.63,.284,2.13],.055,.055,12);
    }
  }
  if(gt)f.caixa(grafite,0,b+.178,1.904,1.795,.046,.208,-.118);
  else if(tipo===1)led.caixa(0xff0610,0,b-.112,2.096,1.023,.024,.025);
  else f.caixa(grafite,0,h-.025,t+.124,1.456,.048,.218);
  led.caixa(0xff172b,0,h-.067,t+.152,.36,.026,.021);
  const m=lata.malha(pintura),sinal=new T.Mesh(caixaSeta,pisca);
  m.name=p.nome;
  sinal.name='Seta';sinal.visible=false;
  sinal.position.set(0,b-.055,2.13);
  const luzesFreio=formas();
  for(const lado of [-1,1])luzesFreio.caixa(0xff1422,lado*.65,b-.135,2.124,.37,.082,.026);
  luzesFreio.caixa(0xff2633,0,h-.066,t+.167,.44,.048,.03);
  const freio=luzesFreio.malha(luzFreio);
  freio.name='Freio';freio.visible=false;
  m.add(janela.malha(vidro),f.malha(acabamento),led.malha(luzes));
  m.traverse(o=>{o.layers.enable(9);o.castShadow=o.receiveShadow=o.material!==luzes;});
  // Uma única malha fosca substitui as peças pequenas no horizonte.
  const simples=formas();
  casca(simples,cor,base);
  casca(simples,0x182331,cabine);
  for(const s of [-1,1])for(const z of [-1.32,1.31])
    simples.tubo(preto,[s*.76,p.aro,z],[s*.99,p.aro,z],p.aro,p.aro,10);
  const longe=simples.malha(acabamento),grupo=new T.Group();
  longe.visible=false;
  const farois=m.children[2];
  grupo.name=p.nome;
  grupo.add(m,longe,farois,sombra(3.59,6.42),sinal,freio);
  return grupo;
}
