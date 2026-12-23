import * as T from 'three';

export let nivel=1;
export const nomes=['Baixo','Médio','Alto','Ultra','Automático'];
export function qualidade(render,redimensionar) {
  const gl=render.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
  const gpu=ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
  const ram=navigator.deviceMemory||6, cpu=navigator.hardwareConcurrency||4;
  const movel=matchMedia('(pointer: coarse)').matches;
  const automatico=ram<=2||cpu<4||/SwiftShader|llvmpipe/.test(gpu)?0:
    movel||ram<6||cpu<8?1:/RTX 40|RTX 50|RX 79/.test(gpu)?3:2;
  const chave='rodoviaBrutal.graficos';
  let escolha=4;
  try { escolha=nomes.indexOf(localStorage.getItem(chave));if(escolha<0) escolha=4; } catch {}
  const botoes=document.querySelectorAll('.graficos');
  function aplicar(n) {
    nivel=n;
    for(const ajustar of texturas)ajustar();
    render.shadowMap.enabled=n>0;
    render.shadowMap.type=T.PCFSoftShadowMap;
    for(const b of botoes) b.textContent='GRÁFICOS · '+nomes[escolha];
  }
  aplicar(escolha===4?automatico:escolha);
  for(const b of botoes) b.onclick=()=>{
    escolha=(escolha+1)%5;
    try {localStorage.setItem(chave,nomes[escolha]);} catch {}
    aplicar(escolha===4?automatico:escolha);
    redimensionar();
  };
  return {
    teto:()=>Math.min(devicePixelRatio,[1,1.35,1.75,2][nivel],
      Math.sqrt([840000,1500000,2400000,4100000][nivel]/(innerWidth*innerHeight))),
    reduzir(){if(escolha===4&&nivel>0){aplicar(nivel-1);redimensionar();}}
  };
}

export function sombraDinamica(luz,largura) {
  const s=luz.shadow;
  const n=Math.min(4096,[0,1024,2048,4096][nivel]);
  luz.castShadow=!!n;
  if(!n){s.map?.dispose();s.map=null;return;}
  if(s.mapSize.width===n)return;
  s.map?.dispose();s.map=null;
  s.mapSize.set(n,n);
  s.bias=-.00028;s.normalBias=.014;
  if(s.camera.isOrthographicCamera)Object.assign(s.camera,{
    left:-largura,right:largura,bottom:-largura,top:largura,near:.3,far:90
  });
  s.camera.updateProjectionMatrix();
}

// Mantém a imagem fonte para que elevar o perfil dispense um novo download.
const texturas=new Set();
export function ajustarMapa(t){
  const fonte=t.image;
  if(!fonte)return;
  function ajustar(){
    const limite=512<<nivel;
    if(fonte.width>limite){
      const c=document.createElement('canvas');
      c.width=limite;c.height=Math.round(fonte.height*limite/fonte.width);
      c.getContext('2d').drawImage(fonte,0,0,c.width,c.height);
      t.image=c;
    }else t.image=fonte;
    t.anisotropy=[2,4,8,16][nivel];
    t.needsUpdate=true;
  }
  ajustar();texturas.add(ajustar);
}
