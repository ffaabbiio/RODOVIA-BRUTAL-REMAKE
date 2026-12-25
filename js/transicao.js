import * as T from 'three';
import {nivel} from './qualidade.js';

// Alcance apenas visual. Não influencia o trânsito nem os pontos de coleta.
const limites = [225, 300, 400, 510];
const faixas = [64, 82, 105, 135];
export const alcance = () => limites[nivel];
export const cobertura = d => 1 - T.MathUtils.smoothstep(d, alcance() - faixas[nivel], alcance());

// Ruído intercalado fixo em pixels. Uma única máscara para todas as partes
// do objeto, sem transparência, ordenação de polígonos ou ruído por quadro.
const mascara = `$&
  if (coberturaObjeto < 1.0) {
    float limiar = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))));
    if (limiar >= coberturaObjeto) discard;
  }
`;
const inicioShader = /void\s+main\s*\(\s*\)\s*\{/;

// Nas malhas contínuas, só a extremidade distante se mistura ao horizonte.
// A coordenada Z já está em metros relativos à moto, inclusive nas curvas.
export function suavizarBorda(mat, fim = {value: 548}) {
  const anterior = mat.onBeforeCompile, chave = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => chave + ':fim-terreno';
  mat.onBeforeCompile = function(shader, renderer) {
    anterior.call(this, shader, renderer);
    shader.uniforms.fimTerreno = fim;
    shader.vertexShader = 'uniform float fimTerreno; varying float coberturaObjeto;\n' +
      shader.vertexShader.replace(inicioShader,
        '$&\n coberturaObjeto = 1.0 - smoothstep(fimTerreno-46.0, fimTerreno, -position.z);');
    shader.fragmentShader = 'varying float coberturaObjeto;\n' +
      shader.fragmentShader.replace(inicioShader, mascara);
  };
}

function preparar(original, uniforme) {
  const mat = original.clone();
  if (original.defines) mat.defines = {...original.defines};
  if (original.isShaderMaterial) mat.uniforms = original.uniforms;
  const chave = original.customProgramCacheKey();
  const tipo = uniforme ? 'grupo' : 'lote';
  mat.customProgramCacheKey = () => chave + ':entrada-' + tipo;
  mat.onBeforeCompile = function(shader, renderer) {
    original.onBeforeCompile.call(this, shader, renderer);
    if (uniforme) {
      shader.uniforms.coberturaObjeto = uniforme;
      shader.fragmentShader = 'uniform float coberturaObjeto;\n' + shader.fragmentShader;
    } else {
      shader.vertexShader = 'attribute float entrada; varying float coberturaObjeto;\n' +
        shader.vertexShader.replace(inicioShader, '$&\n coberturaObjeto = entrada;');
      shader.fragmentShader = 'varying float coberturaObjeto;\n' + shader.fragmentShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace(inicioShader, mascara);
  };
  return mat;
}

export function aplicarDither(mesh) {
  const entrada = new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1);
  entrada.setUsage(T.DynamicDrawUsage);
  mesh.geometry.setAttribute('entrada', entrada);
  mesh.material = preparar(mesh.material, null);
  return entrada;
}

// Compartilha geometria e texturas entre cópias. Só o uniforme é independente
// por conjunto (ex.: fachada, estátua e carros da mesma loja).
export function prepararGrupo(raiz) {
  const entrada = {value: 1}, materiais = new Map();
  function obter(m) {
    if (!materiais.has(m)) materiais.set(m, preparar(m, entrada));
    return materiais.get(m);
  }
  raiz.traverse(o => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(obter) : obter(o.material);
  });
  return entrada;
}
