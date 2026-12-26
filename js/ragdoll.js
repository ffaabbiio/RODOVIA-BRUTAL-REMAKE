import * as C from 'cannon-es';
import * as T from 'three';
import { defensa, alturaDefensa, nivelDoSolo } from './defensa.js';
import { criarEfeitos, coresDoPiloto } from './efeitos.js';
import { sombra } from './formas.js';

const V = T.Vector3, Q = T.Quaternion;
const Y = new V(0,1,0);
const vetor = v => new C.Vec3(v.x,v.y,v.z);
const giro = q => new C.Quaternion(q.x,q.y,q.z,q.w);

const MAX_ATIVOS = 3;

// O Cannon escolhe tangentes locais arbitrárias para medir a torção. Em GLBs
// espelhados elas podem apontar em sentidos opostos já no primeiro quadro.
// Usamos a mesma referência mundial nos dois lados da junta na pose de impacto.
class Junta extends C.ConeTwistConstraint {
  constructor(a,b,pivo,eixoA,eixoB,angulo,torcao) {
    const ponto=vetor(pivo);
    super(a,b,{
      pivotA:a.pointToLocalFrame(ponto), pivotB:b.pointToLocalFrame(ponto),
      axisA:a.vectorToLocalFrame(vetor(eixoA)), axisB:b.vectorToLocalFrame(vetor(eixoB)),
      angle:angulo, twistAngle:torcao, collideConnected:false
    });
    const normal=new V().crossVectors(eixoA,eixoB);
    if (normal.lengthSq()<1e-6) normal.crossVectors(eixoA,Math.abs(eixoA.y)<.9?Y:new V(1,0,0));
    const ref=vetor(normal.normalize());
    this.refA=a.vectorToLocalFrame(ref);
    this.refB=b.vectorToLocalFrame(ref);
  }
  update() {
    super.update();
    this.bodyA.vectorToWorldFrame(this.refA,this.twistEquation.axisA);
    this.bodyB.vectorToWorldFrame(this.refB,this.twistEquation.axisB);
  }
}

export function impactoDoEvento({tipo,velocidade,carro}){
  // Evita que o erro de ponto flutuante desloque um impacto no limite da faixa.
  const kmh=Math.round(Math.abs(velocidade-(carro?.velocidade??0))*3600000)/1000000;
  const categoria=(tipo==='raio'||tipo==='rajada'||tipo==='capivara')?tipo:carro?'carro':tipo==='trilho'?'guard-rail':'combate';
  // O golpe por si só nunca solta um membro.
  if(categoria==='combate')return {kmh,categoria,extremo:false,quantidade:0};
  const extremo=kmh>=120 && (kmh>260 || carro?.velocidade<0);
  let quantidade=0;
  if(extremo)quantidade=3+Math.floor(Math.random()*3);
  else if(kmh>=210)quantidade=3;
  else if(kmh>=160)quantidade=2;
  else if(kmh>=120 && (categoria!=='guard-rail'||Math.random()<.85))quantidade=1;
  return {kmh,categoria,extremo,quantidade};
}

export function criarRagdolls(cena) {
  const mundo=new C.World({gravity:new C.Vec3(0,-22,0)});
  mundo.solver.iterations=14;
  const ativos=new Set();
  const efeitos=criarEfeitos(cena,MAX_ATIVOS);
  let gore=true,pilotos=[];
  const origemJato=new V(),vizinho=new V();
  function sujarVizinhos(q){
    if(q.tempo<(q.proximoJato??0))return;
    q.proximoJato=q.tempo+.15;
    q.corpo.getWorldPosition(origemJato);
    for(const corpo of pilotos){
      if(corpo===q.corpo || !corpo.visible)continue;
      corpo.getWorldPosition(vizinho);
      const distancia=origemJato.distanceTo(vizinho);
      if(distancia>=3.5)continue;
      const dose=.28+.72*(1-distancia/3.5);
      const tipo=q.corpo.robo?'y':'x';
      corpo.residuos[tipo]=Math.min(1,corpo.residuos[tipo]+dose);
    }
  }
  function limparRoupas(){
    for(const corpo of pilotos)corpo.residuos.set(0,0);
  }
  const impulsoSolto=new C.Vec3(),corPadrao=new T.Color(0xa98471);
  function romper(q,p,kmh){
    if(p.solta||!gore)return;
    mundo.removeConstraint(p.junta);
    p.rompida=true;
    sujarVizinhos(q);
    p.escala=p.osso.scale.clone();
    p.osso.scale.setScalar(.0001);

    // Cotovelo ou joelho permanece articulado se o segmento inteiro saiu.
    for(const parte of q.pecas){
      if(parte!==p && parte.pai!==p)continue;
      parte.solta=true;
      if(!q.corpo.pecasPiloto?.get(parte.osso)?.visual){
        q.cor??=coresDoPiloto(q.corpo);
        parte.cor=q.cor(parte.osso)||corPadrao;
      }
    }
    p.ate=q.tempo+1;p.proxima=q.tempo+.04;
    const v=Math.min(kmh,450)/35;
    const lado=p.b.position.x<q.pecas[0].b.position.x?-1:1;
    impulsoSolto.set(lado*(.5+Math.random()),.55+Math.random()*.6,Math.random()*2-1);
    impulsoSolto.scale(v*p.b.mass,impulsoSolto);
    p.b.applyImpulse(impulsoSolto);
    p.b.angularVelocity.set(v*1.8*lado,v*(Math.random()*3-1.5),-lado*v*2);
    efeitos.emitir(q,p,Math.ceil(v*1.6),v);
    if(Math.abs(p.b.position.z+q.avanco)<8)efeitos.respingar(q);
  }
  function iniciarImpacto(q){
    const {kmh,extremo,quantidade,categoria}=q.impacto;
    const raiz=q.pecas[0];
    // O óleo do próprio acidente se soma ao sangue recebido de outros pilotos.
    if(q.corpo.robo){
      const manchas=q.corpo.residuos;
      manchas.y=Math.min(1,manchas.y+Math.min(.9,kmh/240));
    }
    if(categoria==='combate'){
      efeitos.emitir(q,raiz,5,3);
      return;
    }
    if(categoria==='carro' && (q.jogador||Math.abs(raiz.b.position.z)<8))efeitos.respingar(q);
    efeitos.emitir(q,raiz,kmh<120?5:Math.floor(Math.min(42,kmh/6)),Math.min(13,2+kmh/32));
    const opcoes=q.pecas.filter(p=>p.pai===raiz && p!==q.pecas[1]);
    if(extremo)romper(q,q.pecas[1],kmh);
    else if(kmh>=210)opcoes.push(q.pecas[1]);
    for(let i=extremo?1:0;i<quantidade;i++){
      romper(q,opcoes.splice(Math.floor(Math.random()*opcoes.length),1)[0],kmh);
    }
  }
  function restaurar(q,religar){
    for(const p of q.pecas){
      p.visual?.removeFromParent();
      p.visual=null;
      if(p.rompida)p.osso.scale.copy(p.escala);
      if(religar && p.junta){
        if(!p.rompida)mundo.removeConstraint(p.junta);
        mundo.addConstraint(p.junta);
        p.pai.b.pointToWorldFrame(p.junta.pivotA,a);
        p.b.vectorToWorldFrame(p.junta.pivotB,b);
        a.vsub(b,p.b.position);
        p.b.velocity.copy(p.pai.b.velocity);
        p.b.angularVelocity.copy(p.pai.b.angularVelocity);
        p.b.previousPosition.copy(p.b.position);
        p.b.interpolatedPosition.copy(p.b.position);
        p.b.aabbNeedsUpdate=true;
      }
      p.solta=p.rompida=false;p.pendente=0;
    }
  }
  function definirGore(valor){
    gore=valor;
    if(gore)return;
    efeitos.limpar();
    limparRoupas();
    for(const q of ativos)if(q.pecas.some(p=>p.rompida))restaurar(q,true);
  }
  const sombras=Array.from({length:MAX_ATIVOS},()=>sombra(1.75,2.1));
  const pele=new C.Material(), asfalto=new C.Material(), metal=new C.Material();
  mundo.addContactMaterial(new C.ContactMaterial(pele,asfalto,{friction:.54,restitution:.19}));
  mundo.addContactMaterial(new C.ContactMaterial(pele,metal,{friction:.24,restitution:.45}));
  const piso=new C.Body({mass:0,material:asfalto,shape:new C.Plane()});
  piso.quaternion.setFromEuler(-Math.PI/2,0,0);
  mundo.addBody(piso);
  for(const lado of [-1,1]){
    // O Cannon simula em coordenadas locais da pista. O topo é finito.
    mundo.addBody(new C.Body({mass:0,material:metal,
      shape:new C.Box(new C.Vec3(.13,alturaDefensa/2,512)),
      position:new C.Vec3(lado*defensa,alturaDefensa/2,0)}));
  }

  // Corrige a folga residual após impactos rápidos sem elevar o número
  // de iterações do solver. As juntas estão ordenadas da raiz às pontas.
  const a=new C.Vec3(), b=new C.Vec3();
  mundo.addEventListener('postStep',()=>{
    // O solver terminou de consumir as restrições deste subpasso.
    if(gore)for(const q of ativos)for(const p of q.pecas){
      if(p.pendente){
        romper(q,p,Math.max(q.impacto.kmh,p.pendente*3.6));
        p.pendente=0;
      }
    }
    for (const j of mundo.constraints) {
      j.bodyA.pointToWorldFrame(j.pivotA,a);
      j.bodyB.pointToWorldFrame(j.pivotB,b);
      a.vsub(b,a);
      j.bodyB.position.vadd(a,j.bodyB.position);
      j.bodyB.aabbNeedsUpdate=true;
    }
  });

  function caixaCarro(grupo){
    const carro=new C.Body({type:C.Body.KINEMATIC,material:metal,
      collisionFilterGroup:16,collisionFilterMask:grupo});
    carro.addShape(new C.Box(new C.Vec3(.99,.39,2.05)),new C.Vec3(0,.59,0));
    carro.addShape(new C.Box(new C.Vec3(.88,.29,1.26)),new C.Vec3(0,1.26,0));
    return carro;
  }
  // Duas caixas reutilizáveis por queda para os veículos que cruzam a
  // trajetória depois da ejeção, inclusive em quedas iniciadas por combate.
  const transito=new Map();
  for(let i=0;i<MAX_ATIVOS;i++){
    const grupo=2<<i;
    transito.set(grupo,[caixaCarro(grupo),caixaCarro(grupo)]);
  }
  // Redimensiona os dois volumes reutilizados quando muda a carroceria.
  function dimensionarCarro(b,o){
    const perfil=o?.modelo?.userData;
    const z=perfil?.z??2.05;
    if(b.meioComprimento===z)return;
    b.meioComprimento=z;
    const w=perfil?.w??.99,h=perfil?.h??1.55;
    const base=perfil?.h?h*.61:.98;
    for(let i=0;i<2;i++){
      const caixa=b.shapes[i],y=i?(h-base)/2:(base-.2)/2;
      caixa.halfExtents.set(i?w*.89:w,y,i&&!perfil?.h?1.26:z);
      b.shapeOffsets[i].y=(i?base:.2)+y;
      caixa.updateConvexPolyhedronRepresentation();
      caixa.updateBoundingSphereRadius();
    }
    b.updateBoundingRadius();
    b.aabbNeedsUpdate=true;
  }
  function aproximarCarros(q,s,estrada){
    const centro=q.pecas[0].b.position;
    let primeiro=null,segundo=null,d1=Infinity,d2=Infinity;
    for(const o of estrada.objetos){
      if(o.tipo!=='carro'||o===q.origem||o.atingido)continue;
      const dz=s-o.metros-q.avanco-centro.z;
      if(Math.abs(dz)>18)continue;
      const d=dz*dz+(o.x-centro.x)**2;
      if(d<d1){segundo=primeiro;d2=d1;primeiro=o;d1=d;}
      else if(d<d2){segundo=o;d2=d;}
    }
    for(let i=0;i<2;i++){
      const b=q.transito[i],o=i?segundo:primeiro;
      if(!o){if(b.world)mundo.removeBody(b);continue;}
      dimensionarCarro(b,o);
      b.position.set(o.x,0,s-o.metros-q.avanco);
      b.velocity.z=q.inercia-o.velocidade;
      b.aabbNeedsUpdate=true;
      if(!b.world)mundo.addBody(b);
    }
  }

  function remover(q) {
    if (!ativos.delete(q)) return;
    for (const p of q.pecas){
      if(p.junta&&!p.rompida)mundo.removeConstraint(p.junta);
      if(p.colisao)p.b.removeEventListener('collide',p.colisao);
      mundo.removeBody(p.b);
    }
    restaurar(q,false);
    if (q.carro) mundo.removeBody(q.carro);
    for(const b of q.transito)if(b.world)mundo.removeBody(b);
    q.pecas.length=q.juntas.length=0;
    q.carro=null;
    q.sombra.removeFromParent();
    q.corpo.visible=false;
    if (!ativos.size) mundo.accumulator=0;
  }

  function ativar(corpo,o,evento) {
    if (ativos.size===MAX_ATIVOS) {
      // O piloto local conserva a câmera. O rival mais antigo continua
      // contando o tempo de recuperação, sem custo físico ou de desenho.
      const rivais=[...ativos].filter(q=>!q.jogador);
      remover(rivais.find(q=>!q.credito) || rivais[0]);
    }
    let grupo=2;
    while ([...ativos].some(q=>q.grupo===grupo)) grupo*=2;
    cena.attach(corpo);
    corpo.updateWorldMatrix(true,true);
    const {lado,velocidade,carro,jogador,tipo}=evento;
    const frontal=!!carro;
    const lateral=tipo==='chute'?10.8:tipo==='arma'?9.8:tipo==='trilho'?8.6:6.5;
    const q={impacto:impactoDoEvento(evento),corpo,jogador,grupo,credito:evento.credito,pecas:[],juntas:[],foco:new V(),tempo:0,avanco:0,
      liberar:()=>remover(q)};
    q.sombra=sombras.find(s=>!s.parent);
    cena.add(q.sombra);
    // Os eixos longitudinais são locais a cada impacto. A filtragem isola
    // cada conjunto do próprio esqueleto e dos carros de outras quedas.
    const frente=frontal ? 9+velocidade*.31 : jogador ? velocidade*.26 : Math.min(velocidade,15);
    q.inercia=jogador ? 0 : Math.max(0,velocidade-frente);
    const impulso=new V(lado*(frontal?3.45:lateral),frontal?4.9+velocidade*.05:4.1,-frente);
    if(tipo==='raio'){impulso.y=11.8;impulso.x=lado*8.4;}
    if(evento.saida){
      const {alcance,vertical}=evento.saida;
      impulso.x=lado*Math.max(5.8,(alcance+.8)/.82);
      impulso.y=Math.max(impulso.y,vertical*.86);
    }
    const giroInicial=new V(frontal?-(5.9+velocidade*.027):-2.4,Math.random()*3-1.5,
      -lado*(frontal?1.4:4.4+Math.random()*2));
    // Retira o deslocamento da curva e do aclive uma vez na ejeção.
    // A sincronização o reaplica em função da posição atual sobre a pista.
    const origem=new V(evento.origemPista?.x ?? 0,evento.origemPista?.y ?? 0,0);
    const pos=osso=>osso.getWorldPosition(new V()).sub(origem);
    const quadril=pos(o.quadril);
    q.foco.copy(quadril).add(origem);
    q.offsetRaiz=corpo.position.clone().sub(q.foco);

    // A caixa é centrada no segmento. O pivô do osso fica na extremidade.
    // O offset angular conserva a orientação original de cada exportador.
    function peca(osso,fim,massa,largura,espessura,extra=0) {
      const inicio=pos(osso), eixo=fim.clone().sub(inicio);
      const comprimento=eixo.length();
      eixo.normalize();
      const centro=inicio.clone().lerp(fim,.5);
      const rot=new Q().setFromUnitVectors(Y,eixo);
      const inv=rot.clone().invert();
      const v=new V().crossVectors(giroInicial,centro.clone().sub(quadril)).add(impulso);
      const b=new C.Body({mass:massa,material:pele,
        shape:new C.Box(new C.Vec3(largura,(comprimento+extra)/2,espessura)),
        position:vetor(centro),quaternion:giro(rot),velocity:vetor(v),angularVelocity:vetor(giroInicial),
        linearDamping:.12,angularDamping:.32,collisionFilterGroup:grupo,collisionFilterMask:1|16});
      const p={osso,b,eixo,inicio,offset:inv.clone().multiply(osso.getWorldQuaternion(new Q())),
        pivo:inicio.clone().sub(centro).applyQuaternion(inv)};
      p.queda=q;b.segmento=p;
      mundo.addBody(b);
      q.pecas.push(p);
      return p;
    }
    function ligar(a,b,angulo,torcao,dobra=false) {
      // Joelhos e cotovelos partem com o cone centrado a meio caminho da extensão.
      const eixo=dobra ? a.eixo.clone().add(b.eixo).normalize() : b.eixo;
      b.pai=a;
      b.junta=new Junta(a.b,b.b,b.inicio,eixo,b.eixo,angulo,torcao);
      q.juntas.push(b.junta);
      b.colisao=e=>{
        if(!gore||b.solta||q.impacto.kmh<120||e.body.material!==metal)return;
        // Carros são cinemáticos e alinhados ao eixo Z da pista.
        // Ignore portas e teto. As defensas são corpos estáticos.
        if(e.body.type===C.Body.KINEMATIC && Math.abs(e.contact.ni.z)<.707)return;
        const intensidade=Math.abs(e.contact.getImpactVelocityAlongNormal());
        if(intensidade>14)b.pendente=intensidade;
      };
      b.b.addEventListener('collide',b.colisao);
    }

    // Dez corpos. Quadril e coluna formam um bloco, mantendo as rotações
    // relativas de Spine/Chest e das clavículas sob o controle do quadril.
    const tronco=peca(o.quadril,pos(o.pescoco || o.cabeca),27,.205,.145,.16);
    const topo=o.cabeca.children.find(f=>f.isBone && /top|end/i.test(f.name));
    const cabeca=pos(o.cabeca);
    const alto=topo ? pos(topo).sub(cabeca).normalize() : Y;
    ligar(tronco,peca(o.cabeca,cabeca.addScaledVector(alto,.305),5,.155,.16),.59,.55);
    for (const m of o.membros) {
      const braco=peca(m.braco,pos(m.antebraco),3,.075,.075);
      ligar(tronco,braco,1.55,1.12);
      ligar(braco,peca(m.antebraco,pos(m.mao),2,.066,.07,.11),1.18,.36,true);
      const coxa=peca(m.coxa,pos(m.canela),8,.108,.11);
      ligar(tronco,coxa,1.15,.65);
      ligar(coxa,peca(m.canela,pos(m.pe),4.5,.088,.092,.12),1.12,.29,true);
    }
    for (const j of q.juntas) mundo.addConstraint(j);
    if(frontal){
      q.origem=carro.origem;
      q.carro=caixaCarro(grupo);
      dimensionarCarro(q.carro,q.origem);
      q.carro.position.set(carro.x,0,carro.z);
      q.carro.velocity.z=-carro.velocidade+q.inercia;
      mundo.addBody(q.carro);
    }
    q.transito=transito.get(grupo);
    ativos.add(q);
    if(gore)iniciarImpacto(q);
    return q;
  }

  const rot=new Q(), inversa=new Q(), pista=new T.Object3D();
  function sincronizar(q,s,estrada) {
    const raiz=q.pecas[0], b=raiz.b;
    const foco=q.foco.copy(raiz.pivo).applyQuaternion(rot.copy(b.interpolatedQuaternion))
      .add(b.interpolatedPosition);
    // A cena recicla o asfalto sob a moto. A física usa metros desde o
    // impacto e só na exibição recebe a curva e o relevo da pista.
    estrada.posicionar(pista,s,-foco.z-q.avanco,0);
    pista.position.y+=nivelDoSolo(foco.x);
    foco.x+=pista.position.x;
    foco.y+=pista.position.y;
    foco.z=pista.position.z;
    q.corpo.position.copy(foco).add(q.offsetRaiz);
    q.sombra.visible=q.corpo.visible=foco.z<7 && foco.z>-110;
    if (!q.corpo.visible) return;
    q.sombra.position.set(foco.x,pista.position.y+.032,foco.z);
    q.sombra.rotation.x=pista.rotation.x-Math.PI/2;
    q.sombra.material.opacity=.8/(1+Math.max(0,foco.y-pista.position.y)*.6);
    // Ordem do pai para os filhos. Só a raiz translada, assim nenhum
    // erro residual do solver pode alongar os ossos da malha.
    for (const p of q.pecas) {
      if(p.solta)continue;
      p.osso.parent.getWorldQuaternion(inversa).invert();
      p.osso.quaternion.copy(inversa).multiply(rot.copy(p.b.interpolatedQuaternion))
        .multiply(p.offset).normalize();
      p.osso.matrixWorldNeedsUpdate=true;
    }
  }

  function atualizar(dt,avanco,s,estrada) {
    if (!ativos.size){
      if(gore)efeitos.atualizar(dt,avanco,s,estrada,ativos);
      return;
    }
    for (const q of ativos) {
      aproximarCarros(q,s-avanco,estrada);
      q.tempo+=dt;
      q.avanco+=avanco-q.inercia*dt;
      if (q.tempo>.55) {
        const antes=q.inercia;
        q.inercia*=Math.exp(-dt*5);
        if (q.carro) q.carro.velocity.z+=q.inercia-antes;
      }
      if (q.tempo>.78 && q.tempo-dt<=.78) {
        for (const p of q.pecas) p.b.linearDamping=.91;
      }
    }
    mundo.step(1/120,dt,5);
    // Os contatos persistentes também cobrem o arrasto sem novos eventos collide.
    if(gore)for(const c of mundo.contacts){
      const corpo=c.bi===piso?c.bj:c.bj===piso?c.bi:null;
      const p=corpo?.segmento;
      if(!p || (p.junta&&!p.solta))continue;
      const q=p.queda;
      if(q.tempo<(p.marcado||0))continue;
      efeitos.marcar(q,p);
      p.marcado=q.tempo+.095;
    }
    for (const q of ativos) {
      sincronizar(q,s,estrada);
      if (!q.jogador && q.foco.z>8 && q.tempo>.8) remover(q);
    }
    if(gore)efeitos.atualizar(dt,avanco,s,estrada,ativos);
  }
  function limpar() {
    efeitos.limpar();
    limparRoupas();
    for (const q of ativos) remover(q);
  }
  return {sombras,ativar,atualizar,limpar,definirGore,registrar(lista){pilotos=lista;},get ativos(){return ativos.size;}};
}
