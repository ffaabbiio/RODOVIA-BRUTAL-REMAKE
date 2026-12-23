import * as T from 'three';
import {CSM} from 'three/addons/csm/CSM.js';
import {nivel} from './qualidade.js';

// Habilita USE_CSM somente na corrida e restaura os callbacks de materiais compartilhados.
export function cascatas(cena,camera,sol){
  let csm,aspecto,fov;
  const originais=new Map();
  function incluir(m){
    if(originais.has(m)||!(m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial))return;
    const anterior=m.onBeforeCompile,key=m.customProgramCacheKey;
    originais.set(m,{anterior,key});
    csm.setupMaterial(m);
    const injetar=m.onBeforeCompile;
    m.onBeforeCompile=function(s,r){
      anterior.call(this,s,r);
      injetar.call(this,s,r);
    };
    m.customProgramCacheKey=()=>key.call(m)+'|'+anterior.toString()+'|cascatas';
    m.needsUpdate=true;
  }
  function desligar(){
    if(!csm)return;
    csm.remove();csm.dispose();
    for(const l of csm.lights)l.shadow.dispose();
    for(const [m,{anterior,key}] of originais){
      m.onBeforeCompile=anterior;m.customProgramCacheKey=key;m.needsUpdate=true;
    }
    originais.clear();csm=null;sol.visible=true;
  }
  function atualizar(){
    if(nivel!==3){desligar();return;}
    if(!csm){
      sol.visible=false;
      csm=new CSM({camera,parent:cena,cascades:2,maxFar:66,mode:'practical',
        shadowMapSize:2048,shadowBias:-.00018,lightMargin:45,lightFar:170});
      for(const l of csm.lights)l.shadow.normalBias=.017;
      csm.fade=true;aspecto=0;
      cena.traverse(o=>{
        if(!o.isMesh)return;
        if(Array.isArray(o.material))o.material.forEach(incluir);
        else incluir(o.material);
      });
    }
    if(aspecto!==camera.aspect||Math.abs(camera.fov-fov)>1){
      aspecto=camera.aspect;fov=camera.fov;csm.updateFrustums();
    }
    for(const l of csm.lights){l.color.copy(sol.color);l.intensity=sol.intensity;}
    csm.lightDirection.subVectors(sol.target.position,sol.position).normalize();
    camera.updateMatrixWorld();csm.update();
  }
  return {atualizar,desligar};
}
