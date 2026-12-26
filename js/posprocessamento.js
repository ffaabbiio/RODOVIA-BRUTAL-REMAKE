import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
import {nivel} from './qualidade.js';
import {vetores} from './movimento.js';

const vert=`varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`;
function tela(uniforms,fragmentShader){
  return new FullScreenQuad(new T.ShaderMaterial({uniforms,vertexShader:vert,
    fragmentShader,depthWrite:false,depthTest:false}));
}

export function pipeline(r){
  const hdr=r.extensions.has('EXT_color_buffer_float')||r.extensions.has('EXT_color_buffer_half_float');
  const tipo=hdr?T.HalfFloatType:T.UnsignedByteType;
  const alvo=(depthBuffer=false)=>new T.WebGLRenderTarget(1,1,{type:tipo,depthBuffer});
  const cena=alvo(true),brilho=alvo(),suave=alvo(),vetor=vetores(r);
  cena.depthTexture=new T.DepthTexture(1,1);
  let atual=alvo(),anterior=alvo(),smaa=null,ultimo=null,frame=0,dist=0,perfil=-1;
  const px=new T.Vector2(),tam=new T.Vector2(),vp=new T.Matrix4();
  const u={
    mapa:{value:cena.texture},zbuf:{value:cena.depthTexture},luz:{value:brilho.texture},
    historia:{value:null},vel:{value:null},finalTex:{value:null},
    passo:{value:px},inv:{value:new T.Matrix4()},prev:{value:new T.Matrix4()},
    proj:{value:vp},olho:{value:new T.Vector3()},delta:{value:0},foco:{value:0},
    astro:{value:new T.Vector3()},bruma:{value:new T.Color()},neblina:{value:0},agua:{value:0},
    metrosPista:{value:0},curvasPista:{value:1},alcanceLateral:{value:205},
    modo:{value:0},rapidez:{value:0},valido:{value:false},longe:{value:365}
  };
  const halo=tela(u,`varying vec2 p;uniform sampler2D mapa;uniform vec2 passo;
    void main(){
      vec3 c=vec3(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec3 a=texture2D(mapa,p+vec2(i,j)*passo*3.).rgb;
        c+=min(a,vec3(6.))*smoothstep(1.25,2.9,max(max(a.r,a.g),a.b));
      }
      gl_FragColor=vec4(c*.04,1.);
    }`);
  const efeitos=tela(u,`
    varying vec2 p;
    uniform sampler2D mapa,zbuf,luz,historia,vel;
    uniform vec2 passo;
    uniform mat4 inv,prev,proj;
    uniform vec3 olho;
    uniform vec3 astro,bruma;
    uniform float neblina,metrosPista,curvasPista,alcanceLateral;
    uniform float rapidez,foco,delta,longe,agua;
    uniform int modo;
    uniform bool valido;
    float profundidade(vec2 uv){
      return .1*longe/(longe-texture2D(zbuf,uv).x*(longe-.1));
    }
    void main(){
      float z=texture2D(zbuf,p).x,d=profundidade(p);
      vec4 w=inv*vec4(p*2.-1.,z*2.-1.,1.);
      vec3 pos=w.xyz/w.w;
      vec4 passado=prev*vec4(pos-vec3(0.,0.,d<570.?delta:0.),1.);
      vec2 v=p-(passado.xy/passado.w*.5+.5);
      vec3 obj=texture2D(vel,p).xyz;
      bool movel=modo>=2&&abs(obj.z-d)<.035*d&&obj.z>.1;
      if(movel)v=obj.xy;
      vec4 amostra=texture2D(mapa,p);
      vec3 c=amostra.rgb;
      float periferia=smoothstep(.09,.5,length(p-vec2(.5,.41)));
      vec2 blur=clamp(v,-.041,.041)*rapidez*(.08+.59*periferia);
      float bokeh=foco>0.?smoothstep(1.4,5.,abs(d-foco))*1.82:0.;
      float sombra=0.;
      vec3 soma=c,lo=c,hi=c;
      int taps=modo==3||foco>0.?8:4;
      for(int i=0;i<8;i++){
        if(i>=taps)break;
        float a=float(i)*2.4;
        vec2 e=vec2(cos(a),sin(a))*passo;
        float viz=profundidade(p+e*clamp(48./d,1.5,7.));
        float dif=d-viz;
        sombra+=smoothstep(.034,.18,dif)*(1.-smoothstep(.22,.94,dif));
        vec3 t=texture2D(mapa,p+e*(.65+bokeh)-blur*float(i+1)/float(taps)).rgb;
        soma+=t;lo=min(lo,t);hi=max(hi,t);
      }
      c=mix(c,soma/float(taps+1),clamp(.14+bokeh+length(blur/passo)*.18,.14,1.));
      c*=1.-sombra*(modo==1?.034:.055);
      // O alfa do asfalto acompanha as curvas e o relevo, inclusive em aclives.
      float pisoMolhado=1.-amostra.a;
      vec3 plano=cross(dFdx(pos),dFdy(pos));
      if(agua>.08 && pisoMolhado>.004 && d<28. && !movel &&
         (modo>=2 || pisoMolhado>.34) && plano.y>0.){
        vec3 normalPista=normalize(plano);
        vec3 refl=reflect(normalize(pos-olho),normalPista);
        for(int i=1;i<=14;i++){
          float t=float(i);
          vec4 q=proj*vec4(pos+refl*(.07*t*t),1.);
          vec2 uv=q.xy/q.w*.5+.5;
          if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
          float gap=q.w-profundidade(uv);
          if(gap>0.&&gap<.26+t*.12){
            float peso=pisoMolhado*(1.-smoothstep(17.,28.,d));
            peso*=pow(1.-clamp(dot(refl,normalPista),0.,1.),1.55);
            c=mix(c,min(texture2D(mapa,uv).rgb,vec3(3.)),peso);
            break;
          }
        }
      }
      if(foco==0.&&d<360.){
        float distZ=max(0.,-pos.z);
        float a1=metrosPista/83.-.85,a2=metrosPista/51.+2.9;
        float ond1=15.*(sin(a1+distZ/83.)-sin(a1)-distZ/83.*cos(a1));
        float ond2=6.*(sin(a2+distZ/51.)-sin(a2)-distZ/51.*cos(a2));
        float eixoX=curvasPista*(ond1+ond2);
        float foraPista=abs(pos.x-eixoX);
        float pesoLat=.34*smoothstep(9.2,12.6,foraPista)+.66*smoothstep(12.6,30.,foraPista);
        float nevoaLat=smoothstep(alcanceLateral*.34,alcanceLateral*.98,d)*exp(-max(0.,pos.y-4.5)*.018);
        float nevoaPista=neblina*smoothstep(21.,154.,d)*exp(-max(0.,pos.y)*.14)*.19*(1.-smoothstep(160.,235.,d))
          +.045*smoothstep(195.,315.,d);
        float fatorFog=clamp(max(pesoLat*nevoaLat*.86,nevoaPista),0.,.90);
        // Evita a mudança brusca de contraste no antigo corte a 360 m.
        c=mix(c,bruma,fatorFog*(1.-smoothstep(270.,360.,d)));
      }
      if(modo==3&&valido){
        vec2 uv=p-v;
        vec4 h=texture2D(historia,uv);
        if(all(greaterThan(uv,vec2(0.)))&&all(lessThan(uv,vec2(1.)))&&abs(h.a-passado.w)<.046*d)
          c=mix(c,clamp(h.rgb,lo,hi),movel?.29:.69);
      }
      if(astro.z>0.&&all(greaterThan(astro.xy,vec2(0.)))&&all(lessThan(astro.xy,vec2(1.)))){
        float visivel=smoothstep(190.,250.,profundidade(astro.xy));
        vec2 eixo=astro.xy-.5,raio=p-astro.xy;
        float brilho=exp(-23.*length(raio));
        float feixe=pow(abs(cos(6.*atan(raio.y,raio.x))),12.);
        float reflexo=exp(-110.*length(p-.5+eixo*.48));
        c+=vec3(1.,.59,.24)*visivel*astro.z*(.085*reflexo+(.13+.15*feixe)*brilho);
      }
      gl_FragColor=vec4(c,d);
    }`);
  const saida=tela(u,`
    varying vec2 p;uniform sampler2D finalTex,luz,zbuf;uniform vec2 passo;uniform int modo;
    uniform vec3 bruma;uniform float longe,foco;
    void main(){
      vec3 c=texture2D(finalTex,p).rgb;
      if(modo==0&&foco==0.){
        float d0=.1*longe/(longe-texture2D(zbuf,p).x*(longe-.1));
        if(d0<360.){
          float lat0=smoothstep(.15,.48,abs(p.x-.5))*smoothstep(65.,142.,d0)*.68;
          c=mix(c,bruma,lat0*(1.-smoothstep(270.,360.,d0)));
        }
      }
      vec3 viz=(texture2D(finalTex,p+vec2(passo.x,0.)).rgb+texture2D(finalTex,p-vec2(passo.x,0.)).rgb+
        texture2D(finalTex,p+vec2(0.,passo.y)).rgb+texture2D(finalTex,p-vec2(0.,passo.y)).rgb)*.25;
      c=max(vec3(0.),c+clamp((c-viz)*.18,-.025,.025));
      if(modo>0)c+=texture2D(luz,p).rgb*(modo==1?.065:.115);
      c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,1.075);
      c*=1.02-.21*dot(p-.5,p-.5);
      gl_FragColor=vec4(max(c,vec3(0.)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.;
    }`);
  // O alvo da cena só tem o nível 0. Evita derivadas indefinidas quando
  // pixels vizinhos encerram a busca de bordas em iterações diferentes.
  const fxaa=new FullScreenQuad(new T.ShaderMaterial({...FXAAShader,
    // Uma única saída de ApplyFXAA evita o aviso de retorno não inicializado no ANGLE.
    fragmentShader:FXAAShader.fragmentShader
      .replace('texture( tex2D, uv )','textureLod( tex2D, uv, 0.0 )')
      .replace(/if \( ShouldSkipPixel\( luminance \) \) \{\s*return Sample\( tex2D, uv \);\s*\}([\s\S]*?)return Sample\( tex2D, uv \);/,
        'if (!ShouldSkipPixel(luminance)) {$1} return Sample( tex2D, uv );'),
    uniforms:T.UniformsUtils.clone(FXAAShader.uniforms)}));
  function passar(quad,destino){r.setRenderTarget(destino);quad.render(r);}
  function desenhar(mundo,cam,metros=0,velocidade=0,foco=0){
    r.getDrawingBufferSize(tam);
    const w=tam.x,h=tam.y,n=hdr?nivel:0;
    if(perfil!==n||cena.width!==w||cena.height!==h){
      ultimo=null;perfil=n;
      cena.setSize(w,h);suave.setSize(w,h);
      atual.setSize(n?w:1,n?h:1);anterior.setSize(n===3?w:1,n===3?h:1);
      brilho.setSize(n?Math.ceil(w/4):1,n?Math.ceil(h/4):1);
      if(n<2)vetor.buffer.setSize(1,1);
      if(n===1||n===2){smaa??=new SMAAPass(w,h);smaa.setSize(w,h);}
      else if(smaa){smaa.dispose();smaa=null;}
    }
    px.set(1/w,1/h);
    r.toneMappingExposure=mundo.userData.exposicao||.88;
    const mat=cam.projectionMatrix.elements,ox=mat[8],oy=mat[9];
    if(n===3){
      mat[8]+=((frame%4)-1.5)*.41/w;mat[9]+=(((frame*3)%4)-1.5)*.41/h;frame++;
    }
    r.setRenderTarget(cena);r.render(mundo,cam);
    u.modo.value=n;
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    u.inv.value.copy(vp).invert();
    u.neblina.value=mundo.userData.neblina||0;
    u.metrosPista.value=metros;
    u.curvasPista.value=mundo.userData.curvas??1;
    u.alcanceLateral.value=mundo.userData.alcancePop??205;
    if(mundo.fog)u.bruma.value.copy(mundo.fog.color);
    u.agua.value=mundo.userData.agua||0;
    const sol=mundo.userData.astro,astro=u.astro.value;
    const intensidadeSol=(1-(mundo.userData.noite||0))*(1-(mundo.userData.nuvens||0));
    if(sol&&intensidadeSol>.01){
      astro.copy(sol).multiplyScalar(100).add(cam.position).applyMatrix4(vp);
      astro.z=astro.z<1?intensidadeSol:-1;
      astro.x=astro.x*.5+.5;astro.y=astro.y*.5+.5;
    }else astro.z=-1;
    u.olho.value.copy(cam.position);
    u.valido.value=ultimo===mundo&&Math.abs(metros-dist)<5;
    u.longe.value=cam.far;
    u.delta.value=u.valido.value?metros-dist:0;
    u.rapidez.value=u.valido.value?velocidade:0;
    u.foco.value=foco;
    if(!u.valido.value)u.prev.value.copy(vp);
    if(n>=2)vetor.desenhar(mundo,cam,u.prev.value,w,h);
    mat[8]=ox;mat[9]=oy;
    u.vel.value=n>=2?vetor.buffer.texture:null;
    if(n){
      passar(halo,brilho);
      u.historia.value=n===3?anterior.texture:null;
      passar(efeitos,atual);
      if(n===3){
        u.finalTex.value=atual.texture;
        const tmp=anterior;anterior=atual;atual=tmp;
      }else{
        smaa.render(r,suave,atual);u.finalTex.value=suave.texture;
      }
    }else{
      fxaa.material.uniforms.tDiffuse.value=cena.texture;
      fxaa.material.uniforms.resolution.value.copy(px);
      passar(fxaa,suave);u.finalTex.value=suave.texture;
    }
    passar(saida,null);
    u.prev.value.copy(vp);ultimo=mundo;dist=metros;
  }
  // Mesmo formato do passe da corrida, sem tocar na tela nem no histórico TAA.
  function aquecer(mundo,cam,alvo,comPilotos){
    const destino=r.getRenderTarget(),auto=r.shadowMap.autoUpdate;
    const mascara=cam.layers.mask,material=mundo.overrideMaterial;
    try{
      r.shadowMap.autoUpdate=false;
      r.setRenderTarget(alvo);
      r.render(mundo,cam);
      if(hdr&&nivel>=2){
        vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
        vetor.desenhar(mundo,cam,vp,32,32);
        // O histórico usa a textura de ossos anterior só no segundo quadro.
        if(comPilotos)vetor.desenhar(mundo,cam,vp,32,32);
      }
    }finally{
      mundo.overrideMaterial=material;
      cam.layers.mask=mascara;
      r.shadowMap.autoUpdate=auto;
      r.setRenderTarget(destino);
    }
  }
  return {desenhar,aquecer};
}
