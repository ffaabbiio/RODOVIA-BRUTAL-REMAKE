# Motos preparadas para Three.js

Os 19 GLBs usam metros, Y para cima, frente em −Z e direita do piloto em +X. A origem fica no chão, no meio da distância entre os eixos. As cores de Encaixes.png são marcadores de inspeção e não aparecem no jogo.

Cada modelo tem um grupo com oito filhos. Use getObjectByName no modelo individual.

| Nome | Função |
| --- | --- |
| Chassi | Geometria fixa, incluindo guidão e garfo |
| RodaDianteira, RodaTraseira | Pivôs no eixo X local. O raio em metros está em userData.raio |
| Banco | Superfície do assento. Aplique o deslocamento do quadril na pose do piloto |
| ManoplaEsquerda, ManoplaDireita | Alvos de contato das mãos |
| PedaleiraEsquerda, PedaleiraDireita | Alvos dos pés. Na Vespa, js/moto.js reposiciona os marcadores da plataforma sobre os dois pedais ao carregar o modelo |

Para girar cada roda, use `roda.rotation.x -= avancoEmMetros / roda.userData.raio`. Incline o grupo inteiro para acompanhar o piloto nas curvas.

Os pontos são referências de contato. Converta as posições para o espaço do banco antes de usar os alvos com o esqueleto. Os centros de pulsos e tornozelos precisam dos deslocamentos adequados às proporções do piloto.

As rodas da ossada e partes de seus suportes foram reconstruídas devido à geometria fundida. Police e crf450 receberam pneus retrabalhados. Algumas motos receberam apoios simples para os pés.
