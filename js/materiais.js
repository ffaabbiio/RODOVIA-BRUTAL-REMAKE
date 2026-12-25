import * as T from 'three';
import {nivel,ajustarMapa} from './qualidade.js';
import {PISTA} from './config.js';

// A divisão por cor é feita depois da leitura do atlas e das cores por vértice.
// Vários GLBs têm um único material para motor, tanque e assento.
const cache=new WeakMap();
export function acabamento(casco,rodas){
  casco.traverse(o=>{
    if(!o.isMesh)return;
    o.layers.enable(9);o.castShadow=o.receiveShadow=true;
    let eixo=o;
    while(eixo&&!rodas.includes(eixo)) eixo=eixo.parent;
    const base=o.material, chave=eixo?'roda':'casco';
    if(!cache.has(base))cache.set(base,{});
    const variacoes=cache.get(base);
    if(!variacoes[chave]){
      const m=new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(m,base);
      m.defines={STANDARD:"",PHYSICAL:""};
      m.clearcoat=.52;m.clearcoatRoughness=.2;
      m.envMapIntensity=1.18;
      m.customProgramCacheKey=()=>chave;
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <metalnessmap_fragment>',`
          #include <metalnessmap_fragment>
          vec3 c=diffuseColor.rgb;
          float brilho=max(max(c.r,c.g),c.b);
          float tinta=smoothstep(.045,.23,brilho-min(c.r,min(c.g,c.b)));
          float liga=smoothstep(.022,.19,brilho)*(1.-tinta);
          float pneu=${eixo?'1.':'0.'}*(1.-smoothstep(.02,.11,brilho));
          metalnessFactor=mix(.055,.86,liga);
          roughnessFactor=mix(.68,.28,max(tinta,liga))+.17*pneu;
          `).replace('#include <lights_physical_fragment>',`
          #include <lights_physical_fragment>
          material.clearcoat*=max(tinta,.22*liga);
          `);
      };
      variacoes[chave]=m;
    }
    o.material=variacoes[chave];
  });
}
export function tecido(o,mat){
  o.layers.enable(9);o.castShadow=o.receiveShadow=true;
  mat.metalness=0;mat.roughness=.84;
  mat.emissiveMap=mat.map;mat.emissive.setScalar(.065);
  mat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec3 a=diffuseColor.rgb;
      float pele=smoothstep(.026,.15,a.r-a.b)*smoothstep(.045,.24,a.g)*step(a.g,a.r);
      float escuro=1.-smoothstep(.012,.085,max(a.r,max(a.g,a.b)));
      roughnessFactor=.86-.24*pele-.13*escuro;
      float borda=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=pele*a*vec3(.22,.085,.04)*borda;

    `);
  };
}

// Campo de depressões contínuo ao longo dos dez trechos do asfalto.
// A textura pequena se repete sem saltos quando a pista é reciclada.
function relevoAsfalto(){
  let estado=13579;
  const dados=new Uint8Array(64*96);
  for(let i=0;i<dados.length;i++){
    estado=(Math.imul(estado,1664525)+1013904223)>>>0;
    dados[i]=estado>>>24;
  }
  const t=new T.DataTexture(dados,64,96,T.RedFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;
  t.needsUpdate=true;
  return t;
}

export function pavimento(m,faixas){
  const meiaPista=PISTA.faixas*PISTA.larguraFaixa/2;
  const largura=2*(meiaPista+PISTA.acostamento);
  ajustarMapa(faixas);
  const loader=new T.TextureLoader();
  function mapa(nome,srgb=false){
    const t=loader.load('./assets/texturas/asfalto/'+nome+'.jpg',ajustarMapa);
    if(srgb)t.colorSpace=T.SRGBColorSpace;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=[2,4,8,16][nivel];t.repeat.set(3,2.6);
    return t;
  }
  m.map=mapa('Diffuse',true);
  m.normalMap=mapa('nor_gl');m.normalScale.set(.52,.52);
  m.aoMap=m.roughnessMap=mapa('arm');m.aoMapIntensity=.45;
  m.roughness=.99;
  const agua=m.userData.agua={value:0};
  const relevo=relevoAsfalto();
  m.onBeforeCompile=s=>{
    s.uniforms.faixas={value:faixas};
    s.uniforms.agua=agua;
    s.uniforms.relevoPista={value:relevo};
    // Desalinhe as fissuras entre faixas mantendo cor, relevo e brilho juntos.
    // A sinalização continua nas coordenadas originais da rodovia.
    s.vertexShader='varying vec2 uvRodovia;\n'+s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      uvRodovia=vMapUv/vec2(3.,2.6);
      float atraso=.37*vMapUv.x;
      vMapUv.y+=atraso;
      vNormalMapUv.y+=atraso;
      vRoughnessMapUv.y+=atraso;
      vAoMapUv.y+=atraso;
    `);
    s.fragmentShader='varying vec2 uvRodovia;\n'+s.fragmentShader;
    s.fragmentShader='uniform float agua;uniform sampler2D faixas,relevoPista;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 pista=uvRodovia;
      vec4 marcas=texture2D(faixas,pista);
      // Um ciclo em dez trechos mantém as marcas alinhadas ao reciclar a malha.
      vec2 localPista=pista*vec2(.24,.1);
      float manchas=texture2D(relevoPista,localPista).r;
      float remendo=texture2D(map,pista*vec2(1.17,.8)+vec2(.4,.24)).r;
      float agregado=diffuseColor.r;
      float lateral=abs(pista.x-.5)*${largura.toFixed(4)};
      float acostamento=smoothstep(${(meiaPista-.1).toFixed(4)},${(meiaPista+.7).toFixed(4)},lateral);
      float eixoFaixa=abs(mod(lateral,${PISTA.larguraFaixa.toFixed(4)})-${(PISTA.larguraFaixa/2).toFixed(4)});
      // Faixas de rodagem polidas e poeira mineral na borda.
      float trilha=1.-smoothstep(.09,.55,abs(eixoFaixa-.84+.14*(manchas-.5)));
      trilha*=(1.-acostamento)*(.48+.52*manchas);
      diffuseColor.rgb*=vec3(.68,.69,.74)*(.74+min(.46,remendo*2.1)+.17*(manchas-.5)-.16*trilha);
      diffuseColor.rgb+=vec3(.057,.041,.024)*acostamento*(.3+manchas);
      float umidade=smoothstep(.08,.94,agua);
      float molhado=umidade*(.55+.45*smoothstep(.05,.15,remendo));
      float poca=0.;
      if(agua>.23){
        float fundo=.65*manchas
                   +.24*texture2D(relevoPista,localPista*3.).r
                   +.11*texture2D(relevoPista,localPista*9.).r;
        float nivelAgua=smoothstep(.23,.98,agua);
        float borda=.91-.275*nivelAgua;
        poca=smoothstep(borda-.028,borda+.033,fundo)*nivelAgua;
        poca*=smoothstep(.017,.069,min(pista.x,1.-pista.x));
      }
      diffuseColor.rgb*=1.-.52*molhado;
      // Conserva a granulação do asfalto sob a tinta e realça o desgaste nos poros.
      float desgaste=(1.-smoothstep(.012,.094,agregado))*(.11+.18*manchas);
      marcas.rgb*=.91+min(.18,agregado*.77)-.18*molhado;
      diffuseColor.rgb=mix(diffuseColor.rgb,marcas.rgb,marcas.a*(1.-desgaste));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.105+.18*remendo-.08*marcas.a-.095*trilha,.79,.99);
      roughnessFactor=mix(roughnessFactor,.56-.10*trilha,molhado);
      roughnessFactor=mix(roughnessFactor,.13,poca);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(mix(normal,nonPerturbedNormal,.96*poca));
    `).replace('#include <opaque_fragment>',`
      outgoingLight-=reflectedLight.directSpecular*(.68*umidade);
      #include <opaque_fragment>
      // O alvo intermediário é opaco. O alfa identifica só o piso molhado.
      gl_FragColor.a=1.-umidade*(.17+.64*poca);
    `);
  };
}
