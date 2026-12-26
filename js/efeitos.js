import * as T from 'three';
import { defensa, nivelDoSolo } from './defensa.js';

// Amostra a textura da roupa pelos pesos da pele, uma vez por geometria.
const paletas=new WeakMap();
export function coresDoPiloto(corpo){
  const m=corpo.getObjectByProperty('isSkinnedMesh',true);
  const imagem=m?.material.map?.image;
  if(!imagem)return ()=>null;
  if(!paletas.has(m.geometry)){
    const cores=[],n=64,canvas=document.createElement('canvas');
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(imagem,0,0,n,n);
    const pixels=ctx.getImageData(0,0,n,n).data;
    const {uv,skinIndex,skinWeight}=m.geometry.attributes;
    const pesos=[];
    for(let i=0;i<uv.count;i+=3){
      if(skinWeight.getX(i)<.45)continue;
      const j=skinIndex.getX(i);
      const k=4*((Math.floor(uv.getX(i)*n)&63)+n*(Math.floor(uv.getY(i)*n)&63));
      const c=cores[j]??=new T.Color(0);
      c.r+=pixels[k];c.g+=pixels[k+1];c.b+=pixels[k+2];
      pesos[j]=(pesos[j]||0)+1;
    }
    cores.forEach((c,j)=>c.multiplyScalar(1/(255*pesos[j])).convertSRGBToLinear());
    paletas.set(m.geometry,cores);
  }
  const cores=paletas.get(m.geometry);
  return osso=>cores[m.skeleton.bones.indexOf(osso)];
}

export function criarEfeitos(cena,maxAtivos){
  const aux=new T.Object3D(),hud=document.getElementById('respingos');
  const sorte=Math.random;
  function lote(geo,mat,n){
    const m=new T.InstancedMesh(geo,mat,n);
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false;
    m.visible=false;
    m.setColorAt(0,new T.Color());
    m.userData.aquecerGore=true;
    m.count=0;
    cena.add(m);
    return m;
  }
  const gotas=lote(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial(),120);
  const manchas=lote(new T.CircleGeometry(1,10),new T.MeshBasicMaterial({
    transparent:true,opacity:.83,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }),35);
  const membros=lote(new T.SphereGeometry(1,8,6),new T.MeshLambertMaterial(),9*maxAtivos);
  const cortes=lote(new T.SphereGeometry(1,7,4),new T.MeshBasicMaterial(),9*maxAtivos);
  const lotes=[gotas,manchas,membros,cortes];
  const sangue=new T.Color(0x8b0000),vermelho=new T.Color(0xb30000),oleo=new T.Color(0x090a0d);
  const voando=Array.from({length:120},()=>({vida:0}));
  const marcas=Array.from({length:35},()=>({vida:0}));
  let ig=0,im=0,ultimo=-Infinity;
  function respingar(q){
    const agora=performance.now();
    if(agora-ultimo<180 && !!hud.style.filter===q.corpo.robo)return;
    ultimo=agora;
    hud.style.filter=q.corpo.robo?'grayscale(1) brightness(.16)':'';
    hud.classList.remove('ativo');
    void hud.offsetWidth;
    hud.classList.add('ativo');
  }
  function emitir(q,p,n,forca){
    const {position:v,velocity:u}=p.b;
    if(v.z+q.avanco>9||v.z+q.avanco< -100)return;
    for(let i=0;i<n;i++){
      const g=voando[ig++%voando.length];
      g.cor=q.corpo.robo?oleo:(ig%2?sangue:vermelho);
      g.x=v.x;g.y=v.y;g.z=v.z+q.avanco;
      g.vx=u.x*.55+(sorte()-.5)*forca;
      g.vy=Math.max(0,u.y*.35)+sorte()*forca*.72;
      g.vz=u.z*.65-q.inercia+(sorte()-.5)*forca;
      g.r=.019+sorte()*.039;
      g.vida=1.35;
    }
  }
  function marcar(q,p){
    const v=p.b.position;
    if(Math.abs(v.x)>defensa-.27||v.z+q.avanco>9||v.z+q.avanco< -100)return;
    const m=marcas[im++%marcas.length];
    m.cor=q.corpo.robo?oleo:sangue;
    m.x=v.x;m.z=v.z+q.avanco;m.vida=8;
    m.r=(p.junta ? .17 : .32)*(.7+sorte()*.75);
    m.l=m.r*(1.2+sorte()*1.9);
  }
  function gravar(l){
    aux.updateMatrix();
    l.setMatrixAt(l.count++,aux.matrix);
  }
  function atualizar(dt,avanco,s,estrada,ativos){
    for(const l of lotes)l.count=0;
    for(const g of voando){
      if(g.vida<=0)continue;
      g.vida-=dt;g.x+=g.vx*dt;g.z+=avanco+g.vz*dt;
      g.vy-=22*dt;g.y+=g.vy*dt;
      if(g.y<0||g.z>9){g.vida=0;continue;}
      estrada.posicionar(aux,s,-g.z,g.x);
      aux.position.y+=g.y+nivelDoSolo(g.x);
      aux.scale.setScalar(g.r);
      gotas.setColorAt(gotas.count,g.cor);
      gravar(gotas);
    }
    for(const m of marcas){
      if(m.vida<=0)continue;
      m.vida-=dt;m.z+=avanco;
      if(m.z>9){m.vida=0;continue;}
      estrada.posicionar(aux,s,-m.z,m.x);
      aux.position.y+=.02;
      aux.rotation.x-=Math.PI/2;
      aux.scale.set(m.r,m.l,1);
      manchas.setColorAt(manchas.count,m.cor);
      gravar(manchas);
    }
    for(const q of ativos)for(const p of q.pecas){
      if(!p.solta)continue;
      const v=p.b.interpolatedPosition,z=v.z+q.avanco;
      if(!p.visual){
        const modelo=q.corpo.pecasPiloto?.get(p.osso);
        if(modelo?.visual){
          p.visual=modelo.visual;
          p.rotacao=p.offset.clone().multiply(modelo.inversa);
          cena.add(p.visual);
        }
      }
      if(p.visual)p.visual.visible=z<=9 && z>=-110;
      if(z>9||z< -110)continue;
      estrada.posicionar(aux,s,-z,v.x);
      aux.position.y+=v.y+nivelDoSolo(v.x);
      aux.quaternion.copy(p.b.interpolatedQuaternion);
      const h=p.b.shapes[0].halfExtents;
      if(p.visual){
        // O Cannon rastreia o centro da caixa. A malha gira pela junta.
        p.visual.position.copy(p.pivo).applyQuaternion(aux.quaternion).add(aux.position);
        p.visual.quaternion.copy(aux.quaternion).multiply(p.rotacao);
      }else{
        // Reserva enquanto o pacote do piloto ainda está em trânsito.
        aux.scale.set(h.x*1.13,h.y*1.13,h.z*1.13);
        membros.setColorAt(membros.count,p.cor);
        gravar(membros);
      }
      if(p.rompida){
        aux.translateY(p.pivo.y);
        aux.scale.set(h.x*.79,.035,h.z*.79);
        cortes.setColorAt(cortes.count,q.corpo.robo?oleo:vermelho);
        gravar(cortes);
      }
      if(q.tempo<p.ate && q.tempo>=p.proxima){
        emitir(q,p,2,2);
        p.proxima=q.tempo+.047;
      }
    }
    for(const l of lotes){
      l.visible=l.count>0;
      if(l.visible){
        l.instanceMatrix.needsUpdate=true;
        l.instanceColor.needsUpdate=true;
      }
    }

  }
  function limpar(){
    for(const l of lotes){l.visible=false;l.count=0;}
    for(const g of voando)g.vida=0;
    for(const m of marcas)m.vida=0;
    hud.classList.remove('ativo');
    ultimo=-Infinity;
  }
  return {emitir,marcar,respingar,atualizar,limpar};
}
