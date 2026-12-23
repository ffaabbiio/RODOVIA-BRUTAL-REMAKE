import * as T from 'three';

// Camada 9 contém somente as superfícies móveis. A profundidade no canal B
// permite descartar vetores ocultos pela pista sem redesenhar o cenário.
export function vetores(renderer){
  const buffer=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const historico=new WeakMap();
  const anteriores=new T.Matrix4();
  const u={anterior:{value:new T.Matrix4()},ossos:{value:null}};
  const material=new T.ShaderMaterial({
    uniforms:u,
    vertexShader:`
    #include <common>
    #include <skinning_pars_vertex>
    uniform mat4 anterior;
    varying vec4 antes,agora;
    #ifdef USE_SKINNING
    uniform sampler2D ossos;
    mat4 osso(float i){
      int n=textureSize(ossos,0).x,j=int(i)*4;
      ivec2 p=ivec2(j%n,j/n);
      return mat4(texelFetch(ossos,p,0),texelFetch(ossos,p+ivec2(1,0),0),
        texelFetch(ossos,p+ivec2(2,0),0),texelFetch(ossos,p+ivec2(3,0),0));
    }
    #endif
    void main(){
      #include <skinbase_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 p=vec4(position,1.);
      #ifdef USE_SKINNING
      p=bindMatrixInverse*(osso(skinIndex.x)*skinWeight.x+osso(skinIndex.y)*skinWeight.y+
        osso(skinIndex.z)*skinWeight.z+osso(skinIndex.w)*skinWeight.w)*bindMatrix*p;
      #endif
      antes=anterior*p;
      agora=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
      gl_Position=agora;
    }`,
    fragmentShader:`varying vec4 antes,agora;
    void main(){gl_FragColor=vec4(clamp((agora.xy/agora.w-antes.xy/antes.w)*.5,-.15,.15),agora.w,1.);}`
  });
  let frame=0;
  material.onBeforeRender=(r,cena,cam,g,obj)=>{
    let h=historico.get(obj);
    const t=obj.skeleton?.boneTexture;
    if(!h){
      h={mat:new T.Matrix4(),frame:-1};
      if(t){
        const {data,width,height}=t.image;
        h.tex=new T.DataTexture(data.slice(),width,height,T.RGBAFormat,T.FloatType);
        h.tex.needsUpdate=true;
        t.addEventListener('dispose',()=>h.tex.dispose());
      }
      historico.set(obj,h);
    }
    const ok=h.frame===frame-1;
    u.anterior.value.multiplyMatrices(anteriores,ok?h.mat:obj.matrixWorld);
    u.ossos.value=ok?h.tex:t;
    material.uniformsNeedUpdate=true;
    h.mat.copy(obj.matrixWorld);h.frame=frame;
  };
  return {buffer,desenhar(cena,cam,prev,w,h){
    frame++;anteriores.copy(prev);
    buffer.setSize(Math.ceil(w*.75),Math.ceil(h*.75));
    const mask=cam.layers.mask,sombras=renderer.shadowMap.autoUpdate;
    cam.layers.set(9);cena.overrideMaterial=material;
    renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(buffer);renderer.render(cena,cam);
    renderer.shadowMap.autoUpdate=sombras;
    cam.layers.mask=mask;cena.overrideMaterial=null;
    cena.traverseVisible(o=>{
      if(!o.isSkinnedMesh)return;
      const item=historico.get(o);
      if(item?.tex&&item.frame===frame){
        item.tex.image.data.set(o.skeleton.boneTexture.image.data);
        item.tex.needsUpdate=true;
      }
    });
  }};
}
