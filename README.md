# Sudoku × Coloração de Grafos

Atividade 4 — aplicação web que **gera tabuleiros de Sudoku** e os **resolve como um problema de coloração de grafos** (DSATUR com retrocesso), com visualização interativa do grafo de 81 vértices e 810 arestas.

Funciona no **computador e no celular** e não precisa de instalação: é HTML + CSS + JavaScript puro.

## Como executar

| Opção | Como |
|---|---|
| Local | Dê dois cliques em `index.html` (abre em qualquer navegador moderno). |
| Link público | Publique a pasta em **GitHub Pages**, **Netlify Drop** (arrastar a pasta em app.netlify.com/drop) ou **Vercel**. Não há etapa de build. |
| Servidor local | `python -m http.server 8000` na pasta do projeto e abra http://localhost:8000 |

## Funcionalidades

**Obrigatórias (enunciado)**
- Escolha da quantidade de pistas de **17 a 81** (controle deslizante, campo numérico e atalhos).
- Botão **Gerar tabuleiro**: pistas distribuídas aleatoriamente, sempre com pelo menos uma solução (saem de uma solução completa válida); células vazias valem 0.
- Botão **Resolver**: preenche os vértices sem cor usando um **algoritmo de coloração de grafos**.
- Pistas e números encontrados aparecem com **estilos diferentes** (pista em negrito com fundo, algoritmo em lilás, jogada manual em azul).
- **Tempo de execução** do algoritmo (média de várias execuções quando é muito rápido, para driblar a baixa resolução do relógio do navegador).
- Gerar novos tabuleiros e repetir quantas vezes quiser.

**Adicionais (opcionais)**
- Animação do **processo de coloração** passo a passo (atribuições e retrocessos), com controle de velocidade.
- **Grafo interativo** (canvas) com 3 disposições — tabuleiro, circular e blocos —, filtro por tipo de aresta (linha, coluna, bloco) e destaque dos 20 vizinhos de cada vértice.
- Contagem de **tentativas** e **retrocessos**.
- **Verificação de unicidade** da solução e opção para **gerar tabuleiros com solução única**.
- **Modo manual** para o usuário resolver (teclado físico, setas ou teclado na tela), com conflitos destacados no tabuleiro e no grafo, e botão de **dica**.
- **Comparação de 4 algoritmos**: DSATUR + retrocesso, retrocesso sequencial, DSATUR guloso e Welsh-Powell guloso.
- Modo **"números como cores"** e **tema claro/escuro**.

## Estrutura

```
sudoku-coloracao/
├── index.html               # interface
├── css/style.css            # estilos responsivos (computador e celular)
├── js/solver.js             # grafo, algoritmos de coloração, geração, validação
├── js/grafo-view.js         # desenho interativo do grafo (canvas)
├── js/app.js                # lógica da interface
├── visualizacao/
│   ├── grafo_sudoku.py      # imagens com NetworkX + Matplotlib
│   └── imagens/             # figuras geradas (usadas no relatório)
├── testes/
│   ├── testar_solver.py     # testes do núcleo JS (via mini-racer)
│   ├── ui.html, capturas.ps1# testes de interface com o Edge headless
├── RELATORIO.md             # relatório da atividade
└── README.md
```

## Visualizações em Python (NetworkX/Matplotlib)

```bash
pip install networkx matplotlib
python visualizacao/grafo_sudoku.py 25     # 25 = quantidade de pistas
```

As figuras são salvas em `visualizacao/imagens/`.

## Relatório

Veja [RELATORIO.md](RELATORIO.md): modelagem por grafos, algoritmo de coloração escolhido e validação da solução.
