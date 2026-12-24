import {criarSerra} from './serraSC.js';
import * as T from 'three';
import {formas} from './formas.js';
import {nivel} from './qualidade.js';

const branco=0xeeeae0, madeira=0x603827, barro=0xa44929, verde=0x277045;
const fosco=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
const brilho=new T.MeshBasicMaterial({vertexColors:true});
function placa(texto,cor,fundo,w,h){
  const c=document.createElement('canvas');
  c.width=512;c.height=96;
  const g=c.getContext('2d');
  g.fillStyle=fundo;g.fillRect(0,0,512,96);
  g.fillStyle=cor;g.font='900 78px Arial';g.textAlign='center';
  g.fillText(texto,256,77,486);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
}
function havan(){
  const f=formas(),b=f.caixa,marfim=0xf6f5ec,sombra=0xb7b6b1;
  b(0x777779,0,-1.25,1,39,2.52,20);
  b(branco,0,4.65,-6,38,9.6,12);
  b(0x253444,0,2.65,.05,36,5.3,.22);
  for(let x=-18;x<=18;x+=1.5)b(sombra,x,2.6,.19,.09,5.2,.12);
  for(const y of [1.9,3.8,5.2])b(branco,0,y,.22,36,.18,.12);
  for(let j=-6;j<=6;j++){
    const x=3*j;
    b(sombra,x,7.25,.1,.42,4,.2);
    b(marfim,x,7.25,.24,.29,4,.12);
    if(!j)continue;
    const z=Math.abs(j)<=3?3.2:1;
    f.tubo(marfim,[x,0,z],[x,8.7,z],.39,.31,12);
    for(const y of [.32,8.36]){
      b(branco,x,y,z,1,.32,1);
      f.tubo(sombra,[x,y-.2,z],[x,y+.2,z],.48,.48);
    }
  }
  for(const [y,w,z,h,c] of [[8.7,38,1.8,.4,sombra],[9.2,39,2.1,.7,branco],[9.72,39.4,2.3,.3,marfim],[9,20,4.15,.85,branco],[9.6,20.6,4.4,.3,marfim]])
    b(c,0,y,z/2,w,h,z);
  const frontao=new T.Shape();
  frontao.moveTo(-10.3,9.7);frontao.lineTo(0,14);frontao.lineTo(10.3,9.7);
  f.incluir(new T.ShapeGeometry(frontao),branco,0,0,4.15);
  for(const s of [-1,1]){
    b(sombra,5.12*s,11.75,4.18,11.4,.33,.54,0,0,-s*.395);
    b(marfim,5.12*s,12,4.2,11.55,.24,.79,0,0,-s*.395);
  }
  b(0x6e747a,0,15.65,4,.09,4,.09);
  b(0x11833f,1.46,16.62,4,2.94,1.84,.05);
  b(0xffcd16,1.46,16.62,4.05,1.12,1.12,.04,0,0,.785);
  f.oval(0x173881,1.46,16.62,4.1,.41,.41,.05);
  // Pedestal de pedra escalonado e estátua com dobras no manto.
  const x=-13,z=6.4,cobre=0x499485,claro=0x6bb5a3;
  for(const [y,w,h,c] of [[.5,5.3,1,0x938574],[2.4,4.4,3,0xc0ab91],[4,4.9,.42,0xebdbc2],[5,3.93,1.75,0x726453],[6,4.47,.35,0xdac4aa],[6.6,3.85,.92,0xbca485],[7.16,4.3,.24,0xf0daba]])
    b(c,x,y,z,w,h,w);
  for(let k=-2;k<=2;k++)b(0xdac4aa,x+k*.84,5,z+2,.36,1.7,.36);
  f.tubo(cobre,[x,7.3,z],[x,13.8,z],1.54,.83,12);
  for(let j=0;j<12;j++){
    const a=j*.524;
    f.tubo(j%2?cobre:claro,[x+1.42*Math.sin(a),7.32,z+1.42*Math.cos(a)],[x+.74*Math.sin(a+.74),13.77,z+.74*Math.cos(a+.74)],.19,.13,6);
  }
  f.oval(cobre,x,13.55,z,1.1,.85,.86);
  f.oval(claro,x,14.72,z,.65,.88,.68);
  f.oval(cobre,x,15.17,z,.94,.22,.85);
  for(let j=-3;j<=3;j++)f.tubo(cobre,[x,15,z],[x+1.54*Math.sin(j*.48),15+1.55*Math.cos(j*.48),z],.2,.01,5);
  f.tubo(cobre,[x-.72,13.45,z],[x-1.47,15.17,z],.62,.38);
  f.tubo(claro,[x-1.47,15.17,z],[x-1.85,17.32,z],.36,.22);
  f.tubo(cobre,[x-1.85,17,z],[x-1.85,18.2,z],.19,.41);
  f.tubo(cobre,[x+.76,13.56,z],[x+1.32,12.24,z+.39],.55,.39);
  b(0x336b60,x+1.15,13,z+.78,.91,1.55,.3,0,0,-.32);
  // Relevos, frisos e vãos de sombra da fachada.
  for(const y of [8.56,8.84,9.48])b(0xb8b7ac,0,y,2.18,39,.095,.15);
  for(const y of [1.4,1.65,2.55,2.8,3.56])b(0x907b62,x,y,z+2.2,4.4,.048,.045);
  for(const l of [-1,1]){
    f.oval(0x22463f,x+l*.26,14.76,z+.58,.11,.048,.053);
    f.tubo(claro,[x+l*.31,14.16,z+.64],[x-l*.65,11.92,z+.84],.14,.22);
  }
  f.tubo(claro,[x,14.95,z+.56],[x,14.53,z+.75],.06,.108);
  const m=f.malha(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color:0xfff9eb}));
  const attr=m.geometry.attributes;
  const c=new T.Color();
  for(let i=0;i<attr.position.count;i++){
    const y=attr.position.getY(i),z=attr.position.getZ(i);
    const ao=z<1&&y<9?.58:y<.45?.55:1.18;
    c.fromBufferAttribute(attr.color,i).multiplyScalar(ao*(.86+.14*attr.normal.getZ(i)));
    attr.color.setXYZ(i,c.r,c.g,c.b);
  }
  const tela=document.createElement('canvas');
  tela.width=512;tela.height=208;
  const lapis=tela.getContext('2d');
  lapis.strokeStyle=lapis.fillStyle='#082458';lapis.lineWidth=8;
  lapis.beginPath();lapis.ellipse(256,47,61,40,0,0,Math.PI*2);lapis.stroke();
  lapis.textAlign='center';lapis.font='bold 93px Georgia';lapis.fillText('H',256,80);
  lapis.fillRect(28,94,456,6);lapis.fillRect(28,201,456,6);
  lapis.font='bold 128px Georgia';lapis.fillText('HAVAN',256,192,456);
  const map=new T.CanvasTexture(tela);map.colorSpace=T.SRGBColorSpace;
  const logo=new T.Mesh(new T.PlaneGeometry(8.7,3.21),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  logo.position.set(0,11.55,4.32);
  const fogo=formas();fogo.tubo(0xffac12,[x-1.85,18.16,z],[x-1.49,19.38,z],.43,.01,7);
  m.add(logo,fogo.malha(new T.MeshBasicMaterial({color:new T.Color(3.5,1.55,.07)})));return m;
}

function estacionamento(){
  const f=formas(),b=f.caixa;
  b(0x858785,0,-.5,0,25,1.1,12.3);
  for(const x of [-9,1,10]){
    for(let i=-6;i<=6;i+=3)b(branco,x,.08,i,5,.03,.09);
    for(let i=0;i<4;i++){
      if((i+x)%4===0)continue;
      const z=i*3-4.5,cor=[0xe0e1da,0x919494,0x992b26,0x9aabbb,0xf8f9f9][(i+x+10)%5];
      b(0x262729,x,.11,z,4.48,.06,2.03);
      // Seções fechadas. Vidros, teto e portas compartilham os mesmos contornos.
      const alto=i%2?.13:0;
      const perfis=[[-2.15,.76,.8],[-1.98,.88,.88],[-1.32,.929,.99],[-.56,.94,1.46+alto],
        [.68,.94,1.49+alto],[1.4,.92,1.05],[2.02,.86,.98],[2.14,.78,.88]];
      const pintura=[],vidro=[];
      let anterior;
      for(const [l,w,h] of perfis){
        const base=Math.min(h-.04,.955);
        const pontos=[[-.85,.32],[-1,.52],[-.98,base],[-.77,h-.038],[-.62,h],
          [.62,h],[.77,h-.038],[.98,base],[1,.52],[.85,.32]].map(([u,v])=>[l,v,w*u]);
        if(anterior){
          for(let k=0;k<10;k++){
            const j=(k+1)%10;
            const janela=(l===-.56||l===1.4)?k>=2&&k<=6:l===.68&&(k===2||k===6);
            const malha=janela?vidro:pintura;
            malha.push(...anterior[k],...pontos[k],...pontos[j],...anterior[k],...pontos[j],...anterior[j]);
          }
        }else for(let k=1;k<9;k++)pintura.push(...pontos[0],...pontos[k],...pontos[k+1]);
        anterior=pontos;
      }
      for(let k=1;k<9;k++)pintura.push(...anterior[0],...anterior[k+1],...anterior[k]);
      for(const pontos of [pintura,vidro]){
        const geo=new T.BufferGeometry();
        geo.setAttribute('position',new T.Float32BufferAttribute(pontos,3));
        geo.computeVertexNormals();
        f.incluir(geo,pontos===vidro?0x344453:cor,x,0,z);
      }
      b(0x17191a,x-2.16,.62,z,.04,.22,.76);
      b(0xeae5d1,x-2.19,.49,z,.02,.1,.38);
      b(0x263039,x-2.16,.38,z,.04,.066,1.24);
      for(const s of [-1,1]){
        b(0x1e2223,x+.12,1.18+alto*.5,z+s*.822,.072,.49+alto,.042,-s*.39);
        b(cor,x-.82,1.05,z+s*.97,.22,.108,.15);
        b(0xfff8df,x-2.16,.718,z+s*.54,.04,.103,.36);
        for(const j of [-1,1]){
          f.tubo(0x171a20,[x+1.37*j,.45,z+.93*s],[x+1.37*j,.45,z+.72*s],.37,.37,8);
          f.tubo(0x939494,[x+1.37*j,.45,z+.94*s],[x+1.37*j,.45,z+.93*s],.21,.21,8);
        }
      }
    }
  }
  b(0x555c66,-4,3.5,0,.12,7,.12);
  b(0xffbd1d,-4,.53,0,.53,1,.53);
  b(0x434950,-4,7,0,2.35,.16,.38);
  return f.malha(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x101010}));
}

export function criarEstados(cena,centro,alturaPista){
  const lotes=[],aux=new T.Object3D();
  function pool(m,n){
    const l=new T.InstancedMesh(m.geometry,m.material,n);
    l.frustumCulled=false;l.visible=false;l.instanceMatrix.setUsage(T.DynamicDrawUsage);
    lotes.push(l);cena.add(l);return l;
  }
  function por(l,x,y,z,w=1,h=1,d=1,ang=0){
    aux.position.set(x,y,z);aux.scale.set(w,h,d);aux.rotation.set(0,ang,0);
    aux.updateMatrix();l.setMatrixAt(l.count++,aux.matrix);
  }
  const f=formas();
  f.tubo(madeira,[0,0,0],[0,10,0],.32,.19,7);
  for(let j=0;j<8;j++){
    const a=j*2.4,x=3*Math.cos(a),z=3*Math.sin(a),y=8+j*.39;
    f.tubo(madeira,[0,y-2,0],[x,y,z],.13,.06,5);
    f.tubo(verde,[x*.8,y-.5,z*.8],[x,y+.44,z],.6,1.73,7);
  }
  const araucaria=pool(f.malha(fosco),44);
  const barranco=pool(new T.Mesh(new T.DodecahedronGeometry(),new T.MeshLambertMaterial({color:0x863d2b})),48);
  const cultivo=formas();
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)
    cultivo.tubo(i%2?0x8a9a26:0x75872f,[j,0,2*i-5],[j+.12,1.28,2*i-5],.55,.07,4);
  const milho=pool(cultivo.malha(fosco),44);
  const celeiro=formas();
  celeiro.tubo(0xadb7c1,[0,0,0],[0,9,0],3,3,12);
  celeiro.tubo(0x838995,[0,9,0],[0,11,0],3.2,.1,12);
  for(let y=1;y<9;y+=2)celeiro.tubo(0x636874,[0,y,0],[0,y+.12,0],3.06,3.06,12);
  const silo=pool(celeiro.malha(new T.MeshStandardMaterial({vertexColors:true,metalness:.52,roughness:.43})),30);
  const casas=formas();
  casas.caixa(branco,0,2,0,6,4,6);
  for(const i of [-1,1]){
    casas.caixa(barro,i*1.6,5,0,4,.29,6.7,0,0,-i*.58);
    casas.caixa(madeira,i*1.5,2,3.1,.22,4.9,.16,0,0,i*.58);
    casas.caixa(0x305581,i*1.4,2.6,3.13,1,1,.19);
    casas.caixa(madeira,0,2.1,i*3.11,6,.25,.18);
  }
  for(const x of [-2.85,0,2.85])casas.caixa(madeira,x,2,3.09,.17,4,.21);
  casas.caixa(madeira,0,1,3.11,1.14,2,.23);
  casas.caixa(madeira,0,4,3.14,6,.2,.16);
  casas.caixa(madeira,0,4.76,3.09,.17,1.57,.2);
  casas.caixa(branco,0,4.66,0,3.24,1.4,6);
  const casa=pool(casas.malha(fosco),32),loja=havan();cena.add(loja);
  const vagas=pool(estacionamento(),5);
  const serraSC=criarSerra(cena,centro,alturaPista,pool,por);
  const pasto=pool(new T.Mesh(new T.SphereGeometry(1,10,6),new T.MeshLambertMaterial({color:0x548731})),78);
  const cerca=formas();
  for(let k=-6;k<6;k+=3)cerca.caixa(madeira,0,.68,k,.17,1.46,.17);
  for(const y of [.56,1.15])cerca.caixa(0x966038,0,y,0,.12,.13,12.2);
  const madeiraMG=pool(cerca.malha(fosco),48);
  const igreja=formas();
  igreja.caixa(branco,0,2,0,5,5,8);
  igreja.caixa(branco,0,5,3,2.38,5,2.6);
  igreja.tubo(barro,[0,7.5,3],[0,9.3,3],1.9,0,4);
  igreja.caixa(madeira,0,9.7,3,.18,1.9,.18);
  igreja.caixa(madeira,0,10,3,1.22,.18,.18);
  igreja.caixa(madeira,0,1.38,4.1,1.48,2.76,.22);
  igreja.caixa(0x292330,0,6,4.34,.81,1.41,.1);
  for(const s of [-1,1])igreja.caixa(barro,1.36*s,4.97,0,3.32,.25,8.6,0,0,-s*.42);
  const capela=igreja.malha(fosco);cena.add(capela);
  const banca=formas();
  banca.caixa(madeira,0,.65,0,4,1.3,2);
  banca.caixa(0xda4329,0,2.7,0,4.6,.28,2.8,.12);
  for(const s of [-1,1])banca.caixa(madeira,1.8*s,1.9,0,.14,2,.14);
  const balcao=pool(banca.malha(fosco),10);
  const cartazes=['QUEIJO','DOCE DE LEITE','CAFÉ'].map(t=>pool(placa(t,'#531e09','#ffd87d',4.64,1),6));
  const ponte=formas();
  ponte.caixa(0x87888b,0,9.7,0,42,1.18,6);
  for(const s of [-1,1]){
    ponte.caixa(0x6f737a,12*s,4.5,0,2,9.5,4);
    ponte.caixa(0xbcc1c4,0,10.8,2.8*s,42,1,.29);
  }
  const viaduto=pool(ponte.malha(fosco),4);
  const outdoor=pool(placa('RODOVIA BRUTAL','#80f7ff','#281471',10,2.8),8);
  const suporte=pool(new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x565355})),8);
  const fumaca=pool(new T.Mesh(new T.IcosahedronGeometry(),new T.MeshBasicMaterial({color:0x303035,transparent:true,opacity:.52,depthWrite:false})),100);
  const morro=pool(new T.Mesh(new T.DodecahedronGeometry(),new T.MeshLambertMaterial({color:0x344838})),48);
  const favela=formas(),janelas=formas();
  for(let j=0;j<4;j++)for(let k=0;k<3;k++){
    const y=1.32+j*2.68,z=k*3.7-4,x=j*3.2;
    favela.caixa([0xbb5e3d,0x8c4633,0xcf8354,0xbda588][(j+3*k)%4],x,y,z,4,2.7,3.6);
    favela.caixa(0x736663,x,y+1.34,z,4.2,.18,3.7);
    janelas.caixa(0xffbf52,x-2.03,y,z,.08,.82,1.06);
    janelas.caixa(0xffce60,x+.7,y,z+1.83,.88,.84,.08);
  }
  const blocos=pool(favela.malha(fosco),40),luzes=pool(janelas.malha(brilho),40);
  const muro=pool(new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x787777})),48);
  const rio=new T.Group(),pr=new T.Group();
  cena.add(rio,pr);
  const fundo=formas();
  fundo.oval(0x333143,22,-4,-142,16,34,25);
  fundo.oval(0x3a3747,10,-5,-139,10,20,17);
  fundo.oval(0x343742,-24,-3,-132,24,24,19);
  fundo.tubo(branco,[-24,20,-132],[-24,29,-132],1.8,.87);
  fundo.caixa(branco,-24,28,-132,11,.96,1.5);
  fundo.oval(branco,-24,29.7,-132,.84,1,.91);
  const horizonte=fundo.malha(new T.MeshBasicMaterial({vertexColors:true,fog:false}));
  rio.add(horizonte);
  const heli=formas();
  heli.oval(0x232435,0,0,0,1.9,.92,.86);
  heli.tubo(0x292735,[1,0,0],[5,.49,0],.52,.15);
  heli.caixa(0x29303a,4.8,.87,0,.64,1.4,.15);
  const helicoptero=heli.malha(brilho),helice=new T.Mesh(new T.BoxGeometry(8,.09,.26),new T.MeshBasicMaterial({color:0x252530}));
  helice.position.y=1.14;helicoptero.add(helice);rio.add(helicoptero);
  const cone=new T.ConeGeometry(4,24,14,1,true).translate(0,-12,0);
  const farol=new T.Mesh(cone,new T.MeshBasicMaterial({color:0xfffdda,opacity:.16,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  helicoptero.add(farol);
  const tiro=new T.Mesh(new T.BoxGeometry(6,.119,.12),new T.MeshBasicMaterial({color:new T.Color(5,2,.21),fog:false}));
  rio.add(tiro);
  let disparo=0,sentido=1;
  const funil=formas();
  for(let i=0;i<11;i++){
    const x=j=>2*Math.sin(j*.44),r=j=>1+j*j*.095;
    funil.tubo(i%2?0x354845:0x405452,[x(i),3*i,0],[x(i+1),3*i+3,0],r(i),r(i+1),11);
  }
  const tornado=funil.malha(new T.MeshBasicMaterial({vertexColors:true,fog:false}));
  tornado.scale.set(.81,1.23,.81);
  tornado.position.set(-8,0,-101);pr.add(tornado);
  const po=pool(new T.Mesh(new T.DodecahedronGeometry(.33),new T.MeshBasicMaterial({color:0x887568})),42);
  const gelo=new T.BufferGeometry(),xyz=new Float32Array(540*3);
  for(let j=0;j<xyz.length;j++)xyz[j]=Math.random();
  gelo.setAttribute('position',new T.BufferAttribute(xyz,3));
  const granizo=new T.Points(gelo,new T.ShaderMaterial({
    uniforms:{t:{value:0}},depthWrite:false,transparent:true,
    vertexShader:`uniform float t;void main(){
      vec3 p=vec3(34.*fract(position.x+t*.24)-17.,17.*fract(position.y-t*1.6),3.-position.z*52.);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(38./max(-v.z,1.),1.,3.);
    }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.9,.96,1.,.83*(1.-smoothstep(.3,.5,length(gl_PointCoord-.5))));}`
  }));
  granizo.frustumCulled=false;cena.add(granizo);
  let tempo=0;
  return (uf,s,dt,trechos)=>{
    tempo+=dt;
    for(const l of lotes)l.count=0;
    loja.visible=capela.visible=false;
    pr.visible=uf==='PR';rio.visible=uf==='RJ';
    granizo.visible=uf==='SC'&&cena.userData.granizo;
    granizo.material.uniforms.t.value=tempo;
    gelo.setDrawRange(0,84+54*nivel);
    serraSC(uf==='SC',s);
    if(pr.visible){
      tornado.rotation.y=tempo*3;
      for(let i=0;i<42;i++){
        const a=i*2.4+tempo*2,r=3+i%6;
        por(po,-8+Math.cos(a)*r,1+(i%5)*.56+Math.sin(a),-101+Math.sin(a)*r);
      }
    }
    if(rio.visible){
      helicoptero.visible=!cena.userData.heliAtivo;
      helicoptero.position.set(13*Math.sin(tempo*.45),16+Math.cos(tempo),-78);
      helice.rotation.y=tempo*33;farol.rotation.z=.62*Math.sin(tempo*1.8);
      disparo-=dt;
      if(disparo<0){disparo=1+Math.random()*3;sentido=Math.random()<.5?1:-1;tiro.rotation.z=(Math.random()-.5)*.24;}
      tiro.visible=helicoptero.visible&&disparo<.35;
      tiro.position.x=sentido*(disparo/.35-.5)*42;
      tiro.position.set(tiro.position.x,16+tiro.position.x*tiro.rotation.z,-103);
    }
    for(const trecho of trechos){
      const {x,y,z}=trecho.position;
      if(!uf||z>10||z< -182)continue;
      const i=Math.round((s-z)/12);
      if((uf==='SP'||uf==='RJ')&&i%16===7)por(viaduto,x,y,z);
      for(const lado of [-1,1]){
        const r=Math.abs(Math.sin(i*17+lado)),p=x+lado*14;
        if(uf==='PR'){
          por(barranco,x+lado*22,y-3,z,11,5+r*3,12);
          if((i+(lado>0?1:0))%2===0)por(araucaria,p,y,z,1,.82+r*.55,1,i);
          if(z> -66)por(milho,x+lado*11,y,z,1,1,1,lado<0?Math.PI:0);
          if(i%5===1)for(let j=0;j<2;j++)por(silo,x+lado*(19+j*7),y+2,z);
        }else if(uf==='SC'){
          // Distância em trechos até a fachada mais próxima, positiva na aproximação.
          const pos=((i-4+32)%22)-10;
          if(lado===1&&pos===0){
            loja.visible=true;loja.position.set(x+34,y-.3,z);loja.rotation.y=-.58;
          }
          if(lado===1&&pos>=-4&&pos<=-2)por(vagas,x+26,y,z);
          if(i%11===7&&lado<0)por(casa,x-30,y+6,z,1,.95,1,.42);
        }else if(uf==='MG'){
          por(madeiraMG,x+lado*10,y,z);
          por(pasto,x+lado*31,y-5,z,21,11+r*5,15);
          por(pasto,x+lado*63,y-7,z,29,18+r*15,26);
          if(i%19===5&&lado<0){
            capela.visible=true;capela.position.set(x-31,y+6+r*5,z);capela.rotation.y=.6;
          }
          if(i%5===2&&lado===(i%2?1:-1)){
            por(balcao,p,y,z,1,1,1,-lado*.5);
            por(cartazes[Math.abs(i)%3],p-lado*.74,y+2.38,z+1.41,1,1,1,-lado*.5);
          }
        }else if(uf==='SP'){
          if(i%6===1&&lado>0){
            por(suporte,x+17.24,y+2.9,z-.3,.44,6.6,.46);
            por(outdoor,x+17,y+6,z,1,1,1,-.64);
          }
          if(i%3===0)for(let j=0;j<5;j++){
            const t=(tempo*1.6+j)%5;
            por(fumaca,x+lado*(20+5*r+t*.9),y+12+8*r+t*1.65,z+5,1+t*.48,1+t*.55,1+t*.48);
          }
        }else if(uf==='RJ'){
          por(muro,x+lado*9.9,y+.5,z,.36,1.2,12.4);
          if(z< -82)continue;
          por(morro,x+lado*32,y-4,z,12,16+r*7,13);
          por(blocos,x+lado*16,y,z,1,1,1,lado>0?0:Math.PI);
          por(luzes,x+lado*16,y,z,1,1,1,lado>0?0:Math.PI);
        }
      }
    }
    for(const l of lotes){l.visible=l.count>0;if(l.visible)l.instanceMatrix.needsUpdate=true;}
  };
}

