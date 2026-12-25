import * as T from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { sombraDinamica } from './qualidade.js';

const tons=[
 [0xb6d4e5,0xfff3d8,0xd4eaff,0xffddb3,3.15,1.29,.94,.54],
 [0xf9c5a0,0xffcb8a,0xffede6,0xffb16e,3.28,1.22,1,.27],
 [0xeb9073,0xff9958,0xffddce,0xff8a45,2.85,1.05,1.02,.158],
 [0x263651,0xb6ccff,0xaac5ff,0x829cff,0.64,1.15,1.18,.216],
 [0x495673,0xc2d7ff,0xb4cdef,0x8a9fff,.92,1,1.24,.216]
].map(l=>l.map((v,i)=>i<4?new T.Color(v):v));

// Luz refletida pelo solo, luz difusa do céu e tom da névoa ao longe.
// A interpolação ocorre em espaço linear e usa as luzes compartilhadas da corrida.
const paletas={
  PR:[0xa99b8c,0xd4e7e3,0x98aba6],
  SC:[0x989e8c,0xd4e6f6,0xb1c4d0],
  MG:[0xb4a488,0xd7eaff,0xc2dcef],
  SP:[0xaba39a,0xeee9dc,0xc1bbae],
  RJ:[0xc2ac97,0xdceaff,0xe5cbbb],
  NY:[0xb8c4d0,0xdfe9f5,0xc7d2de]
};
for(const uf in paletas)paletas[uf]=paletas[uf].map(c=>new T.Color(c));
const soloBase=new T.Color(0xbba5f7);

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
  let envProcedural=null;
  try{
    const sala=new RoomEnvironment();
    envProcedural=pmrem.fromScene(sala,0.04);
    cena.environment=envProcedural.texture;
    cena.environmentIntensity=.55;
    sala.traverse(o=>{o.geometry?.dispose?.();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose?.());else o.material.dispose?.();}});
  }catch(e){console.warn('PMREM procedural indisponível',e);}
  const vale=new T.TextureLoader().load('./assets/texturas/vegetacao/vale-sc.webp');
  vale.colorSpace=T.SRGBColorSpace;
  const u={vale:{value:vale},dia:{value:null},tarde:{value:null},noite:{value:null},
    fase:{value:2},tempo:{value:0},rumo:{value:0},astro:{value:new T.Vector3()},
    ruidoSC:{value:texturaNuvens()},serra:{value:0},neblina:{value:0},smog:{value:0},nuvens:{value:0},
    pesoMG:{value:0},pesoPR:{value:0},pesoRJ:{value:0},pesoSP:{value:0},pesoNY:{value:0},
    bruma:{value:cena.fog.color}};
  const material=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 raio;
      void main(){raio=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
    fragmentShader:`varying vec3 raio;
    uniform sampler2D dia,tarde,noite,ruidoSC,vale;
    uniform vec3 astro,bruma;
    uniform float tempo,fase,rumo,nuvens,neblina,smog,serra,pesoMG,pesoPR,pesoRJ,pesoSP,pesoNY;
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
      // Nuvens procedurais suaves para MG e RJ (cumulus) e fechadas para PR/SP/NY
      if(pesoMG+pesoRJ+pesoPR+pesoSP+pesoNY>.001){
        vec2 q=d.xz/(.22+h)*.046+vec2(tempo*.0009,0.);
        float n1=texture2D(ruidoSC,q).r*.55+texture2D(ruidoSC,q*2.15).r*.28+texture2D(ruidoSC,q*4.4).r*.17;
        float cumulus=smoothstep(.46,.76,n1)*smoothstep(.03,.22,h)*(1.-lua);
        vec3 ceuMG=mix(vec3(.42,.68,.92),vec3(.98,.97,.95),cumulus*.82);
        vec3 ceuRJ=mix(vec3(.96,.57,.34),vec3(.19,.42,.7),smoothstep(.05,.52,h));
        ceuRJ=mix(ceuRJ,vec3(1.,.86,.69),cumulus*.68);
        vec3 ceuPR=mix(vec3(.46,.53,.57),vec3(.88,.9,.92),smoothstep(.25,.78,n1));
        vec3 ceuSP=mix(vec3(.38,.42,.47),vec3(.78,.81,.84),smoothstep(.22,.82,n1));
        vec3 ceuNY=mix(vec3(.56,.63,.71),vec3(.87,.90,.94),smoothstep(.24,.78,n1));
        c=mix(c,mix(bruma,ceuMG,smoothstep(.02,.25,h)),pesoMG*.72*(1.-lua));
        c=mix(c,mix(bruma,ceuRJ,smoothstep(.015,.22,h)),pesoRJ*.59*(1.-lua));
        c=mix(c,mix(bruma,ceuPR,smoothstep(.02,.2,h)),pesoPR*.68*(1.-lua));
        c=mix(c,mix(bruma,ceuSP,smoothstep(.02,.22,h)),pesoSP*.74*(1.-lua));
        c=mix(c,mix(bruma,ceuNY,smoothstep(.02,.24,h)),pesoNY*.76*(1.-lua));
      }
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
        // O sol difuso por trás das nuvens mantém o contraste das cristas.
        ceuFechado*=vec3(1.)+pesoPR*vec3(-.19,-.10,-.16)+pesoSP*vec3(.06,.01,-.09);
        ceuFechado+=vec3(.19,.19,.17)*max(0.,1.-r*1.4)*massa;
        ceuFechado*=mix(1.,.115,lua);
        ceuFechado=mix(ceuFechado,bruma,.32);
        c=mix(c,mix(bruma,ceuFechado,smoothstep(.025,.26-.105*serra,h)),nuvens);
      }
      // Dispersão de luz na direção do sol. O horizonte converge para a névoa da cena.
      c+=luz*(.11*pesoMG+.22*pesoRJ+.13*pesoSP)*(1.-.78*nuvens)
        *smoothstep(.0,.13,h)/(1.+9.*r*r);
      float bordaCeu=mix(.18+.48*smoothstep(.06,.42,abs(d.x)),.85,neblina);
      c=mix(c,bruma,(1.-smoothstep(.008,.095,h))*bordaCeu);
      // Mares de morros (MG), planalto (PR), montanhas costeiras (RJ) e skyline em paralaxe (SP)
      for(int i=0;i<3;i++){
        float k=float(i),x=ang*(4.+k)+k*11.;
        float pico=.074-.036*k+.038*sin(x)+.026*sin(x*2.41)+.009*sin(x*7.)+.003*sin(x*31.);
        float suaveMorro=max(0.,pico+pesoMG*(.018*sin(x*.7)+.01));
        vec3 corMont=mix(vec3(.025,.048,.074),vec3(.14,.28,.16),pesoMG*.65+pesoPR*.5);
        corMont=mix(corMont,vec3(.11,.24,.28),pesoRJ*.6);
        vec3 montanha=mix(bruma,corMont,(.27+k*.25)*(1.-.18*nuvens));
        float maskMont=(1.-serra)*(1.-pesoSP*.85)*(1.-pesoNY*.94)*(1.-smoothstep(suaveMorro,suaveMorro+.004,d.y));
        c=mix(c,montanha,maskMont);
      }
      if(pesoRJ>.001){
        // Faixa de oceano azul-turquesa no horizonte direito do RJ
        float ladoDir=smoothstep(.02,.28,d.x);
        float linhaMar=(1.-smoothstep(-.008,.006,d.y))*smoothstep(-.09,-.01,d.y);
        vec3 corMar=mix(vec3(.09,.44,.64),vec3(.2,.68,.8),clamp(.5+d.y*12.,0.,1.));
        c=mix(c,corMar,pesoRJ*ladoDir*linhaMar*.85);
      }
      if(pesoSP>.001){
        // Silhueta distante de arranha-céus em paralaxe para SP
        for(int i=0;i<2;i++){
          float k=float(i);
          float cell=floor(ang*(24.+k*14.)+k*7.3);
          float topo=.035+.075*hash(vec2(cell,3.7+k))*(1.-k*.35);
          float barra=step(.18,fract(ang*(24.+k*14.)+k*7.3));
          float mask=(1.-smoothstep(topo-.002,topo+.002,d.y))*barra*smoothstep(-.06,-.005,d.y);
          vec3 corTorre=mix(bruma,vec3(.25,.29,.34),.32+k*.26);
          c=mix(c,corTorre,pesoSP*mask*.88);
        }
      }
      if(pesoNY>.001){
        // Skyline de inverno de Manhattan em paralaxe com Empire State e Chrysler
        for(int i=0;i<2;i++){
          float k=float(i);
          float cell=floor(ang*(26.+k*16.)+k*4.7);
          float topo=.032+.082*hash(vec2(cell,9.1+k))*(1.-k*.3);
          float barra=step(.16,fract(ang*(26.+k*16.)+k*4.7));
          float mask=(1.-smoothstep(topo-.002,topo+.002,d.y))*barra*smoothstep(-.06,-.005,d.y);
          vec3 corTorre=mix(bruma,vec3(.31,.38,.46),.3+k*.25);
          c=mix(c,corTorre,pesoNY*mask*.88);
        }
        // Empire State Building (torre escalonada + luzes de Natal verde/vermelha)
        float dxE=abs(ang+.14);
        float empBase=step(dxE,.024)*(1.-smoothstep(.12,.124,d.y));
        float empMid=step(dxE,.014)*(1.-smoothstep(.155,.159,d.y));
        float empTop=step(dxE,.004)*(1.-smoothstep(.195,.198,d.y));
        float emp=max(max(empBase,empMid),empTop)*smoothstep(-.05,-.005,d.y);
        vec3 empCor=mix(bruma,vec3(.34,.39,.46),.58);
        empCor=mix(empCor,vec3(.95,.22,.18),step(.115,d.y)*step(d.y,.132)*.7);
        empCor=mix(empCor,vec3(.18,.88,.38),step(.132,d.y)*step(d.y,.158)*.75);
        c=mix(c,empCor,pesoNY*emp*.92);
        // Chrysler Building (coroa escalonada + agulha prateada)
        float dxC=abs(ang-.26);
        float chryBase=step(dxC,.02)*(1.-smoothstep(.095,.099,d.y));
        float chryArch=step(dxC,.012*(1.-smoothstep(.095,.15,d.y)))*(1.-smoothstep(.15,.154,d.y));
        float chrySpire=step(dxC,.0028)*(1.-smoothstep(.178,.181,d.y));
        float chry=max(max(chryBase,chryArch),chrySpire)*smoothstep(-.05,-.005,d.y);
        vec3 chryCor=mix(bruma,vec3(.42,.49,.56),.56);
        chryCor+=vec3(.16,.2,.24)*step(.1,d.y)*step(d.y,.155);
        c=mix(c,chryCor,pesoNY*chry*.9);
      }
      if(serra>.001){
        vec4 cristas=texture2D(vale,vec2(.5+ang*.36,clamp(.095+d.y*3.28,0.,1.)));
        vec3 valeNebuloso=mix(cristas.rgb,bruma,neblina*(.18+.6*(1.-smoothstep(.0,.13,d.y))));
        c=mix(c,valeNebuloso,cristas.a*serra*smoothstep(-.04,.038,d.y));
      }
      c=mix(c,mix(bruma,vec3(1.4,.51,.12),1.-smoothstep(.039,.047,r)),.38*smog);
      c=mix(c,bruma,neblina*.63*max(0.,fase-3.));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  });
  const ceu=new T.Mesh(new T.SphereGeometry(780,48,24),material);
  ceu.onBeforeRender=()=>{
    u.nuvens.value=cena.userData.nuvens||0;
    u.neblina.value=cena.userData.neblina||0;
  };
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
      if(envProcedural&&mapas[0]){envProcedural.dispose();envProcedural=null;}
    });
  }
  let ganho=1;
  const atmosfera=new T.Color(),destinoCor=new T.Color(),ambar=new T.Color(0xff822b);
  const solo=new T.Color(),difusa=new T.Color();
  let densidade=0,poluicao=0;
  function atualizar(nivel,dt,imediato=false,tema=null) {
    // No litoral, sol de fim de tarde ainda acima dos morros.
    const alvo=tema?.uf==='RJ'?.86:(tema?.ceu??nivel.numero-1);
    const fase=u.fase.value=imediato?alvo:T.MathUtils.damp(u.fase.value,alvo,1.15,dt);
    const i=Math.min(3,Math.floor(fase)),t=fase-i,a=tons[i],b=tons[i+1];
    cena.fog.color.lerpColors(a[0],b[0],t);
    cena.fog.density=T.MathUtils.lerp(niveis[i].nevoa,niveis[i+1].nevoa,t);
    const peso=imediato?1:1-Math.exp(-1.35*dt);
    const paleta=paletas[tema?.uf];
    const bruma=tema?destinoCor.setHex(tema.cor):cena.fog.color;
    if(paleta)bruma.lerp(paleta[2],.81);
    atmosfera.lerp(bruma,peso);
    densidade=T.MathUtils.lerp(densidade,tema?.nevoa??cena.fog.density,peso);
    poluicao=T.MathUtils.lerp(poluicao,tema?.uf==='SP'?1:0,peso);
    u.serra.value=T.MathUtils.lerp(u.serra.value,tema?.uf==='SC'?1:0,peso);
    u.pesoMG.value=T.MathUtils.lerp(u.pesoMG.value,tema?.uf==='MG'?1:0,peso);
    u.pesoPR.value=T.MathUtils.lerp(u.pesoPR.value,tema?.uf==='PR'?1:0,peso);
    u.pesoRJ.value=T.MathUtils.lerp(u.pesoRJ.value,tema?.uf==='RJ'?1:0,peso);
    u.pesoSP.value=T.MathUtils.lerp(u.pesoSP.value,tema?.uf==='SP'?1:0,peso);
    u.pesoNY.value=T.MathUtils.lerp(u.pesoNY.value,tema?.uf==='NY'?1:0,peso);
    u.smog.value=poluicao;
    cena.userData.densidadeBase=densidade;
    cena.userData.neblina=0;
    cena.fog.density=0;
    cena.fog.color.copy(atmosfera);
    sol.color.lerpColors(a[1],b[1],t).lerp(ambar,poluicao*.25);
    ambiente.color.lerpColors(a[2],b[2],t);
    solo.lerp(paleta?.[0]??soloBase,peso);
    difusa.lerp(paleta?.[1]??ambiente.color,peso);
    ambiente.groundColor.copy(solo);
    ambiente.color.lerp(difusa,.8);
    recorte.color.lerpColors(a[3],b[3],t);
    sol.intensity=T.MathUtils.lerp(a[4],b[4],t)*(1-.28*poluicao);
    ambiente.intensity=T.MathUtils.lerp(a[5],b[5],t);
    cena.userData.exposicao=T.MathUtils.clamp(T.MathUtils.lerp(a[6],b[6],t),0.88,1.12);
    const noite=T.MathUtils.smoothstep(fase,2,3);
    const destino=fase<.92?0:fase<2.52?1:2;
    if(imediato)ambienteAtual(destino);
    ganho=T.MathUtils.damp(ganho,destino!==indice&&mapas[destino]?0:1,6,dt);
    if(ganho<.04)ambienteAtual(destino);
    cena.environmentIntensity=indice>=0?ganho*(indice===0?.52:indice===1?.62:1):.55;
    ambiente.color.lerp(atmosfera,.16);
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
