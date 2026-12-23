import * as T from 'three';
import {nivel} from './qualidade.js';

const modos=['Dinâmico','Chuva','Céu limpo','Nublado'];
const gotas=[700,1500,2700,4200];
const ciclo=[2,3,1,3];
const tons=[new T.Color(0x97afbc),new T.Color(0x44576b)];
const reflexo=new T.Color();

// Partículas em coordenadas do mundo. Só o deslocamento do volume muda
// por quadro, inclusive na câmera lenta das quedas.
function precipitacao(cena){
  const g=new T.BufferGeometry(),dados=new Float32Array(gotas[3]*6);
  let seed=1987;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<dados.length;i+=6){
    dados[i]=dados[i+3]=rnd();dados[i+1]=dados[i+4]=rnd();dados[i+2]=dados[i+5]=rnd();
  }
  g.setAttribute('position',new T.BufferAttribute(dados,3));
  const u={tempo:{value:0},avanco:{value:0},vel:{value:0},chuva:{value:0},noite:{value:0}};
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:u,
    vertexShader:`uniform float tempo,avanco,vel,chuva;
      varying float alfa;
      void main(){
        float ponta=float(gl_VertexID%2);
        vec3 p=position*vec3(26.,12.,35.);
        float queda=13.+position.z*6.;
        p.x=mod(p.x+tempo*2.4,26.)-13.;
        p.y=mod(p.y-tempo*queda,12.);
        p.z=mod(p.z+avanco,35.)-26.;
        p+=vec3(2.4,-queda,vel)*ponta*.016;
        vec4 v=modelViewMatrix*vec4(p,1.);
        alfa=chuva*(.13+.36*position.y)*(.42+.58*ponta)
          *smoothstep(1.2,4.,-v.z)*(1.-smoothstep(15.,32.,-v.z))*smoothstep(.0,.32,p.y);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`varying float alfa;uniform float noite;
      void main(){gl_FragColor=vec4(mix(vec3(.71,.81,.91),vec3(.24,.32,.45),noite),alfa);}`
  });
  const chuva=new T.LineSegments(g,m);
  chuva.frustumCulled=false;chuva.visible=false;cena.add(chuva);
  return (dt,vel,intensidade,noite)=>{
    chuva.visible=intensidade>.012;
    if(!chuva.visible)return;
    u.tempo.value+=dt;u.avanco.value=(u.avanco.value+vel*dt)%35;
    u.vel.value=vel;u.chuva.value=intensidade;u.noite.value=noite;
    g.setDrawRange(0,2*Math.ceil(gotas[nivel]*Math.sqrt(intensidade)));
  };
}

function criarSpray(cena){
  const uniforme={tempo:{value:0},intensidade:{value:0},noite:{value:0}};
  const m=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:uniforme,
    vertexShader:`uniform float tempo;varying vec2 v;varying float fase;
      void main(){
        fase=fract(tempo*2.9+float(gl_InstanceID)*.618);
        vec4 p=instanceMatrix*vec4(0.,0.,0.,1.);
        p.xyz+=vec3(sin(35.*float(gl_InstanceID))*.32*fase,.05+fase*.38,fase*2.);
        vec4 view=modelViewMatrix*p;
        view.xy+=position.xy*vec2(.37+1.04*fase,.26+.82*fase);
        v=uv-.5;gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`uniform float intensidade,noite;varying vec2 v;varying float fase;
      void main(){
        float a=1.-smoothstep(.03,.5,length(v));
        gl_FragColor=vec4(mix(vec3(.64,.73,.8),vec3(.16,.2,.29),noite),a*intensidade*(1.-fase)*.26);
      }`
  });
  const lote=new T.InstancedMesh(new T.PlaneGeometry(),m,18*7);
  lote.visible=false;lote.frustumCulled=false;cena.add(lote);
  const matriz=new T.Matrix4();
  function emitir(moto){
    const p=moto.raiz.position;
    if(!moto.raiz.visible||moto.altura>.1||p.z< -29)return;
    matriz.makeTranslation(p.x,p.y,p.z+.86);
    for(let i=0;i<4+nivel;i++)lote.setMatrixAt(lote.count++,matriz);
  }
  return (dt,agua,noite,moto,rivais)=>{
    lote.visible=!!moto&&agua>.08;
    if(!lote.visible)return;
    uniforme.tempo.value+=dt;uniforme.noite.value=noite;
    uniforme.intensidade.value=agua*Math.min(1,moto.velocidade/47);
    lote.count=0;
    if(!moto.caindo)emitir(moto);
    for(const r of rivais.lista)if(!r.queda)emitir(r.moto);
    lote.instanceMatrix.needsUpdate=true;
  };
}

export function criarTempo(cena,sol,ambiente,recorte){
  const gotas=precipitacao(cena),spray=criarSpray(cena);
  const botao=document.getElementById('climaPausa');
  const chave='rodoviaBrutal.clima';
  let modo=0,etapa=0,restante=15,chuva=0,cobertura=0,agua=0;
  try{modo=Math.max(0,modos.indexOf(localStorage.getItem(chave)));}catch{}
  function legenda(){botao.textContent='CLIMA · '+modos[modo];}
  function trocar(){
    modo=(modo+1)%modos.length;
    if(!modo){etapa=1;restante=6;}
    legenda();
    try{localStorage.setItem(chave,modos[modo]);}catch{}
  }
  botao.onclick=trocar;legenda();
  function reiniciar(corrida){
    etapa=0;restante=15;
    chuva=corrida&&modo===1?1:0;
    cobertura=corrida&&(modo===1||modo===3)?1:0;
    agua=chuva;
    gotas(0,0,0,0);spray(0,0,0,null,null);
    cena.userData.nuvens=cobertura;cena.userData.agua=agua;
  }
  // O ciclo meteorológico é independente do nível e do sorteio do trânsito.
  function atualizar(dt,noite,parado=false){
    if(!modo&&!parado){
      restante-=dt;
      if(restante<=0){
        etapa=(etapa+1)%ciclo.length;
        restante=[26,11,23,14][etapa]+5*Math.sin(performance.now()*.00031);
      }
    }
    const alvo=modo||ciclo[etapa];
    const taxa=modo?1.6:.39;
    cobertura=T.MathUtils.damp(cobertura,alvo===2?0:1,taxa,dt);
    chuva=T.MathUtils.damp(chuva,alvo===1?1:0,taxa,dt);
    agua=T.MathUtils.damp(agua,chuva,chuva>agua?.42:.064,dt);
    cena.userData.nuvens=cobertura;cena.userData.agua=agua;
    reflexo.lerpColors(tons[0],tons[1],noite);
    cena.fog.color.lerp(reflexo,cobertura*.84);
    cena.fog.density+=.002*cobertura+.004*chuva;
    sol.intensity*=1-.81*cobertura;
    recorte.intensity=1.2-.38*cobertura;
    ambiente.intensity*=1+.38*cobertura-.22*chuva;
    ambiente.color.lerp(reflexo,.32*cobertura);
    cena.environmentIntensity*=1-.35*cobertura;
    cena.userData.exposicao*=1-.09*chuva;
  }
  function desenhar(dt,moto,rivais,noite,parado=false){
    gotas(dt,parado?0:moto.velocidade,chuva,noite);
    spray(dt,parado?0:agua,noite,moto,rivais);
  }
  return {reiniciar,atualizar,desenhar,trocar};
}
