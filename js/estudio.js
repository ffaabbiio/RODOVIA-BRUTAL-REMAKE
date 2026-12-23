import * as T from 'three';
import {formas} from './formas.js';

export function montarEstudio(cena,spot){
  cena.background=new T.Color(0x080d17);
  cena.fog=new T.FogExp2(0x091223,.067);
  cena.environmentIntensity=1.1;
  spot.intensity=43;
  const aco=formas(),led=formas();
  for(const lado of [-1,1]){
    for(let i=0;i<9;i++){
      const z=1-i*1.26,x=lado*(3.65-i*.19);
      aco.caixa(0x172034,x,1.8,z,.19,4.3,.32,0,0,lado*.23);
      aco.caixa(0x3d4a5a,x-.11*lado,1.8,z+.1,.055,4.3,.17,0,0,lado*.23);
      led.caixa(i%4===0?0xffac42:0x93dfff,x-.13*lado,1.65,z+.18,.048,3.45,.035,0,0,lado*.23);
      aco.caixa(0x171d2a,0,3.65,z,7,.18,.24);
      led.caixa(0xe1f3ff,lado*1.37,3.55,z,1.73,.035,.13);
      led.caixa(0x85daff,x,-.207,z,.045,.015,1.18);
    }
    for(let i=0;i<18;i++)aco.caixa(0x242a35,lado*3.94,.18*i,-3,.12,.12,13);
    for(let i=0;i<3;i++)led.caixa(0x72acfd,lado*1.2,.27+i*.11,-8,2.38,.025,.08);
  }
  aco.caixa(0x161e2e,0,1,-9,14,7,.5);
  const piso=new T.Mesh(new T.PlaneGeometry(35,35),
    new T.MeshStandardMaterial({color:0x191e2a,roughness:.35,metalness:.36}));
  piso.rotation.x=-Math.PI/2;piso.position.y=-.221;piso.receiveShadow=true;
  cena.add(piso,aco.malha(new T.MeshStandardMaterial({vertexColors:true,metalness:.7,roughness:.37})),
    led.malha(new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3,3,3)})));
}
