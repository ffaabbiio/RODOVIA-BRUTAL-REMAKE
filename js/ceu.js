import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { sombraDinamica } from './qualidade.js';

const tons=[
 [0xb6d4e5,0xfff3d8,0xd4eaff,0xffddb3,3.15,1.29,.94,.54],
 [0xf9c5a0,0xffcb8a,0xffede6,0xffb16e,3.28,1.22,1,.27],
 [0xeb9073,0xff9958,0xffddce,0xff8a45,2.85,1.05,1.02,.158],
 [0x263651,0xb6ccff,0xaac5ff,0x829cff,0.64,1.15,1.18,.216],
 [0x495673,0xc2d7ff,0xb4cdef,0x8a9fff,.92,1,1.24,.216]
].map(l=>l.map((v,i)=>i<4?new T.Color(v):v));

// Ruído periódico calculado uma vez. As três escalas usam a mesma textura.
function texturaNuvens(){
  const dados=new Uint8Array(128*128);
  let seed=83;
  for(let i=0;i<dados.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    dados[i]=seed>>>24;
  }
  const mapa=new T.DataTexture(dados,128,128,T.RedFormat);
  mapa.wrapS=mapa.wrapT=T.RepeatWrapping;
  mapa.magFilter=mapa.minFilter=T.LinearFilter;
  mapa.needsUpdate=true;
  return mapa;
}
export function criarClima(cena,sol,ambiente,recorte,niveis,render) {
  const pmrem=new T.PMREMGenerator(render), loader=new RGBELoader();
  const mapas=[];
  const vale=new T.TextureLoader().load('./assets/texturas/vegetacao/vale-sc.webp');
  vale.colorSpace=T.SRGBColorSpace;
  const u={vale:{value:vale},dia:{value:null},tarde:{value:null},noite:{value:null},
    fase:{value:2},tempo:{value:0},rumo:{value:0},astro:{value:new T.Vector3()},
    ruidoSC:{value:texturaNuvens()},serra:{value:0},smog:{value:0},nuvens:{value:0},bruma:{value:cena.fog.color}};
  const material=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 raio;
      void main(){raio=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
    fragmentShader:`varying vec3 raio;
    uniform sampler2D dia,tarde,noite,ruidoSC,vale;
    uniform vec3 astro,bruma;
    uniform float tempo,fase,rumo,nuvens,smog,serra;
    float hash(vec2 p){return fract(sin(dot(p,vec2(43.75,59.14)))*43758.54);}
    void main(){
      vec3 d=normalize(raio);
      float ang=atan(d.x,-d.z)+rumo;
      float h=max(.014,d.y);
      vec2 p=vec2(.61+ang*.159+tempo*.00042,.5+asin(h)*.3183);
      float tardeMix=smoothstep(0.,2.,fase),lua=smoothstep(2.,3.,fase);
      vec3 c=mix(texture2D(dia,p).rgb*1.48,texture2D(tarde,p).rgb*vec3(1.14,.48,.29),tardeMix);
      c=mix(c,texture2D(noite,vec2(p.x,max(.585,p.y))).rgb*vec3(.14,.26,.6),lua);
      c=mix(bruma,c,smoothstep(-.03,.24,h));
      c*=mix(vec3(.61,.87,1.13),vec3(1.),max(tardeMix,lua));
      float r=length(d-astro);
      float ouro=tardeMix*(1.-lua);
      c=mix(c,c*vec3(1.42,.66,.37)*mix(vec3(1.),vec3(.22,.27,.64),smoothstep(.02,.49,h)),ouro);
      c+=vec3(1.,.31,.07)*ouro*pow(max(0.,1.-h*3.),3.);
      c*=1.-.29*lua;
      vec3 luz=mix(mix(vec3(1.,.87,.55),vec3(1.,.46,.13),tardeMix),vec3(.34,.56,1.),lua);
      c+=luz*(9.*(1.-smoothstep(.036,.039,r))+.004/(.001+r*r))*(1.-.8*max(0.,fase-3.));
      vec2 estrela=vec2(ang,d.y)*145.;
      c+=lua*step(.994,hash(floor(estrela)))*(1.-smoothstep(.01,.18,length(fract(estrela)-.5)));
      if(nuvens>.001){
        vec2 vento=vec2(tempo*.0016,0.);
        vec3 mapa=texture2D(dia,p+vento).rgb;
        float massa=smoothstep(.1,.68,dot(mapa,vec3(.33)));
        float camada=texture2D(dia,p*vec2(1.7,.65)+vec2(.12,.27)+vento*1.35).g;
        vec3 ceuFechado=mix(vec3(.19,.24,.31),vec3(.57,.63,.68),massa*.65+min(.35,camada*.6));
        if(serra>.001){
          vec2 q=d.xz/(.19+h)*.041+vento;
          float nuvem=texture2D(ruidoSC,q).r*.55+texture2D(ruidoSC,q*2.1).r*.28+texture2D(ruidoSC,q*4.6).r*.17;
          vec3 tempestuoso=mix(vec3(.095,.136,.18),vec3(.92,.98,1.),smoothstep(.21,.83,nuvem));
          ceuFechado=mix(ceuFechado,tempestuoso,serra);
        }
        ceuFechado*=mix(1.,.115,lua);
        ceuFechado=mix(ceuFechado,bruma,.32);
        c=mix(c,mix(bruma,ceuFechado,smoothstep(.025,.26-.105*serra,h)),nuvens);
      }
      for(int i=0;i<3;i++){
        float k=float(i),x=ang*(4.+k)+k*11.;
        float pico=.074-.036*k+.038*sin(x)+.026*sin(x*2.41)+.009*sin(x*7.)+.003*sin(x*31.);
        vec3 montanha=mix(bruma,vec3(.025,.048,.074),.38+k*.24);
        c=mix(c,montanha,(1.-serra)*(1.-smoothstep(pico,pico+.003,d.y)));
      }
      if(serra>.001){
        vec4 cristas=texture2D(vale,vec2(.5+ang*.36,clamp(.095+d.y*3.28,0.,1.)));
        vec3 valeNebuloso=mix(cristas.rgb,bruma,.18+.6*(1.-smoothstep(.0,.13,d.y)));
        c=mix(c,valeNebuloso,cristas.a*serra*smoothstep(-.04,.038,d.y));
      }
      c=mix(c,mix(bruma,vec3(1.4,.51,.12),1.-smoothstep(.039,.047,r)),.62*smog);
      c=mix(c,bruma,.63*max(0.,fase-3.));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const ceu=new T.Mesh(new T.SphereGeometry(310,48,24),material);
  ceu.onBeforeRender=()=>{u.nuvens.value=cena.userData.nuvens||0;};
  ceu.frustumCulled=false;ceu.renderOrder=100;
  cena.add(ceu,sol.target);
  sol.target.position.z=-10;
  const farol=new T.SpotLight(0xfff4db,0,37,.39,.61,1.56);
  cena.add(farol,farol.target);
  const arquivos=['kloofendal_48d_partly_cloudy_puresky','qwantani_dusk_2_puresky','dikhololo_night','studio_small_08'];
  let indice=-1;
  function ambienteAtual(i){
    if(!mapas[i])return;
    indice=i;cena.environment=mapas[i].texture;
  }
  async function carregar(i){
    try{
      const t=await loader.loadAsync('./assets/hdri/'+arquivos[i]+'.hdr');
      t.wrapS=T.RepeatWrapping;
      if(i<3){

        u[['dia','tarde','noite'][i]].value=t;
      }
      if(render.extensions.has('EXT_color_buffer_float')||render.extensions.has('EXT_color_buffer_half_float')){
        mapas[i]=pmrem.fromEquirectangular(t);
        if(i===1&&indice<0)ambienteAtual(i);
      }
      if(i===3)t.dispose();
    }catch(e){console.warn('Ambiente indisponível',e);}
  }
  const inicio=carregar(1);
  let estudio;
  function preparar(garagem){
    estudio=garagem;
    inicio.then(async()=>{
      await carregar(3);estudio.environment=mapas[3]?.texture||null;
      await carregar(0);await carregar(2);pmrem.dispose();
    });
  }
  let ganho=1;
  const atmosfera=new T.Color(),destinoCor=new T.Color(),ambar=new T.Color(0xff822b);
  let densidade=0,poluicao=0;
  function atualizar(nivel,dt,imediato=false,tema=null) {
    const alvo=tema?.ceu??nivel.numero-1;
    const fase=u.fase.value=imediato?alvo:T.MathUtils.damp(u.fase.value,alvo,1.15,dt);
    const i=Math.min(3,Math.floor(fase)),t=fase-i,a=tons[i],b=tons[i+1];
    cena.fog.color.lerpColors(a[0],b[0],t);
    cena.fog.density=T.MathUtils.lerp(niveis[i].nevoa,niveis[i+1].nevoa,t);
    const peso=imediato?1:1-Math.exp(-1.35*dt);
    atmosfera.lerp(tema?destinoCor.setHex(tema.cor):cena.fog.color,peso);
    densidade=T.MathUtils.lerp(densidade,tema?.nevoa??cena.fog.density,peso);
    poluicao=T.MathUtils.lerp(poluicao,tema?.uf==='SP'?1:0,peso);
    u.serra.value=T.MathUtils.lerp(u.serra.value,tema?.uf==='SC'?1:0,peso);
    u.smog.value=poluicao;
    cena.fog.density=densidade;
    cena.fog.color.copy(atmosfera);
    sol.color.lerpColors(a[1],b[1],t).lerp(ambar,poluicao*.85);
    ambiente.color.lerpColors(a[2],b[2],t);
    recorte.color.lerpColors(a[3],b[3],t);
    sol.intensity=T.MathUtils.lerp(a[4],b[4],t)*(1-.47*poluicao);
    ambiente.intensity=T.MathUtils.lerp(a[5],b[5],t);
    cena.userData.exposicao=T.MathUtils.lerp(a[6],b[6],t);
    const noite=T.MathUtils.smoothstep(fase,2,3);
    const destino=fase<.92?0:fase<2.52?1:2;
    if(imediato)ambienteAtual(destino);
    ganho=T.MathUtils.damp(ganho,destino!==indice&&mapas[destino]?0:1,6,dt);
    if(ganho<.04)ambienteAtual(destino);
    cena.environmentIntensity=ganho*(indice===0?.48:indice===1?.6:1);
    ambiente.color.lerp(atmosfera,.26);
    u.tempo.value+=dt;
    const direcao=u.astro.value.set(.46-u.rumo.value,T.MathUtils.lerp(a[7],b[7],t),-1).normalize();
    sol.position.copy(sol.target.position).addScaledVector(direcao,40);
    cena.userData.astro=direcao;
    cena.userData.noite=noite;
    return noite;
  }
  function acompanhar(moto,noite){
    const x=moto.raiz.position.x;
    farol.intensity=moto.caindo?0:noite*114;
    farol.position.set(x,.94+moto.altura,-.85);
    farol.target.position.set(x+moto.chassi.rotation.z*3,0,-12);
  }
  return {preparar,acompanhar,atualizar,
    redimensionar(){sombraDinamica(sol,18);},
    deslocar(x){u.rumo.value=T.MathUtils.damp(u.rumo.value,(x-.07)*3,5,1/60);}
  };
}
