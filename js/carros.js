import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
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

// Táxis de Nova York usam as carrocerias estacionadas da frota.
export function taxiEstacionado(tipo){
  const cor=tipo===2?0xffb20b:0xffca16;
  const {altura:h,cintura:b}=perfis[tipo];
  const f=formas();
  f.caixa(grafite,0,h+.042,.13,.94,.085,.33);
  f.caixa(0xfff4c2,0,h+.16,.13,.86,.19,.24);
  for(const lado of [-1,1]){
    // Identificação quadriculada nas portas e moldura do letreiro.
    f.caixa(grafite,lado*.445,h+.16,.13,.045,.19,.26);
    for(let j=0;j<14;j++){
      const z=-.8+j*.125;
      const x=.922+.034*Math.abs(z);
      f.caixa(grafite,lado*x,b-.19+.085*(j%2),z,.036,.086,.125);
    }
    f.caixa(grafite,lado*.966,b-.31,0,.023,.025,2.1);
    f.caixa(0xeee9cc,lado*.61,b-.12,2.096,.17,.068,.015);
  }
  return mergeGeometries([criarCarro(cor,tipo,null,true),f.malha().geometry]);
}

export function criarCarro(cor,i,luzes,estacionado=false){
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
  // Mantém o perfil da frota, sem luzes dinâmicas nem interior no estacionamento.
  if(estacionado){
    for(const s of [-1,1]){
      for(const z of [-1.32,1.31]){
        lata.tubo(preto,[s*.75,p.aro,z],[s*1.01,p.aro,z],p.aro,p.aro,12);
        lata.tubo(liga,[s*1.01,p.aro,z],[s*1.025,p.aro,z],.195,.195,10);
      }
      lata.caixa(0xe12221,s*.62,b-.12,2.056,.42,.13,.065);
      lata.caixa(0xeaf4ff,s*.62,b-.22,-2.045,.42,.11,.075);
      lata.caixa(grafite,s*.81,b+.21,.23,.04,.48,.09);
      lata.caixa(cor,s*.969,b+.08,-.61,.22,.12,.16);
    }
    lata.caixa(0xeeeeee,0,.46,2.072,.47,.14,.025);
    lata.caixa(grafite,0,.42,-2.075,.98,.18,.032);
    return mergeGeometries([lata.malha().geometry,janela.malha().geometry]);
  }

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

// Dimensões externas em metros. Mesma ordem de filhos e LOD dos automóveis.
const frota=[
  ['Picape',2.08,5.65,1.92,0x385575],
  ['Van',2.13,6.1,2.56,0xe2e6df],
  ['Baú',2.48,8.2,3.59,0xd53128],
  ['Ônibus',2.51,10.6,3.28,0x087d88],
  ['Carreta',2.56,14.6,3.92,0x234d92]
];
// Os dois sentidos compartilham geometria, mapa de cor e materiais.
// Perfil da tampa entre as lanternas. As bordas retornam para dentro
// da carroceria, cobrindo o antigo rebaixo e o emblema do atlas.
function tampaF250(){
  const linhas=[
    [.772,2.77,0x14232b],[.787,2.799,0x1c303a],[.809,2.796,0x294654],
    [.91,2.789,0x2a4858],[1.17,2.782,0x496777],[1.28,2.76,0x64818e],
    [1.314,2.744,0x718d99],[1.33,2.699,0x75909b]
  ];
  const xs=[-.835,-.818,-.8,-.68,0,.68,.8,.818,.835];
  const pontos=[],indices=[],cores=[];
  for(const [y,z,tom] of linhas){
    for(const x of xs){
      const i=pontos.length/3, borda=Math.abs(x)>.81;
      const recuo=Math.abs(x)>.83 ? .085 : borda ? .01 : 0;
      pontos.push(x,y,z-.032*x*x-recuo);
      new T.Color(borda?0x172c36:tom).toArray(cores,i*3);
      if(i>=xs.length && i%xs.length){
        const a=i-xs.length;
        indices.push(a-1,a,i,i,i-1,a-1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pontos,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // formas.incluir aplica a cor por peça, por isso mesclamos o painel depois.
  g.setAttribute('color',new T.Float32BufferAttribute(cores,3));
  return g.toNonIndexed();
}
let cargaF250;
function carregarF250(luzes){
  return cargaF250??=new GLTFLoader().loadAsync(new URL('../assets/f250.glb',import.meta.url).href).then(({scene})=>{
    const perto=scene.getObjectByName('Detalhe'), longe=scene.getObjectByName('Distante');
    const tinta=perto.material;
    tinta.roughness=.33;
    tinta.metalness=.32;
    // O GLB usa um único atlas. Reduza o brilho na borracha escura
    // e dê mais reflexo ao cromado sem separar o modelo em submalhas.
    tinta.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float valor = max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
        float borracha = 1.0-smoothstep(.008,.065,valor);
        float metal = smoothstep(.35,.8,valor);
        roughnessFactor = mix(.33-.12*metal,.83,borracha);
        metalnessFactor = (.32+.34*metal)*(1.0-borracha);
      `);
    };
    for(const m of [perto,longe]){
      m.material=tinta;
      // Frente original em +Z. Centralização longitudinal e pneus no piso.
      m.geometry.rotateY(Math.PI).translate(0,.202,-.00575).scale(5.4,5.08,6.02);
      m.geometry.computeBoundingSphere();
    }
    const led=formas(),stop=formas(),frisos=formas();
    for(const s of [-1,1]){
      const x=s*.905;
      led.caixa(0xbf0e16,x,1.045,2.742,.126,.294,.048);
      led.caixa(0xff9c21,x,1.208,2.742,.126,.055,.05);
      led.caixa(0xffe7cf,x,1.013,2.746,.126,.035,.05);
      stop.caixa(0xff1318,x,1.113,2.77,.126,.101,.018);
      led.caixa(0xe3f4ff,s*.754,.937,-2.59,.263,.078,.048);
      led.caixa(0xffb234,s*.901,.93,-2.56,.045,.091,.041);
      led.caixa(0xb9d9eb,s*.754,.837,-2.585,.25,.026,.046);
    }
    stop.caixa(0xff1516,0,1.305,2.766,.232,.034,.019);
    frisos.caixa(grafite,0,.696,2.818,.488,.163,.048);
    frisos.caixa(0xf4f3ea,0,.696,2.845,.45,.137,.012);
    frisos.caixa(0x124a99,0,.747,2.853,.45,.029,.006);
    for(let j=-3;j<=3;j++)frisos.caixa(grafite,j*.055,.678,2.853,.028,.057,.006);
    for(let j=0;j<3;j++)frisos.caixa(liga,0,.865+j*.086,-2.65,.94,.018,.018);
    const detalhes=frisos.malha(acabamento);
    detalhes.geometry=mergeGeometries([detalhes.geometry,tampaF250()]);
    return {perto,longe,led:led.malha(luzes),stop:stop.malha(luzFreio),frisos:detalhes};
  });
}

function equiparF250(g,luzes){
  carregarF250(luzes).then(({perto,longe,led,stop,frisos})=>{
    // Preserve os objetos registrados pelo trânsito, inclusive o estado de frenagem.
    const [alto,baixo,farol,,seta,freio]=g.children;
    for(const [alvo,fonte] of [[alto,perto],[baixo,longe],[farol,led],[freio,stop]]){
      alvo.geometry.dispose();
      alvo.geometry=fonte.geometry;
      alvo.material=fonte.material;
    }
    g.add(frisos.clone());
    seta.scale.set(.56,.84,1);
    seta.userData.afastamento=.905;
    seta.position.set(Math.sign(seta.position.x)*.905,1.208,2.781);
    g.name='F-250';
  }).catch(erro=>console.warn('Picape padrão mantida. Falha ao carregar a F-250.',erro));
}

// Cabine, ferragens e rodas agrupadas numa única malha de primeiro plano.
function bauDetalhado(){
  const f=formas(),b=f.caixa,aco=0xaebac3,escuro=0x202832,vermelho=0xc52826;
  function painel(c,x,y,z,w,h,d,r){
    f.incluir(new RoundedBoxGeometry(w,h,d,2,r),c,x,y,z);
  }
  b(escuro,0,.82,0,1.67,.42,8.05);
  painel(vermelho,0,1.16,-2.91,2.34,1.49,2.37,.19);
  painel(0x162b3d,0,2.17,-2.88,2.27,1.22,2.27,.23);
  painel(vermelho,0,2.78,-2.83,2.31,.24,2.22,.11);
  casca(f,vermelho,[[-3.85,.99,2.84,2.87],[-3.52,1.03,2.82,3.1],[-2.57,1.08,2.8,3.46],[-1.8,1.08,2.8,3.53]]);
  painel(escuro,0,.54,-3.96,2.39,.42,.34,.1);
  painel(escuro,0,1.17,-4.065,1.45,.75,.14,.064);
  for(let j=0;j<6;j++)b(aco,0,.93+j*.098,-4.145,1.31,.025,.024);
  b(aco,0,.59,-4.14,.49,.15,.018);
  b(0xd4d9dc,0,2.31,1.25,2.46,2.53,5.68);
  b(escuro,0,.74,4.01,2.45,.43,.17);
  b(aco,0,.37,4.06,2.4,.12,.11);
  for(const s of [-1,1]){
    b(vermelho,s*1.124,2.21,-2.2,.07,1.13,.68);
    b(vermelho,s*1.06,2.23,-3.89,.11,1.09,.12,0,s*.5);
    b(escuro,s*1.17,1.5,-2.19,.065,.06,.29);
    for(const y of [1.95,2.52])b(escuro,s*1.23,y,-3.52,.34,.04,.055);
    painel(escuro,s*1.38,2.22,-3.5,.17,.59,.19,.06);
    b(aco,s*.98,.89,-4.074,.35,.23,.063);
    b(0xf69321,s*1.14,.89,-4.095,.065,.22,.045);
    b(aco,s*1.01,.51,-1.07,.32,.53,.94);
    for(const y of [1.11,3.53])b(aco,s*1.23,y,1.25,.06,.09,5.74);
    for(let j=0;j<32;j++)b(0xb2bec6,s*1.233,2.33,-1.51+j*.177,.02,2.32,.036);
    b(vermelho,s*1.25,1.37,1.25,.02,.21,5.66);
    for(let j=0;j<9;j++)b(0xffdfb3,s*1.265,1.12,-1.39+j*.65,.01,.052,.23);
    b(0xbac5cb,s*.603,2.32,4.103,1.185,2.39,.033);
    for(const x of [.13,.94])b(0x576473,s*x,2.32,4.14,.04,2.38,.04);
    for(const y of [1.36,2.31,3.28])b(aco,s*1.1,y,4.15,.23,.084,.045);
    for(const z of [-3.05,2.96]){
      const roda=(x,r,c,n)=>f.tubo(c,[s*(x-.07),.48,z],[s*x,.48,z],r,r,n);
      f.tubo(0x15181d,[s*.78,.48,z],[s*1.204,.48,z],.48,.48,32);
      roda(1.226,.31,aco,28);roda(1.237,.245,escuro,24);roda(1.25,.16,aco,20);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4,y=.48+.122*Math.sin(a),v=z+.122*Math.cos(a);
        f.tubo(escuro,[s*1.25,y,v],[s*1.27,y,v],.022,.022,6);
      }
    }
  }
  const mesh=f.malha(pintura);
  mesh.layers.enable(9);mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

export function criarUtilitario(i,luzes){
  const [nome,l,p,h,cor]=frota[i],w=l/2,z=p/2;
  const pesado=i>=2,bus=i===3,carga=i===2||i===4;
  const aro=pesado?.48:.39, cintura=pesado?1.54:1.08;
  const teto=carga?h-.38:h, fim=bus||i===1?z:-z+(carga?2.35:3.72);
  const eixos=[-z+(bus?1.95:1.05),z-(bus?2.18:1.14)];
  if(i===4)eixos.push(-z+3.5,z-2.24,z-3.34);
  const led=formas(),stop=formas();
  function montar(detalhe){
    if(i===2&&detalhe)return bauDetalhado();
    const f=formas(),b=f.caixa;
    b(grafite,0,.56,0,l-.32,.42,p-.16);
    b(cor,0,(cintura+.35)/2,(fim-z)/2,l,cintura-.35,fim+z);
    const a=-z+(pesado?.06:i===1?.76:1.33);
    const t=a+(pesado?.24:.54);
    casca(f,0x142b39,[[a,w-.06,cintura-.03,cintura+.025],
      [t,w-.08,cintura-.03,teto-.09],[fim-.05,w-.08,cintura-.03,teto-.09]]);
    b(cor,0,teto-.075,(fim+t)/2,l-.09,.15,fim-t);
    if(carga){
      const frente=fim+.24;
      b(0xd2d8db,0,(h+1.01)/2,(frente+z)/2,l,h-1.01,z-frente);
      b(grafite,0,.88,(frente+z)/2,l,.22,z-frente);
      b(cor,0,1.33,z+.012,l,.27,.03);
      for(const x of [0,-w+.08,w-.08,-.42,.42])b(liga,x,(h+1)/2,z+.04,.046,h-1,.05);
    }else if(i===0){
      b(grafite,0,.81,(fim+z)/2,l,.13,z-fim);
      b(cor,0,1.05,z-.07,l,.55,.14);
      for(const s of [-1,1])b(cor,s*(w-.07),1.06,(fim+z)/2,.14,.54,z-fim);
    }
    for(const s of [-1,1]){
      for(const e of eixos){
        f.tubo(preto,[s*(w-.36),aro,e],[s*(w+.018),aro,e],aro,aro,14);
        if(detalhe){
          f.tubo(liga,[s*w,aro,e],[s*(w+.035),aro,e],aro*.62,aro*.62,12);
          f.tubo(grafite,[s*w,aro,e],[s*(w+.045),aro,e],aro*.32);
        }
      }
      for(let j=t+.06;j<fim;j+=1.36)b(grafite,s*(w-.073),(teto+cintura)/2,j,.052,teto-cintura,.105);
      if(bus||carga)b(bus?0xf6b537:cor,s*w,bus?1.2:1.33,0,.026,.26,p-.12);
      if(!detalhe)continue;
      b(grafite,s*(w+.09),cintura+.27,t,.21,pesado?.38:.17,.16);
      b(liga,s*w,cintura-.15,t+.94,.04,.05,.24);
      if(carga)for(let j=fim+.42;j<z;j+=.45)b(0xb6bfc9,s*w,(h+1.55)/2,j,.024,h-1.6,.042);
    }
    b(preto,0,.78,-z-.01,l*.56,.43,.05);
    b(grafite,0,.39,z,l,.17,.12);
    if(detalhe){
      for(let j=0;j<4;j++)b(liga,0,.64+j*.09,-z-.05,l*.51,.023,.035);
      b(0xecead9,0,.57,z+.055,.48,.14,.03);
      b(liga,0,.44,-z,l,.08,.13);
      if(bus)b(0xd1d7dd,0,h+.055,.7,1.6,.14,3);
    }
    const m=f.malha(detalhe?pintura:acabamento);
    m.layers.enable(9);
    m.castShadow=m.receiveShadow=detalhe;
    return m;
  }
  for(const s of [-1,1]){
    led.caixa(0xe0f7ff,s*(w-.24),.82,-z-.045,.38,.16,.05);
    led.caixa(0xff1422,s*(w-.22),.74,z+.065,.28,.135,.04);
    stop.caixa(0xff1422,s*(w-.22),.74,z+.095,.32,.16,.03);
    if(pesado)led.caixa(0xff3c13,s*(w-.16),h-.18,z+.055,.17,.07,.04);
  }
  const seta=new T.Mesh(caixaSeta,pisca),freio=stop.malha(luzFreio);
  seta.name='Seta';freio.name='Freio';seta.visible=freio.visible=false;
  seta.position.set(0,.94,z+.08);
  const g=new T.Group(),longe=montar(false);
  longe.visible=false;
  g.name=nome;
  g.userData={w,z,h};
  g.add(montar(true),longe,led.malha(luzes),sombra(l*1.74,p+2.4),seta,freio);
  if(i===0)equiparF250(g,luzes);
  return g;
}
