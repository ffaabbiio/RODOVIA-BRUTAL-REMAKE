import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {formas,sombra} from './formas.js';

// Largura da carroceria, comprimento, altura, altura dos faróis e lanternas (m).
export const frota={
  bus:['Ônibus',2.53,11.75,3.23,.76,.91],
  policia:['Crown Victoria',1.96,5.34,1.56,.66,.77],
  gol:['Gol Quadrado',1.65,3.84,1.39,.64,.73],
  s10:['S10',1.91,5.36,1.81,.9,.91],
  seal:['BYD Seal',1.88,4.8,1.46,.68,.93],
  kombi:['Kombi',1.76,4.5,2.03,.71,.86],
  fusca:['Fusca',1.59,4.08,1.51,.68,.66],
  mini:['BYD Dolphin Mini',1.72,3.78,1.58,.72,1.13],
  mb608:['Mercedes-Benz 608',2.22,6.2,2.75,.77,.57],
  dolphin:['BYD Dolphin',1.77,4.13,1.57,.72,1.01],
  aion:['Aion Y',1.88,4.54,1.65,.78,1.09],
  opala:['Opala',1.76,4.58,1.4,.66,.69],
  brasilia:['Brasília',1.66,4.01,1.48,.68,.75],
  f250:['F-250',2.08,5.65,1.92,.89,.98],
  cargo:['Ford Cargo 2428',2.49,11.5,3.15,.78,.48],
  scania:['Scania',2.54,14.6,3.92,.75,.68],
  d60:['Chevrolet D60',2.46,10.2,3.58,.78,.68],
  mb1113:['Mercedes-Benz 1113',2.48,9.85,3.33,.77,.65],
  uno_base:['Uno 1995',1.56,3.65,1.45,.66,.8],
};
const rotas=[
 ['gol','opala','escada','mini'],['s10','f250'],['seal','dolphin','brasilia'],
 ['aion','gol'],['mb608','cargo','d60','mb1113','bau'],['fusca','mini'],['dolphin','seal'],
 ['scania'],['opala','brasilia'],['kombi','firma'],['brasilia','fusca'],
 ['mini','aion'],['f250','s10'],['bus'],['fusca','gol','dolphin'],['uno_base','kombi']
];
const ambar=new T.MeshBasicMaterial({color:new T.Color(4,1.25,.02)});
const vermelho=new T.MeshBasicMaterial({color:new T.Color(5,.035,.01)});
const padrao=new T.MeshStandardMaterial({vertexColors:true,metalness:.29,roughness:.38});
const sinal=new T.BoxGeometry(.15,.065,.027);
const cores=[0xffffff,0xd5e6ff,0xffdfc7,0xe1f7fc];

function semirreboque(){
 const f=formas(),b=f.caixa;
 b(0xc8d0d6,0,2.55,2.06,2.51,2.68,10.36);
 b(0x232935,0,1.04,2.1,1.76,.36,10.2);
 for(const s of [-1,1]){
   for(const y of [1.27,3.85])b(0x637789,s*1.25,y,2.06,.05,.085,10.39);
   b(0x1f5182,s*1.26,1.6,2.06,.03,.39,10.36);
   for(let j=0;j<15;j++)b(0x98a5b1,s*1.255,2.75,j*.7-2.94,.03,2.05,.045);
   for(const z of [3.68,4.81,5.94]){
     f.tubo(0x15191e,[s*.69,.49,z],[s*1.23,.49,z],.49,.49,28);
     f.tubo(0x868e97,[s*1.23,.49,z],[s*1.25,.49,z], .30,.30,24);
     f.tubo(0x222832,[s*1.25,.49,z],[s*1.27,.49,z],.22,.22,24);
     f.tubo(0xb0bbc6,[s*1.27,.49,z],[s*1.29,.49,z],.123,.123,16);
   }
   for(let j=0;j<16;j++)b(j%2?0xfff1ca:0xc52319,s*1.278,1.28,-2.9+j*.654,.02,.063,.31);
   for(const y of [1.48,2.49,3.55])b(0x798590,s*1.12,y,7.29,.24,.09,.043);
   b(0x444e59,s*.29,2.13,7.32,.36,.055,.049);
   for(const x of [.11,.89,1.22])b(0x536473,s*x,2.55,7.26,.04,2.66,.04);
   b(0xa50d13,s*.87,.65,7.26,.49,.18,.06);
   b(0x323842,s*.91,.87,7.1,.11,.62,.12);
 }
 b(0x9ca3a9,0,.49,7.21,2.48,.14,.15);
 b(0xf1f2ef,0,.74,7.24,.46,.14,.02);
 return f.malha(padrao);
}

export function preparar(scene,id,luzes){
 const [nome,l,p,h,frente,tras]=frota[id],w=l/2,z=p/2;
 const grupo=new T.Group();
 grupo.name=nome;
 grupo.userData={w,z,h};
 scene.updateMatrixWorld(true);
 const obj=scene.getObjectByName('Detalhe');
 const caixa=new T.Box3().setFromObject(obj,true),centro=caixa.getCenter(new T.Vector3()),tam=caixa.getSize(new T.Vector3());
 const raiz=new T.Group();
 raiz.add(obj);
 obj.position.copy(centro).multiplyScalar(-1);
 obj.position.y=-caixa.min.y;
 const carreta=id==='scania';
 const espelhos=carreta||id==='cargo' ? .34 : .1;
 raiz.scale.set((l+espelhos)/tam.x,(carreta?3.38:h)/tam.y,(carreta?7.3:p)/tam.z);
 if(['mini','dolphin','seal','aion','kombi','mb608'].includes(id))raiz.rotation.y=Math.PI;
 if(carreta)raiz.position.z=-3.65;
 obj.traverse(m=>{
   if(!m.isMesh)return;
   if(id==='policia'&&m.material.name==='wheel')m.material.color.setScalar(.18);
   m.layers.enable(9);
   m.castShadow=m.receiveShadow=true;
 });
 // Mantém os índices de lanternas, sombra e setas usados pela viatura.
 grupo.add(raiz,new T.Group());
 if(id==='scania')grupo.add(semirreboque());
 if(id==='mb1113'){
   const f=formas(),b=f.caixa;
   for(let j=0;j<7;j++)b(0x939fa6,0,.67+j*.071,-z-.028,1.31,.024,.032);
   for(const s of [-1,1]){
     b(0x1e2732,s*.91,.82,-z-.01,.34,.33,.06);
     f.tubo(0xe3ebef,[s*.91,.82,-z-.03],[s*.91,.82,-z-.06],.116,.116,20);
     b(0x24282f,s*1.218,1.96,-3.17,.27,.04,.056);
     b(0x33393f,s*1.35,2.03,-3.17,.09,.36,.21);
     b(0x7e181a,s*.61,1.94,z+.015,1.198,2.45,.026);
     for(const x of [.15,1.08])b(0x939da5,s*x,1.94,z+.041,.033,2.45,.04);
     for(const y of [.94,1.95,2.96])b(0xa4abb2,s*1.14,y,z+.066,.21,.056,.029);
   }
   grupo.add(f.malha(padrao));
 }
 grupo.updateMatrixWorld(true);
 const led=formas(),frear=formas(),seta=new T.Mesh(sinal,ambar);
 const raio=new T.Raycaster();
 // Mede a superfície uma vez por molde, inclusive em capôs e tampas inclinados.
 function superficie(x,y,lado,exigirContato=false){
   raio.set(new T.Vector3(x,y,lado*(z+1)),new T.Vector3(0,0,-lado));
   const ponto=raio.intersectObject(grupo.children[0],true)[0]?.point;
   return ponto&&Math.abs(ponto.z-lado*z)<.65?ponto.z+lado*.017:exigirContato?null:lado*z;
 }
 const revisado=['uno_base','s10','f250'].includes(id);
 const a=w*(['mini','seal','dolphin','aion','kombi'].includes(id) ? .66 : revisado ? .81 : .77),b=w*(revisado ? .76 : .69);
 const tz=id==='scania'?7.303:superficie(a,tras,1),fz=superficie(b,frente,-1);
 if(['d60','mb608','cargo'].includes(id)){
   led.caixa(0x19191b,0,tras,tz-.069,l*.92,.15,.13);
   for(const s of [-1,1])led.caixa(0x24282c,s*.47,tras+.26,tz-.138,.068,.58,.11);
 }
 for(const s of [-1,1]){
   if(revisado){
     const y=id==='uno_base' ? .69:id==='s10' ? .97:1.04;
     let xLuz=s*a;
     let zLuz=superficie(xLuz,y,1,true);
     if(zLuz===null){
       xLuz=s*w*.73;
       zLuz=superficie(xLuz,y,1,true);
     }
     const zFrente=superficie(s*b,frente,-1,true);
     if(zFrente!==null)led.caixa(0xe8ebdf,s*b,frente,zFrente+.013,.108,.038,.03);
     if(zLuz===null){
       // Luz central auxiliar quando o raio lateral passa fora da lanterna.
       frear.caixa(0xffffff,s*.065,h*.93,id==='f250' ? -.08 : z*.88,.13,.035,.02);
       continue;
     }
     led.caixa(0xc91d17,xLuz,y,zLuz-.014,.096,.044,.031);
     frear.caixa(0xffffff,xLuz,y,zLuz+.004,.098,.046,.014);
     continue;
   }
   led.caixa(0xff1822,s*a,tras,tz-.022,.161,.056,.075);
   led.caixa(0xfff5df,s*b,frente,fz,.214,.055,.034);
   frear.caixa(0xffffff,s*a,tras,tz+.021,.185,.072,.016);
 }
 if(!['scania','fusca','kombi'].includes(id)){
   const y=({uno_base:.61,f250:.52,s10:.49,cargo:.48,mb608:.57,d60:.68,seal:.54})[id]??.52;
   const placa=Math.max(superficie(0,y,1),superficie(.19,y,1))+.01;
   led.caixa(0x13191e,0,y,placa,.44,.15,.027);
   led.caixa(0xbec3ba,0,y,placa+.015,.405,.125,.008);
   led.caixa(0x144383,0,y+.049,placa+.021,.405,.024,.005);
   for(let i=-3;i<=3;i++)led.caixa(0x13191e,i*.049,y-.012,placa+.022,.026,.058,.006);
 }
 seta.name='Seta';
 seta.userData.afastamento=a;
 seta.position.set(0,tras+.063,tz+.017);
 const freio=frear.malha(vermelho);
 freio.name='Freio';
 freio.visible=seta.visible=false;
 const detalhes=led.malha(luzes);
 if(id==='scania'||id==='mb1113')detalhes.add(grupo.children[2]);
 grupo.add(detalhes,sombra(l*1.78,p+2.2),seta,freio);
 return grupo;
}

function unoServico(base,escada){
 const g=base.clone(),f=formas();
 g.name=escada?'Uno com escada':'Uno de firma';
 g.children[0].traverse(o=>{
   if(!o.isMesh)return;
   o.geometry=o.geometry.clone();
   const c=o.geometry.attributes.color;
   for(let i=0;i<c.count;i++){
     if(o.material.name.startsWith('Pintura') || (o.material.name.startsWith('Distante') && c.getX(i)>.55 && c.getY(i)<.015))
       c.setXYZ(i,...(escada?[.84,.85,.78]:[.035,.26,.6]));
   }
 });
 for(const s of [-1,1]){
   f.caixa(0x222831,0,1.47,.32+s*.59,1.32,.077,.092);
   f.caixa(0xf2db60,s*.746,.77,.15,.035,.072,1.39);
   if(escada)f.caixa(0xe99a24,s*.295,1.586,.15,.075,.126,3.32);
 }
 if(escada){
   for(let j=-5;j<=5;j++)f.caixa(0xd4d8db,0,1.58,.15+j*.294,.54,.059,.056);
   for(const z of [-.05,1.13])f.caixa(0x24222b,0,1.654,z,.68,.023,.058);
 }
 g.userData.h=escada?1.67:1.53;
 g.children[2].add(f.malha(padrao));
 return g;
}

export function criarFrota(cena,trafego,luzes,viatura){
 const loader=new GLTFLoader(),modelos=new Map();
 // Carrega em paralelo durante a apresentação e a garagem.
 const fila=['gol','s10','seal','uno_base','kombi','policia','bus','aion','f250','dolphin','opala',
   'mini','brasilia','fusca','mb608','cargo','scania','d60','mb1113'];
 async function carregar(){
   while(fila.length){
     const id=fila.shift();
     try{
       const {scene}=await loader.loadAsync(new URL('../assets/veiculos/'+id+'.glb?v=86',import.meta.url).href);
       const modelo=preparar(scene,id,luzes);
       modelos.set(id,modelo);
       if(id==='uno_base'){
         modelos.set('firma',unoServico(modelo,false));
         modelos.set('escada',unoServico(modelo,true));
       }
       if(id==='policia')viatura(modelo.clone());
     }catch(e){console.warn('Veículo reserva para '+id,e)}
     await new Promise(resolve=>setTimeout(resolve,0));
   }
 }
 const pronta=Promise.all([carregar(),carregar(),carregar()]);
 trafego.forEach((o,i)=>{
   o.opcoes=rotas[i];
   o.vez=0;
   o.reservas=new Map();
   if(o.opcoes.includes('bau'))o.reservas.set('bau',o.modelo);
   o.cor=i%cores.length;
 });
 function renovar(o){
   if(!o.opcoes?.length)return;
   for(let i=0;i<o.opcoes.length;i++){
     const id=o.opcoes[o.vez++%o.opcoes.length];
     if(!modelos.has(id)&&!o.reservas.has(id))continue;
     if(!o.reservas.has(id)){
       const g=modelos.get(id).clone();
       const mat=padrao.clone();
       mat.color.setHex(cores[o.cor]);
       g.traverse(m=>{
         if(m.material===padrao)m.material=mat;
         else if(m.isMesh&&m.material.name.startsWith('Pintura')&&o.cor){
           m.material=m.material.clone();
           m.material.color.multiply(mat.color);
         }
       });
       o.reservas.set(id,g);
     }
     const modelo=o.reservas.get(id);
     if(o.modelo===modelo)return;
     o.modelo.removeFromParent();
     modelo.visible=false;
     cena.add(modelo);
     const {w,z,h}=modelo.userData;
     Object.assign(o,{modelo,raio:z+.94,largura:w+.405,alto:h,
       seta:modelo.getObjectByName('Seta'),freio:modelo.getObjectByName('Freio')});
     return;
   }
 }
 return {renovar,pronta,modelos};
}

