import * as T from 'three';
import {nivel} from './qualidade.js';

export function criarRastro(cena){
  const pool=Array.from({length:48},()=>({vida:0}));
  const quad=new T.Object3D(),cor=new T.Color();
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;varying vec3 tinta;
      void main(){tinta=instanceColor;p=uv-.5;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;varying vec3 tinta;
      void main(){float a=max(0.,1.-length(p)*2.);
      gl_FragColor=vec4(tinta,a*a*.53);}`
  });
  const nuvens=new T.InstancedMesh(new T.PlaneGeometry(),m,pool.length);
  nuvens.setColorAt(0,new T.Color());
  nuvens.userData.aquecer=true;
  nuvens.frustumCulled=false;nuvens.visible=false;cena.add(nuvens);
  let cursor=0,relogio=0;
  return {
    limpar(){for(const p of pool)p.vida=0;nuvens.visible=false;},
    atualizar(dt,moto,pousou,noite){
      relogio-=dt;
      const arrasto=moto.derrapando||moto.caindo||moto.raspou;
      if(!moto.saidaLateral&&(pousou||relogio<=0)){
        relogio=(arrasto?.035:.12)/(1+nivel*.55);
        const n=pousou?6+nivel*4:1;
        for(let i=0;i<n;i++){
          const j=cursor++%pool.length,p=pool[j];
          p.x=moto.raiz.position.x+(arrasto||pousou?0:.21);
          p.y=moto.altura+(arrasto||pousou?.05:.38);p.z=.93;
          p.vx=Math.sin(2.4*j)*(pousou?3:.54);
          p.vz=2+moto.velocidade*(arrasto||pousou?.29:.13);
          p.vida=1;p.raio=pousou?.95:arrasto?.8:.29;
          p.cor=pousou?0xbd9769:0xaaaeb5;
        }
      }
      let count=0;
      for(const p of pool){
        if(p.vida<=0)continue;
        p.vida=Math.max(0,p.vida-dt*2.32);
        p.x+=p.vx*dt;p.z+=p.vz*dt;p.y+=dt*.79;
        quad.position.set(p.x,p.y,p.z);
        quad.scale.setScalar(p.raio*(1.3-p.vida)*Math.sqrt(p.vida));
        quad.updateMatrix();nuvens.setMatrixAt(count,quad.matrix);
        nuvens.setColorAt(count++,cor.setHex(p.cor).multiplyScalar(1-noite*.64));
      }
      nuvens.visible=count>0;nuvens.count=count;
      nuvens.instanceMatrix.needsUpdate=true;
      if(count)nuvens.instanceColor.needsUpdate=true;
    }
  };
}
