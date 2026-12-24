import * as T from 'three';
import {nivel} from './qualidade.js';

function copa(){
  const c=document.createElement('canvas');c.width=c.height=512;
  const ctx=c.getContext('2d');
  let seed=24;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function galho(x,y,a,r){
    const X=x+Math.sin(a)*r,Y=y-Math.cos(a)*r;
    ctx.lineWidth=r*.1;ctx.strokeStyle='#433624';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
    if(r>27){
      for(let k=-1;k<=1;k++)galho(X,Y,a+k*(.31+rnd()*.73),r*(.57+rnd()*.2));
    }else for(let j=0;j<96;j++){
      ctx.fillStyle=['#273c1e','#496832','#799348','#a0af54'][j>>5];
      ctx.beginPath();ctx.ellipse(X+(rnd()-.5)*66,Y+(rnd()-.5)*59-j*.24,3+rnd()*5,2+rnd()*3,rnd()*3,0,6.29);ctx.fill();
    }
  }
  galho(254,512,0,132);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
export function criarEntorno(cena,margem){
  const escuro={value:0};
  function lote(g,m,n){
    const mesh=new T.InstancedMesh(g,m,n);
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    cena.add(mesh);return mesh;
  }
  const vidros=new T.MeshStandardMaterial({color:0x475669,metalness:.45,roughness:.35});
  vidros.onBeforeCompile=s=>{
    s.uniforms.escuro=escuro;
    s.fragmentShader='uniform float escuro;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`
       vec2 j=vUv*vec2(11.,24.);
       vec2 p=fract(j);
       float acesa=step(.55,fract(953.54*sin(dot(floor(j),vec2(41.5,79.14)))));
       if(p.x<.8&&p.y<.63){
          totalEmissiveRadiance+=vec3(1.,.64,.27)*acesa*escuro*1.9+vec3(.036,.06,.08)*(1.-escuro);
          diffuseColor.rgb*=.32;
       }
    `);
  };
  vidros.defines={USE_UV:''};
  const predios=lote(new T.BoxGeometry(),vidros,58);
  const arvores=lote(new T.PlaneGeometry(),new T.MeshLambertMaterial({map:copa(),alphaTest:.42,side:T.DoubleSide}),232);
  const mato=lote(new T.ConeGeometry(.12,1,4),new T.MeshLambertMaterial({color:0x7b8835}),1300);
  const halos=lote(new T.PlaneGeometry(4,4),new T.ShaderMaterial({
    uniforms:{escuro},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float escuro;void main(){
      gl_FragColor=vec4(1.,.68,.31,escuro*pow(max(0.,1.-length(p)*2.),4.));}`
  }),58);
  const cor=color=>new T.MeshLambertMaterial({color});
  const chaminés=lote(new T.CylinderGeometry(.37,.5,1,9),cor(0x994634),58);
  const balizas=lote(new T.BoxGeometry(),new T.MeshBasicMaterial({color:new T.Color(5,.12,.03)}),174);
  const todos=[chaminés,balizas,arvores,predios,mato,halos],o=new T.Object3D();
  function colocar(l,x,y,z,w,h,d,a=0){
    o.position.set(x,y,z);o.rotation.z=a;o.scale.set(w,h,d);o.updateMatrix();
    l.setMatrixAt(l.count++,o.matrix);
  }
  return (s,trechos,noite,abertura,uf)=>{
    escuro.value=noite;
    for(const m of todos)m.count=0;
    for(let i=0;i<trechos.length;i++){
      const {x,y,z}=trechos[i].position;
      if(z>10||z< -240)continue;
      const trecho=Math.round((s-z)/12);
      for(const l of [-1,1]){
        const r=Math.abs(Math.sin(trecho*127.1+l*67.3));
        if(uf==='SP'){
          const px=x+l*(17+5*r);
          if(trecho%3===0){
            const h=12+8*r;
            colocar(chaminés,px+l*3,y+h*.5,z+5,3,h,3);
            for(let k=0;k<3;k++)colocar(balizas,px+l*3,y+h-4*k,z+5,2.8,.32,2.8);
          }
        }
        if(uf==='SP'){
          const h=12+48*r,px=x+l*(31+12*r);
          colocar(predios,px,y+h*.5-2,z,11,h+5,11);
          colocar(balizas,px-l*5.54,y+h*.5,z-5,.14,h,.18);
        }else if((abertura&&l===-1&&Math.sin(trecho*.19+l)>.08)){
          const h=6+(abertura?19:38)*r;
          colocar(predios,x+l*(42+r*21),y+h*.5-5,z,8+r*12,h+8,10);
        }
        if(!trechos[i].visible||abertura)continue;
        if(noite>.01&&(i%12+(l===1?1:0))%3===0)
          colocar(halos,x+l*(margem-.9),y+7.28,z+.22,1,1,1);
        if(uf!=='MG')continue;
        const h=5+8*r;
        colocar(arvores,x+l*(19+r*6),y+h*.41,z,h,h,1);
        if(z< -72)continue;
        for(let k=0;k<3;k++){
          const a=1.6+Math.sin(k+trecho);
          colocar(arvores,x+l*(margem+2.4),y+a*.27,z+4*k-4,a*1.5,a,1);
        }
        for(let j=0;j<8+5*nivel;j++){
          const v=Math.sin(j*74+trecho*51);
          colocar(mato,x+l*(margem+1+v*.53),y+.11,z+5.9*Math.cos(j*32+trecho),1,.41+v*.18,1,v*.65);
        }
      }
    }
    for(const m of todos){m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;}
  };
}
