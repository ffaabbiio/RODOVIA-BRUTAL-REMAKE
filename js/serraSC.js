import {alcance, suavizarBorda} from './transicao.js';
import * as T from 'three';
import {nivel} from './qualidade.js';
import {obterPasto} from './texturasCenario.js';

const {smoothstep}=T.MathUtils;
const arquivo=nome=>'./assets/texturas/vegetacao/'+nome+'-sc.webp';
const distancias=[9,10.4,12,13.5,15,16.5,19,23,28,34,41,50,61,74,92,118];
const colunas=distancias.length;
// A encosta continua além da vegetação. A borda da malha só desce depois
// que a última copa já sumiu, sem movimentar as raízes durante a corrida.
const alcanceMato=[130,160,205,245],alcanceArvores=[185,240,315,400];
const sorte=(i,k)=>{const v=Math.sin(i*145.27+k*9.135)*3777;return v-Math.floor(v);};

// As serras, os pastos e a arborização urbana compartilham os mesmos mapas.
const mapas=new Map();
export function texturaVegetacao(nome){
  if(!mapas.has(nome)){
    const tex=new T.TextureLoader().load(arquivo(nome));
    tex.colorSpace=T.SRGBColorSpace;
    mapas.set(nome,tex);
  }
  return mapas.get(nome);
}

// Curvatura nas bordas da copa, com o pé do tronco no plano de origem.
// O gradiente de luz fica nos vértices e dispensa sombras extras.
export function folhagem(map,largura=1,altura=1,corte=.36){
  const geo=new T.PlaneGeometry(largura,altura,4,3).translate(0,altura/2,0);
  const {position,uv}=geo.attributes;
  const cores=[];
  for(let i=0;i<position.count;i++){
    const x=uv.getX(i)*2-1,y=uv.getY(i);
    position.setZ(i,-x*x*largura*.19*smoothstep(y,0,.6));
    const luz=(.58+.55*smoothstep(y,0,.78))*(1-.12*x*x);
    cores.push(luz*(.9+.13*y),luz,luz*(1.12-.14*y));
  }
  geo.computeVertexNormals();
  geo.setAttribute('color',new T.Float32BufferAttribute(cores,3));
  return new T.Mesh(geo,new T.MeshStandardMaterial({
    map,vertexColors:true,alphaTest:corte,side:T.DoubleSide,roughness:.9
  }));
}

const tons=[0xe1f1ff,0xf9f4d1,0xe6f7e3,0xffffff,0xd3e4eb].map(c=>new T.Color(c));
export const tomFolha=id=>tons[Math.abs(id)%tons.length];

// Mesmo marco para fachada, estacionamento e clareira, inclusive ao reciclar a pista.
export const intervaloHavan = 1320;
export const primeiraHavan = 132;
function distClareiraSC(m){
  const d=m-primeiraHavan;
  return Math.abs(d-Math.round(d/intervaloHavan)*intervaloHavan);
}
function terreno(m,lado,x){
  const livre=lado<0?1:smoothstep(distClareiraSC(m),62,96);
  const ondula=1+.26*Math.sin(m*.042+lado*2)+.13*Math.sin(m*.127+x*.15);
  const perto=livre*smoothstep(x,12,32)*(1-smoothstep(x,34,62));
  const fundo=smoothstep(x,42+24*(1-livre),85+12*(1-livre));
  return -.095+perto*9.5*ondula+fundo*(23+9*Math.sin(.032*m+lado)+4*Math.cos(.08*m))+
    .08*Math.sin(x*.6+m*.21)*smoothstep(x,10,17);
}

// Usa a superfície que a GPU realmente desenha. Repetir terreno() para cada
// árvore a cada quadro teria custo alto e deslocaria as raízes nos taludes.
function alturaNaLinha(relevo,base,x){
  let j=1;
  while(j<colunas-1&&distancias[j]<x)j++;
  const t=Math.min(1,(x-distancias[j-1])/(distancias[j]-distancias[j-1]));
  return T.MathUtils.lerp(relevo[base+j-1],relevo[base+j],t);
}

function criarSolo(linhas){
  // O relevo usa uma única malha contínua e luz de contato nas cores dos vértices.
  const g=new T.BufferGeometry(),indices=[],tam=2*linhas*colunas;
  function atributo(nome,n){
    const a=new T.BufferAttribute(new Float32Array(tam*n),n).setUsage(T.DynamicDrawUsage);
    g.setAttribute(nome,a);return a;
  }
  const xyz=atributo('position',3),uv=atributo('uv',2),cor=atributo('color',3);
  for(let l=0;l<2;l++)for(let i=1;i<linhas;i++)for(let j=1;j<colunas;j++){
    const k=(l*linhas+i)*colunas+j;
    indices.push(k-1,k,k-colunas,k-1,k-colunas,k-colunas-1);
  }
  g.setIndex(indices);
  return {g,xyz,uv,cor,relevo:new Float32Array(tam)};
}

export function criarSerra(cena,centro,altura,pool,por){
  const map=texturaVegetacao('relva');
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const pastoPBR=obterPasto(1,1);
  const solo=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({
    map,bumpMap:pastoPBR.bumpMap,bumpScale:.25,roughnessMap:pastoPBR.roughnessMap,
    roughness:.92,metalness:0,vertexColors:true,side:T.DoubleSide
  }));
  const fimSolo={value:0};
  suavizarBorda(solo.material,fimSolo);
  solo.receiveShadow=true;
  solo.frustumCulled=false;solo.visible=false;cena.add(solo);
  function folhas(nome,max){
    return pool(folhagem(texturaVegetacao(nome)),max);
  }
  // Capacidade para os dois lados no Ultra, incluindo o trecho atrás da moto.
  const altas=folhas('copa',320),baixas=folhas('bosque',320),arbustos=folhas('arbusto',1060);
  let malha,linhas=0,anterior=Infinity;
  return (ativo,s)=>{
    solo.visible=ativo;
    if(!ativo)return;
    const mato=alcanceMato[nivel],arvores=alcanceArvores[nivel],bosque=alcance();
    const fim=bosque+68;
    fimSolo.value=fim-6;
    const necessarias=Math.ceil(fim/4)+6;
    if(linhas!==necessarias){
      linhas=necessarias;
      malha=criarSolo(linhas);
      solo.geometry.dispose();
      solo.geometry=malha.g;
      anterior=Infinity;
    }
    const {g,xyz,uv,cor,relevo}=malha;
    const inicio=Math.floor(s/4)-4;
    const mudou=anterior!==inicio;
    anterior=inicio;
    for(let i=0;i<linhas;i++){
      const id=inicio+i,m=id*4,d=m-s;
      const cx=centro(s,d),cy=altura(s,d),recuo=smoothstep(d,bosque,fim);
      const entArvores=1-smoothstep(d,arvores*.68,arvores);
      const entMato=1-smoothstep(d,mato*.64,mato);
      const entBosque=1-smoothstep(d,bosque*.72,bosque);
      for(let l=0;l<2;l++){
        const lado=2*l-1;
        const base=(l*linhas+i)*colunas;
        const claro=lado===1&&distClareiraSC(m)<62;
        const a=id*lado,r=sorte(a,1),v=sorte(a,6);
        const raiz=12.6+v*4.5;
        for(let j=0;j<colunas;j++){
          const k=base+j,x=distancias[j];
          if(mudou){
            const h=terreno(m,lado,x);
            // Oclusão sob as copas sem um passe extra de sombras.
            const contato=!claro&&r>.33?.44*(1-smoothstep(Math.abs(x-raiz),0,4.6)):0;
            const sombra=.68+.11*Math.sin(m*.19+x*.23)+.11*Math.sin(m*.067+lado*3)
              -.21*smoothstep(x,23,52)-.23*(1-smoothstep(x,9,14));
            const luz=Math.max(.16,sombra*(1-contato));
            cor.setXYZ(k,luz*.96,luz,luz*1.16);
            uv.setXY(k,x/8,m/8);
            relevo[k]=h;
          }
          xyz.setXYZ(k,cx+lado*x,cy+relevo[k]*(1-recuo)-recuo*15,-d);
        }
        if(d>=bosque||d< -9)continue;
        if(!claro&&d<arvores){
          if(r>.33){
            const x=raiz,h=4.2+4*r;
            const largura=h*(.84+.34*v);
            por(r>.7?altas:baixas,cx+lado*x,cy+alturaNaLinha(relevo,base,x)-.19,
              -d,largura,h,largura,-lado*(.25+.42*v),tomFolha(a),entArvores);
          }
          if(d<mato&&v>.16){
            por(arbustos,cx+lado*(10.8+r),cy-.43,-d,2.4+v*2,1.7+v,2,-lado*(.28+.4*r),tomFolha(a+2),entMato);
          }
          if(id%2===0){
            const x=22+r*11,h=4+v*7;
            por(v>.43?baixas:altas,cx+lado*x,cy+alturaNaLinha(relevo,base,x)-1,-d,h,h,h,-lado*.47,tomFolha(a+3),entArvores);
          }
        }
        if(id%2===0){
          // Afasta o bosque do fundo da Havan, inclusive nas curvas.
          const afastamento=lado<0?0:32*(1-smoothstep(distClareiraSC(m),62,96));
          for(let j=0;j<4+nivel;j++){
            const x=43+afastamento+j*6.4+3*sorte(a,j),h=10+sorte(a,j+8)*10;
            por(arbustos,cx+lado*x,cy+alturaNaLinha(relevo,base,x)-h*.26,-d+v*3,h*1.3,h,h*.65,-lado*.73,tomFolha(a+j),entBosque);
          }
        }
      }
    }
    xyz.needsUpdate=true;
    if(mudou){uv.needsUpdate=cor.needsUpdate=true;g.computeVertexNormals();}
  };
}

