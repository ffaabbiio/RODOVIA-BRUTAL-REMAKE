import * as T from 'three';
import {nivel} from './qualidade.js';
import {obterPasto} from './texturasCenario.js';

const {smoothstep}=T.MathUtils;
const arquivo=nome=>'./assets/texturas/vegetacao/'+nome+'-sc.webp';
const distancias=[9,10.4,12,13.5,15,16.5,19,23,28,34,41,50,61,74,92,118];
const colunas=distancias.length,linhas=68;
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

// Reserva o terreno plano da loja e do estacionamento a cada 264 metros.
function terreno(m,lado,x){
  const livre=lado<0?1:smoothstep(Math.abs(((m+107)%264)-132),53,88);
  const ondula=1+.26*Math.sin(m*.042+lado*2)+.13*Math.sin(m*.127+x*.15);
  const perto=livre*smoothstep(x,12,32)*(1-smoothstep(x,34,62));
  const fundo=smoothstep(x,42,85);
  return -.095+perto*9.5*ondula+fundo*(23+9*Math.sin(.032*m+lado)+4*Math.cos(.08*m))+
    .08*Math.sin(x*.6+m*.21)*smoothstep(x,10,17);
}

export function criarSerra(cena,centro,altura,pool,por){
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
  const map=texturaVegetacao('relva');
  map.wrapS=map.wrapT=T.RepeatWrapping;
  const pastoPBR=obterPasto(1,1);
  const solo=new T.Mesh(g,new T.MeshStandardMaterial({
    map,bumpMap:pastoPBR.bumpMap,bumpScale:.25,roughnessMap:pastoPBR.roughnessMap,
    roughness:.92,metalness:0,vertexColors:true,side:T.DoubleSide
  }));
  solo.receiveShadow=true;
  solo.frustumCulled=false;solo.visible=false;cena.add(solo);
  function folhas(nome,max){
    return pool(folhagem(texturaVegetacao(nome)),max);
  }
  const altas=folhas('copa',190),baixas=folhas('bosque',190),arbustos=folhas('arbusto',460);
  const relevo=new Float32Array(tam);
  let anterior=Infinity;
  return (ativo,s)=>{
    solo.visible=ativo;
    if(!ativo)return;
    const inicio=Math.floor(s/4)-4;
    const mudou=anterior!==inicio;
    anterior=inicio;
    for(let i=0;i<linhas;i++){
      const id=inicio+i,m=id*4,d=m-s;
      const cx=centro(s,d),cy=altura(s,d),recuo=smoothstep(d,110,245);
      for(let l=0;l<2;l++){
        const lado=2*l-1;
        const base=(l*linhas+i)*colunas;
        const claro=lado===1&&Math.abs(((m+107)%264)-132)<50;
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
          xyz.setXYZ(k,cx+lado*x,cy+relevo[k]*(1-.83*recuo)-recuo*9,-d);
        }
        if(d>240||d< -9)continue;
        if(!claro&&d<140){
          if(r>.33){
            const x=raiz,h=4.2+4*r;
            const largura=h*(.84+.34*v);
            por(r>.7?altas:baixas,cx+lado*x,cy+terreno(m,lado,x)*(1-.83*recuo)-recuo*9-.19,
              -d,largura,h,largura,-lado*(.25+.42*v),tomFolha(a));
          }
          if(d<92&&v>.16){
            por(arbustos,cx+lado*(10.8+r),cy-.43,-d,2.4+v*2,1.7+v,2,-lado*(.28+.4*r),tomFolha(a+2));
          }
          if(id%2===0){
            const x=22+r*11,h=4+v*7;
            por(v>.43?baixas:altas,cx+lado*x,cy+terreno(m,lado,x)*(1-.83*recuo)-recuo*9-1,-d,h,h,h,-lado*.47,tomFolha(a+3));
          }
        }
        if(id%2===0&&d<188){
          for(let j=0;j<4+nivel;j++){
            const x=43+j*6.4+3*sorte(a,j),h=10+sorte(a,j+8)*10;
            por(arbustos,cx+lado*x,cy+terreno(m,lado,x)*(1-.83*recuo)-recuo*9-h*.26,-d+v*3,h*1.3,h,h*.65,-lado*.73,tomFolha(a+j));
          }
        }
      }
    }
    xyz.needsUpdate=true;
    if(mudou){uv.needsUpdate=cor.needsUpdate=true;g.computeVertexNormals();}
  };
}

