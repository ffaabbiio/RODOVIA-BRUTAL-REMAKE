import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

let carga;
async function preparar(){
  const {scene}=await new GLTFLoader().loadAsync(new URL('../assets/veiculos/md500.glb',import.meta.url).href);
  scene.updateMatrixWorld(true);
  const partes=[];
  scene.traverse(m=>{
    if(!m.isMesh)return;
    const g=m.geometry.clone().applyMatrix4(m.matrixWorld).translate(0,-1.45,0);
    const p=new T.Vector3().setFromMatrixPosition(m.matrixWorld);
    p.y-=1.45;
    const tipo=/top_rotor/i.test(m.name)?'principal':/tail_rotor/i.test(m.name)?'cauda':'corpo';
    if(tipo!=='corpo')g.translate(-p.x,-p.y,-p.z);
    partes.push({tipo,g,p,material:m.material});
  });
  if(!['principal','cauda'].every(t=>partes.some(a=>a.tipo===t)))throw Error('Rotores ausentes');
  return partes;
}

// As duas aparições compartilham malhas e texturas, com eixos de giro independentes.
export function instalarMD500(heli,principal,cauda,led){
  carga??=preparar();
  carga.then(partes=>{
    heli.geometry.setDrawRange(0,0);
    heli.name='MD-500';
    for(const {tipo,g,p,material} of partes){
      if(tipo==='corpo'){heli.add(new T.Mesh(g,material));continue;}
      const rotor=tipo==='principal'?principal:cauda;
      rotor.geometry.dispose();
      rotor.geometry=g;
      rotor.material=material;
      rotor.position.copy(p);
    }
    if(led)led.position.set(0,1.48,-4.98);
    else heli.rotation.y=-Math.PI/2;
  }).catch(e=>console.warn('Helicóptero reserva ativo',e));
}
