# Relatório — Atividade 4: Sudoku e Coloração de Grafos

**Projeto:** Sudoku × Coloração de Grafos  
**Data:** Dezembro de 2026  

---

## 1. Introdução

O Sudoku $9 \times 9$ consiste em preencher uma grade de 81 células com números de 1 a 9 de modo que nenhum algarismo se repita na mesma linha, na mesma coluna ou em um mesmo bloco $3 \times 3$, preservando as pistas fornecidas inicialmente. Como demonstrado por McGuire, Tugemann e Civario (2012), são necessárias **pelo menos 17 pistas** para que um Sudoku $9 \times 9$ admita solução única.

Este projeto implementa uma aplicação web responsiva (acessível em computador e celular) e um conjunto de visualizações em Python (`NetworkX` e `Matplotlib`) que modelam, geram, resolvem e validam o Sudoku diretamente como um problema de **Coloração de Grafos**.

---

## 2. Representação do Sudoku pela Teoria dos Grafos

O tabuleiro $9 \times 9$ é modelado como um grafo simples não direcionado $G = (V, E)$, definido da seguinte forma:

- **Conjunto de vértices ($V$):** cada célula $(l, c)$, com $l, c \in \{0, \dots, 8\}$, corresponde a um vértice $v = 9l + c$. Portanto, $|V| = 81$.
- **Conjunto de arestas ($E$):** existe uma aresta $\{u, v\} \in E$ ($u \neq v$) se, e somente se, as células correspondentes pertencem:
  - à mesma linha ($l_u = l_v$),
  - à mesma coluna ($c_u = c_v$), ou
  - ao mesmo bloco $3 \times 3$ ($\lfloor l_u / 3 \rfloor = \lfloor l_v / 3 \rfloor$ e $\lfloor c_u / 3 \rfloor = \lfloor c_v / 3 \rfloor$).
- **Regularidade e número de arestas:** cada vértice possui exatamente **8** vizinhos na mesma linha, **8** na mesma coluna e **4** adicionais no mesmo bloco $3 \times 3$ (já descontados os da mesma linha e coluna). Logo, $G$ é um grafo **20-regular** ($\deg(v) = 20$ para todo $v \in V$) e, pelo Lema do Aperto de Mãos:
  $$|E| = \frac{1}{2} \sum_{v \in V} \deg(v) = \frac{81 \times 20}{2} = 810 \text{ arestas.}$$
- **Cores e pré-coloração:** os números $\{1, 2, \dots, 9\}$ representam as 9 cores disponíveis, enquanto o valor `0` indica um vértice ainda não colorido. As pistas iniciais correspondem a um subconjunto de vértices **pré-coloridos**, cujas cores são fixas.
- **Número cromático:** cada linha, cada coluna e cada bloco $3 \times 3$ induz um subgrafo completo $K_9$ (clique de tamanho 9). Assim, o número de clique é $\omega(G) = 9$, e como todo Sudoku válido admite solução com 9 números, o número cromático do grafo é $\chi(G) = 9$.

Resolver o Sudoku equivale, portanto, ao problema de **extensão de pré-coloração** (*precoloring extension*): encontrar uma função $f: V \to \{1, \dots, 9\}$ tal que $f(u) \neq f(v)$ para toda aresta $\{u, v\} \in E$ e $f(v) = p(v)$ para todo vértice pré-colorido $v$.

![Grafo completo do Sudoku](visualizacao/imagens/grafo_completo.png)

![Vizinhança de um vértice](visualizacao/imagens/vizinhanca.png)

![Disposição circular por blocos](visualizacao/imagens/grafo_circular.png)

---

## 3. Geração de Tabuleiros Válidos

Para gerar um tabuleiro com $k$ pistas ($17 \le k \le 81$) distribuídas aleatoriamente e com garantia de existência de solução:

1. **Coloração completa aleatória:** executa-se o algoritmo **DSATUR com retrocesso** a partir do grafo vazio ($81$ vértices com cor `0`), embaralhando a ordem das cores testadas em cada vértice. Isso produz uma 9-coloração própria completa e válida.
2. **Remoção aleatória de cores:** embaralha-se a lista dos 81 vértices e atribui-se `0` aos primeiros $81 - k$ vértices, mantendo exatamente $k$ pistas. Como o tabuleiro deriva de uma solução válida, **há sempre pelo menos uma solução**.
3. **Modo opcional de solução única:** quando o usuário ativa a opção *Exigir solução única*, a remoção de cada pista é confirmada por um contador de soluções (limitado a 2). Se a remoção criar uma segunda solução, a pista é restaurada. Como Sudokus de solução única com menos de ~22 pistas são extremamente raros, o algoritmo realiza reinícios aleatórios dentro de um limite de tempo e informa o usuário caso não seja possível atingir exatamente o valor pedido.

---

## 4. Algoritmo de Coloração Utilizado

### 4.1 Algoritmo principal: DSATUR com Retrocesso e Verificação Antecipada

O algoritmo escolhido como padrão é o **DSATUR** (*Degree of Saturation*, proposto por Brélaz, 1979) adaptado para busca exata com **retrocesso (*backtracking*)** e **verificação antecipada (*forward checking*)**.

Para cada vértice $v \in V$, mantém-se incrementalmente:
- um contador `cnt[v][c]` de quantos vizinhos de $v$ possuem a cor $c$;
- uma máscara de bits `proibidas[v]` (bits 1 a 9) indicando as cores já presentes na vizinhança de $v$.

O **grau de saturação** de um vértice não colorido $v$ é o número de cores distintas usadas por seus vizinhos, obtido em $O(1)$ pela contagem de bits ligados (*popcount*) em `proibidas[v]`.

A cada chamada recursiva:
1. Seleciona-se o vértice não colorido $v$ de **maior grau de saturação** (o mais restrito no momento — equivalente à heurística MRV, *Minimum Remaining Values*). Em caso de empate, escolhe-se o vértice com maior grau no subgrafo ainda não colorido.
2. **Verificação antecipada:** se algum vértice não colorido atingir saturação 9 (`proibidas[v]` com todos os 9 bits ligados), não há cor disponível para ele; o ramo é podado imediatamente e o algoritmo retrocede.
3. Percorrem-se as cores livres (`~proibidas[v]`) por manipulação de bits, atribuindo a cor $c$ a $v$, atualizando os 20 vizinhos em $O(20)$ e chamando recursivamente.
4. Se nenhum ramo levar a uma coloração completa, a cor de $v$ é desfeita (*backtracking*) e testa-se a próxima cor livre.

![Grau de saturação inicial](visualizacao/imagens/grau_saturacao.png)

![Antes e depois da coloração](visualizacao/imagens/antes_depois.png)

### 4.2 Algoritmos adicionais para comparação

Para demonstrar o impacto das heurísticas de coloração, a aplicação também implementa e compara no mesmo tabuleiro:

1. **DSATUR + retrocesso (exato):** escolhe o vértice mais saturado com verificação antecipada.
2. **Retrocesso sequencial (exato):** percorre os vértices vazios na ordem fixa linha a linha, sem heurística de ordenação.
3. **DSATUR guloso (heurístico, sem retrocesso):** usa a mesma ordem de saturação, mas atribui definitivamente a menor cor livre e não desfaz escolhas.
4. **Welsh-Powell guloso (heurístico, sem retrocesso):** ordena os vértices por grau decrescente no subgrafo não colorido e atribui a menor cor disponível, sem retrocesso.

### 4.3 Resultados experimentais

Em testes automatizados sobre o núcleo JavaScript (`testes/testar_solver.py`) e no script Python (`visualizacao/grafo_sudoku.py`):

| Instância | Algoritmo | Resolveu? | Tentativas | Retrocessos | Tempo |
|---|---|---:|---:|---:|---:|
| Tabuleiro aleatório (25 pistas, Python) | DSATUR + retrocesso | Sim | 59 | 3 | 7,7 ms |
| Tabuleiro aleatório (25 pistas, Python) | Retrocesso sequencial | Sim | 4 553 | 4 497 | 10,2 ms |
| Tabuleiro aleatório (25 pistas, Python) | DSATUR guloso | Não (falta cor) | 56 | 0 | 7,3 ms |
| Tabuleiro aleatório (25 pistas, Python) | Welsh-Powell guloso | Não (falta cor) | 56 | 0 | 0,9 ms |
| Clássico difícil com 17 pistas (JS) | DSATUR + retrocesso | Sim | 10 478 | 10 414 | 41 ms |
| Clássico difícil com 17 pistas (JS) | Retrocesso sequencial | Sim | 26 590 293 | 26 590 229 | 1 782 ms |
| *AI Escargot* (23 pistas, JS) | DSATUR + retrocesso | Sim | 1 070 | 1 012 | 2 ms |
| *AI Escargot* (23 pistas, JS) | Retrocesso sequencial | Sim | 8 969 | 8 911 | 5 ms |

Os resultados mostram dois pontos centrais da Teoria dos Grafos aplicada ao Sudoku:
- **Gulosos puros falham:** tanto Welsh-Powell quanto DSATUR sem retrocesso são muito rápidos, mas frequentemente deixam vértices sem cor disponível ao ficarem limitados a $\chi(G) = 9$ cores.
- **Saturação reduz drasticamente o espaço de busca:** no tabuleiro clássico de 17 pistas, o DSATUR com retrocesso precisou de **2 537 vezes menos tentativas** que o retrocesso sequencial (10 mil contra 26,5 milhões).

![Comparação de algoritmos](visualizacao/imagens/comparacao.png)

---

## 5. Validação da Solução

Após cada execução do algoritmo (ou conclusão do modo manual), a função `validarSolucao(tabuleiro, pistas)` executa uma verificação independente diretamente sobre o grafo $G = (V, E)$, checando quatro condições necessárias e suficientes:

1. **Completude:** todos os 81 vértices receberam uma cor diferente de `0`.
2. **Domínio das cores:** toda cor atribuída pertence ao conjunto $\{1, 2, \dots, 9\}$.
3. **Coloração própria (ausência de conflitos):** percorre-se todas as **810 arestas** $\{u, v\} \in E$, verificando que $f(u) \neq f(v)$ em cada uma delas. Qualquer conflito detectado (por exemplo, durante o preenchimento manual) é destacado simultaneamente nas células do tabuleiro e como arestas vermelhas no grafo interativo.
4. **Preservação da pré-coloração:** confirma-se que todo vértice que era pista inicial manteve exatamente sua cor original.

Adicionalmente, a função `contarSolucoes(pistas, 2)` verifica a **unicidade da solução**, executando o DSATUR até encontrar no máximo 2 colorações válidas distintas.

---

## 6. Produto Computacional e Recursos Visuais

A interface web (`index.html`, `css/style.css`, `js/solver.js`, `js/grafo-view.js`, `js/app.js`) foi construída sem dependências externas, adaptando-se automaticamente a telas de computador e celular:

- **Tabuleiro interativo:** diferencia visualmente pistas (fundo destacado e negrito), números encontrados pelo algoritmo (lilás) e jogadas do usuário (azul), além de oferecer o modo *Exibir números como cores do grafo*.
- **Grafo interativo em Canvas:** exibe os 81 vértices e 810 arestas em três disposições com transição suave (*tabuleiro*, *circular* e *blocos*), filtros individuais para arestas de linha, coluna e bloco $3 \times 3$, e inspeção em tempo real dos 20 vizinhos e do grau de saturação de qualquer vértice.
- **Animação passo a passo:** permite observar ao vivo as atribuições e retrocessos do algoritmo tanto no tabuleiro quanto no grafo, com controle de velocidade e opção de pular.
- **Modo manual e dica:** permite que o próprio usuário tente resolver o Sudoku (por teclado físico ou teclado numérico na tela), com detecção imediata de conflitos e botão de dica baseado no vértice mais saturado.
- **Visualizações estáticas (`visualizacao/grafo_sudoku.py`):** script em Python com `NetworkX` e `Matplotlib` que reproduz a modelagem, os algoritmos e gera as seis figuras apresentadas neste relatório.
