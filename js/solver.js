/*
 * solver.js â€” NÃºcleo matemÃ¡tico do projeto "Sudoku como ColoraÃ§Ã£o de Grafos".
 *
 * Modelagem:
 *   - Grafo G = (V, E) com 81 vÃ©rtices (um por cÃ©lula do tabuleiro 9x9).
 *   - Dois vÃ©rtices sÃ£o adjacentes se as cÃ©lulas estÃ£o na mesma linha,
 *     mesma coluna ou mesmo bloco 3x3. Cada vÃ©rtice tem grau 20 e |E| = 810.
 *   - As cores sÃ£o os nÃºmeros 1..9; as pistas sÃ£o vÃ©rtices prÃ©-coloridos.
 *   - Resolver o Sudoku = encontrar uma 9-coloraÃ§Ã£o prÃ³pria de G que
 *     estenda a prÃ©-coloraÃ§Ã£o dada pelas pistas.
 *
 * RepresentaÃ§Ã£o interna:
 *   - Tabuleiro: array de 81 inteiros (0 = vÃ©rtice nÃ£o colorido).
 *   - Para cada vÃ©rtice v mantemos cnt[v][c] = nÂº de vizinhos de v com a cor c
 *     e uma mÃ¡scara de bits "proibidas[v]" (bit c ligado se cnt[v][c] > 0).
 *     O grau de saturaÃ§Ã£o de v (DSATUR) Ã© o nÂº de bits ligados na mÃ¡scara.
 *
 * Funciona no navegador (objeto global SudokuGrafo) e em qualquer motor JS.
 */
(function (global) {
  'use strict';

  var N = 81;
  var CORES = 9;
  var TODAS = 0x3fe; // bits 1..9 ligados (cores 1..9)

  var agora = (typeof performance !== 'undefined' && performance.now)
    ? function () { return performance.now(); }
    : function () { return Date.now(); };

  // Tabela de popcount para mÃ¡scaras de 10 bits.
  var POP = new Uint8Array(1024);
  for (var i = 1; i < 1024; i++) POP[i] = POP[i >> 1] + (i & 1);

  function linha(v) { return (v / 9) | 0; }
  function coluna(v) { return v % 9; }
  function bloco(v) { return ((linha(v) / 3) | 0) * 3 + ((coluna(v) / 3) | 0); }

  // ------------------------------------------------------------------
  // ConstruÃ§Ã£o do grafo
  // ------------------------------------------------------------------
  function construirGrafo() {
    var adj = [];
    var arestas = [];
    for (var u = 0; u < N; u++) adj.push([]);
    for (u = 0; u < N; u++) {
      for (var v = u + 1; v < N; v++) {
        var mesmaLinha = linha(u) === linha(v);
        var mesmaColuna = coluna(u) === coluna(v);
        var mesmoBloco = bloco(u) === bloco(v);
        if (mesmaLinha || mesmaColuna || mesmoBloco) {
          adj[u].push(v);
          adj[v].push(u);
          arestas.push({
            u: u, v: v,
            tipo: mesmaLinha ? 'linha' : (mesmaColuna ? 'coluna' : 'bloco')
          });
        }
      }
    }
    return { adj: adj, arestas: arestas };
  }

  var GRAFO = construirGrafo();
  var ADJ = GRAFO.adj;

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------
  function embaralhar(arr, rnd) {
    rnd = rnd || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function corMaisBaixa(mascara) {
    // Ã­ndice do bit menos significativo ligado
    return 31 - Math.clz32(mascara & -mascara);
  }

  function intervalo(n) {
    var a = [];
    for (var i = 0; i < n; i++) a.push(i);
    return a;
  }

  // ------------------------------------------------------------------
  // Estrutura de coloraÃ§Ã£o incremental
  // ------------------------------------------------------------------
  function Coloracao(tabuleiro) {
    this.cor = new Int8Array(N);
    this.cnt = new Int8Array(N * 10);
    this.proibidas = new Int16Array(N);
    this.coloridos = 0;
    this.valida = true; // false se a prÃ©-coloraÃ§Ã£o jÃ¡ tiver conflito
    if (tabuleiro) {
      for (var v = 0; v < N; v++) {
        var c = tabuleiro[v] | 0;
        if (c >= 1 && c <= 9) {
          if (this.proibidas[v] & (1 << c)) this.valida = false;
          this.atribuir(v, c);
        }
      }
    }
  }

  Coloracao.prototype.atribuir = function (v, c) {
    this.cor[v] = c;
    this.coloridos++;
    var viz = ADJ[v], cnt = this.cnt, proib = this.proibidas;
    for (var k = 0; k < viz.length; k++) {
      var w = viz[k];
      if (cnt[w * 10 + c]++ === 0) proib[w] |= (1 << c);
    }
  };

  Coloracao.prototype.desatribuir = function (v) {
    var c = this.cor[v];
    this.cor[v] = 0;
    this.coloridos--;
    var viz = ADJ[v], cnt = this.cnt, proib = this.proibidas;
    for (var k = 0; k < viz.length; k++) {
      var w = viz[k];
      if (--cnt[w * 10 + c] === 0) proib[w] &= ~(1 << c);
    }
  };

  Coloracao.prototype.saturacao = function (v) { return POP[this.proibidas[v]]; };

  Coloracao.prototype.grauNaoColorido = function (v) {
    var viz = ADJ[v], g = 0;
    for (var k = 0; k < viz.length; k++) if (this.cor[viz[k]] === 0) g++;
    return g;
  };

  // Escolha DSATUR: maior saturaÃ§Ã£o; desempate pelo maior grau no subgrafo
  // nÃ£o colorido. Retorna -1 se tudo colorido e -2 se algum vÃ©rtice ficou
  // sem cores disponÃ­veis (verificaÃ§Ã£o antecipada / forward checking).
  Coloracao.prototype.escolherDSATUR = function () {
    var melhor = -1, melhorSat = -1, melhorGrau = -1;
    for (var v = 0; v < N; v++) {
      if (this.cor[v] !== 0) continue;
      var s = POP[this.proibidas[v]];
      if (s === CORES) return -2;
      if (s > melhorSat) {
        melhor = v; melhorSat = s; melhorGrau = -1;
      } else if (s === melhorSat) {
        if (melhorGrau < 0) melhorGrau = this.grauNaoColorido(melhor);
        var g = this.grauNaoColorido(v);
        if (g > melhorGrau) { melhor = v; melhorGrau = g; }
      }
    }
    return melhor;
  };

  // ------------------------------------------------------------------
  // ValidaÃ§Ã£o
  // ------------------------------------------------------------------
  // Verifica se a coloraÃ§Ã£o Ã© prÃ³pria: percorre as 810 arestas.
  function conflitos(tabuleiro) {
    var lista = [];
    var arestas = GRAFO.arestas;
    for (var k = 0; k < arestas.length; k++) {
      var a = arestas[k];
      var cu = tabuleiro[a.u], cv = tabuleiro[a.v];
      if (cu !== 0 && cu === cv) lista.push(a);
    }
    return lista;
  }

  function validarSolucao(tabuleiro, pistas) {
    var r = {
      completo: true,
      coresValidas: true,
      arestasConflitantes: 0,
      pistasPreservadas: true,
      arestasVerificadas: GRAFO.arestas.length,
      valido: false
    };
    for (var v = 0; v < N; v++) {
      var c = tabuleiro[v];
      if (c === 0) r.completo = false;
      else if (!(c >= 1 && c <= 9)) r.coresValidas = false;
      if (pistas && pistas[v] !== 0 && pistas[v] !== c) r.pistasPreservadas = false;
    }
    r.arestasConflitantes = conflitos(tabuleiro).length;
    r.valido = r.completo && r.coresValidas && r.arestasConflitantes === 0 && r.pistasPreservadas;
    return r;
  }

  // ------------------------------------------------------------------
  // Algoritmos de coloraÃ§Ã£o
  // ------------------------------------------------------------------
  function novoResultado(nome) {
    return {
      algoritmo: nome,
      tabuleiro: null,
      sucesso: false,
      tentativas: 0,
      retrocessos: 0,
      tempoMs: 0,
      abortado: false,
      passos: null,
      passosTruncados: false,
      naoColoridos: 0,
      mensagem: ''
    };
  }

  function Gravador(ativo, limite) {
    this.ativo = !!ativo;
    this.limite = limite || 60000;
    this.passos = ativo ? [] : null;
    this.truncado = false;
  }
  Gravador.prototype.add = function (v, c) {
    if (!this.ativo) return;
    if (this.passos.length >= this.limite) { this.truncado = true; this.ativo = false; return; }
    this.passos.push(v * 16 + c); // c = 0 => desfaz a cor
  };

  /*
   * 1) DSATUR com retrocesso (backtracking) e verificaÃ§Ã£o antecipada.
   *    A cada passo escolhe o vÃ©rtice mais "saturado" (com mais cores
   *    distintas entre os vizinhos), tenta as cores livres em ordem e
   *    retrocede quando algum vÃ©rtice fica sem cores disponÃ­veis.
   */
  function resolverDSATUR(pistas, opcoes) {
    opcoes = opcoes || {};
    var res = novoResultado('DSATUR + retrocesso');
    var col = new Coloracao(pistas);
    var grav = new Gravador(opcoes.gravarPassos, opcoes.limitePassos);
    var limiteTentativas = opcoes.limiteTentativas || 5e7;
    var limiteTempo = opcoes.limiteTempoMs || 15000;
    var inicio = agora();
    var abortado = false;

    function rec() {
      var v = col.escolherDSATUR();
      if (v === -1) return true;
      if (v === -2) return false;
      var livres = TODAS & ~col.proibidas[v];
      while (livres) {
        var c = corMaisBaixa(livres);
        livres &= livres - 1;
        res.tentativas++;
        if (opcoes.pararAoTruncar && grav.truncado) { abortado = true; return false; }
        if ((res.tentativas & 0x3fff) === 0 &&
            (res.tentativas > limiteTentativas || agora() - inicio > limiteTempo)) {
          abortado = true; return false;
        }
        col.atribuir(v, c);
        grav.add(v, c);
        if (rec()) return true;
        col.desatribuir(v);
        grav.add(v, 0);
        res.retrocessos++;
        if (abortado) return false;
      }
      return false;
    }

    if (!col.valida) {
      res.mensagem = 'As pistas iniciais jÃ¡ possuem conflito.';
    } else {
      res.sucesso = rec();
    }
    res.tempoMs = agora() - inicio;
    res.abortado = abortado;
    res.tabuleiro = Array.prototype.slice.call(col.cor);
    res.naoColoridos = N - col.coloridos;
    res.passos = grav.passos;
    res.passosTruncados = grav.truncado;
    if (abortado) res.mensagem = 'Limite de tempo/tentativas atingido.';
    else if (!res.sucesso && !res.mensagem) res.mensagem = 'NÃ£o existe 9-coloraÃ§Ã£o que estenda as pistas.';
    return res;
  }

  /*
   * 2) Retrocesso sequencial (forÃ§a bruta ordenada).
   *    Visita os vÃ©rtices nÃ£o coloridos na ordem natural (linha a linha)
   *    e atribui a menor cor livre; ao encontrar um beco sem saÃ­da volta
   *    ao vÃ©rtice anterior. Serve como referÃªncia de comparaÃ§Ã£o.
   */
  function resolverSequencial(pistas, opcoes) {
    opcoes = opcoes || {};
    var res = novoResultado('Retrocesso sequencial');
    var col = new Coloracao(pistas);
    var grav = new Gravador(opcoes.gravarPassos, opcoes.limitePassos);
    var limiteTentativas = opcoes.limiteTentativas || 5e7;
    var limiteTempo = opcoes.limiteTempoMs || 15000;
    var inicio = agora();
    var abortado = false;
    var ordem = [];
    for (var v = 0; v < N; v++) if (col.cor[v] === 0) ordem.push(v);

    function rec(i) {
      if (i === ordem.length) return true;
      var v = ordem[i];
      var livres = TODAS & ~col.proibidas[v];
      while (livres) {
        var c = corMaisBaixa(livres);
        livres &= livres - 1;
        res.tentativas++;
        if (opcoes.pararAoTruncar && grav.truncado) { abortado = true; return false; }
        if ((res.tentativas & 0x3fff) === 0 &&
            (res.tentativas > limiteTentativas || agora() - inicio > limiteTempo)) {
          abortado = true; return false;
        }
        col.atribuir(v, c);
        grav.add(v, c);
        if (rec(i + 1)) return true;
        col.desatribuir(v);
        grav.add(v, 0);
        res.retrocessos++;
        if (abortado) return false;
      }
      return false;
    }

    if (!col.valida) res.mensagem = 'As pistas iniciais jÃ¡ possuem conflito.';
    else res.sucesso = rec(0);
    res.tempoMs = agora() - inicio;
    res.abortado = abortado;
    res.tabuleiro = Array.prototype.slice.call(col.cor);
    res.naoColoridos = N - col.coloridos;
    res.passos = grav.passos;
    res.passosTruncados = grav.truncado;
    if (abortado) res.mensagem = 'Limite de tempo/tentativas atingido.';
    else if (!res.sucesso && !res.mensagem) res.mensagem = 'NÃ£o existe 9-coloraÃ§Ã£o que estenda as pistas.';
    return res;
  }

  /*
   * 3) Guloso de Welsh-Powell (sem retrocesso).
   *    Ordena os vÃ©rtices nÃ£o coloridos pelo grau no subgrafo nÃ£o colorido
   *    (decrescente) e atribui a cada um a menor cor disponÃ­vel. Como sÃ³
   *    hÃ¡ 9 cores e nÃ£o existe retrocesso, pode deixar vÃ©rtices sem cor â€”
   *    o que ilustra por que a heurÃ­stica gulosa sozinha nÃ£o basta.
   */
  function resolverWelshPowell(pistas, opcoes) {
    opcoes = opcoes || {};
    var res = novoResultado('Guloso Welsh-Powell');
    var col = new Coloracao(pistas);
    var grav = new Gravador(opcoes.gravarPassos, opcoes.limitePassos);
    var inicio = agora();
    var ordem = [];
    for (var v = 0; v < N; v++) if (col.cor[v] === 0) ordem.push({ v: v, g: col.grauNaoColorido(v) });
    ordem.sort(function (a, b) { return b.g - a.g || a.v - b.v; });
    if (!col.valida) {
      res.mensagem = 'As pistas iniciais jÃ¡ possuem conflito.';
    } else {
      for (var k = 0; k < ordem.length; k++) {
        var u = ordem[k].v;
        var livres = TODAS & ~col.proibidas[u];
        res.tentativas++;
        if (livres) {
          var c = corMaisBaixa(livres);
          col.atribuir(u, c);
          grav.add(u, c);
        }
      }
      res.sucesso = col.coloridos === N;
      if (!res.sucesso) res.mensagem = (N - col.coloridos) + ' vÃ©rtice(s) ficaram sem cor disponÃ­vel (seriam necessÃ¡rias mais de 9 cores sem retrocesso).';
    }
    res.tempoMs = agora() - inicio;
    res.tabuleiro = Array.prototype.slice.call(col.cor);
    res.naoColoridos = N - col.coloridos;
    res.passos = grav.passos;
    res.passosTruncados = grav.truncado;
    return res;
  }

  /*
   * 4) DSATUR guloso (sem retrocesso) â€” mesma regra de escolha do DSATUR,
   *    mas sem voltar atrÃ¡s. Mostra o ganho da heurÃ­stica de saturaÃ§Ã£o.
   */
  function resolverDSATURGuloso(pistas, opcoes) {
    opcoes = opcoes || {};
    var res = novoResultado('DSATUR guloso');
    var col = new Coloracao(pistas);
    var grav = new Gravador(opcoes.gravarPassos, opcoes.limitePassos);
    var inicio = agora();
    var semCor = new Uint8Array(N);
    if (!col.valida) {
      res.mensagem = 'As pistas iniciais jÃ¡ possuem conflito.';
    } else {
      while (true) {
        // escolhe DSATUR ignorando vÃ©rtices jÃ¡ marcados como impossÃ­veis
        var melhor = -1, melhorSat = -1;
        for (var v = 0; v < N; v++) {
          if (col.cor[v] !== 0 || semCor[v]) continue;
          var s = col.saturacao(v);
          if (s > melhorSat || (s === melhorSat && col.grauNaoColorido(v) > col.grauNaoColorido(melhor))) {
            melhor = v; melhorSat = s;
          }
        }
        if (melhor < 0) break;
        res.tentativas++;
        var livres = TODAS & ~col.proibidas[melhor];
        if (livres) {
          var c = corMaisBaixa(livres);
          col.atribuir(melhor, c);
          grav.add(melhor, c);
        } else {
          semCor[melhor] = 1;
        }
      }
      res.sucesso = col.coloridos === N;
      if (!res.sucesso) res.mensagem = (N - col.coloridos) + ' vÃ©rtice(s) ficaram sem cor disponÃ­vel.';
    }
    res.tempoMs = agora() - inicio;
    res.tabuleiro = Array.prototype.slice.call(col.cor);
    res.naoColoridos = N - col.coloridos;
    res.passos = grav.passos;
    res.passosTruncados = grav.truncado;
    return res;
  }

  var ALGORITMOS = {
    dsatur: { nome: 'DSATUR + retrocesso', fn: resolverDSATUR, exato: true },
    sequencial: { nome: 'Retrocesso sequencial', fn: resolverSequencial, exato: true },
    dsaturGuloso: { nome: 'DSATUR guloso (sem retrocesso)', fn: resolverDSATURGuloso, exato: false },
    welshPowell: { nome: 'Guloso Welsh-Powell (sem retrocesso)', fn: resolverWelshPowell, exato: false }
  };

  // ------------------------------------------------------------------
  // Contagem de soluÃ§Ãµes (verificaÃ§Ã£o de unicidade)
  // ------------------------------------------------------------------
  function contarSolucoes(pistas, limite, limiteTempoMs) {
    limite = limite || 2;
    var col = new Coloracao(pistas);
    if (!col.valida) return { quantidade: 0, abortado: false };
    var total = 0;
    var inicio = agora();
    var abortado = false;
    var passos = 0;
    var tempoMax = limiteTempoMs || 10000;
    function rec() {
      if (total >= limite || abortado) return;
      if ((++passos & 0xfff) === 0 && agora() - inicio > tempoMax) { abortado = true; return; }
      var v = col.escolherDSATUR();
      if (v === -1) { total++; return; }
      if (v === -2) return;
      var livres = TODAS & ~col.proibidas[v];
      while (livres && total < limite && !abortado) {
        var c = corMaisBaixa(livres);
        livres &= livres - 1;
        col.atribuir(v, c);
        rec();
        col.desatribuir(v);
      }
    }
    rec();
    return { quantidade: total, abortado: abortado, tempoMs: agora() - inicio };
  }

  // ------------------------------------------------------------------
  // GeraÃ§Ã£o de tabuleiros
  // ------------------------------------------------------------------
  // Gera uma 9-coloraÃ§Ã£o prÃ³pria completa aleatÃ³ria (um Sudoku resolvido)
  // usando DSATUR com ordem aleatÃ³ria de cores.
  function gerarSolucaoCompleta(rnd) {
    rnd = rnd || Math.random;
    var col = new Coloracao(null);
    function rec() {
      var v = col.escolherDSATUR();
      if (v === -1) return true;
      if (v === -2) return false;
      var livres = TODAS & ~col.proibidas[v];
      var cores = [];
      while (livres) { var c = corMaisBaixa(livres); livres &= livres - 1; cores.push(c); }
      embaralhar(cores, rnd);
      for (var k = 0; k < cores.length; k++) {
        col.atribuir(v, cores[k]);
        if (rec()) return true;
        col.desatribuir(v);
      }
      return false;
    }
    rec();
    return Array.prototype.slice.call(col.cor);
  }

  /*
   * Gera um tabuleiro com "qtdPistas" pistas distribuÃ­das aleatoriamente.
   * Como as pistas sÃ£o retiradas de uma soluÃ§Ã£o completa vÃ¡lida, o
   * tabuleiro SEMPRE possui pelo menos uma soluÃ§Ã£o.
   * Se opcoes.unica = true, tenta remover pistas preservando a unicidade
   * da soluÃ§Ã£o (pode nÃ£o alcanÃ§ar valores muito baixos, ex.: 17).
   */
  function gerarTabuleiro(qtdPistas, opcoes) {
    opcoes = opcoes || {};
    var rnd = opcoes.rnd || Math.random;
    qtdPistas = Math.max(17, Math.min(81, qtdPistas | 0));
    var inicio = agora();
    var solucao = gerarSolucaoCompleta(rnd);
    var tabuleiro = solucao.slice();
    var posicoes = embaralhar(intervalo(N), rnd);
    var unicaGarantida = false;

    if (!opcoes.unica) {
      for (var k = 0; k < N - qtdPistas; k++) tabuleiro[posicoes[k]] = 0;
    } else {
      // RemoÃ§Ã£o gulosa preservando a unicidade, com reinÃ­cios aleatÃ³rios
      // enquanto houver tempo; guarda o tabuleiro com menos pistas.
      var limiteTempo = opcoes.limiteTempoMs || 3000;
      var melhorTab = null, melhorSol = null, melhorQtd = N + 1;
      var rodadas = 0;
      do {
        rodadas++;
        if (rodadas > 1) {
          solucao = gerarSolucaoCompleta(rnd);
          tabuleiro = solucao.slice();
          posicoes = embaralhar(intervalo(N), rnd);
        }
        var atual = N;
        for (var p = 0; p < N && atual > qtdPistas; p++) {
          if (agora() - inicio > limiteTempo && melhorTab) break;
          var v = posicoes[p];
          var guardado = tabuleiro[v];
          tabuleiro[v] = 0;
          var r = contarSolucoes(tabuleiro, 2, 1500);
          if (r.quantidade === 1 && !r.abortado) atual--;
          else tabuleiro[v] = guardado;
        }
        if (atual < melhorQtd) { melhorQtd = atual; melhorTab = tabuleiro.slice(); melhorSol = solucao.slice(); }
      } while (melhorQtd > qtdPistas && agora() - inicio < limiteTempo);
      tabuleiro = melhorTab;
      solucao = melhorSol;
      unicaGarantida = true;
    }

    var pistas = 0;
    for (var i = 0; i < N; i++) if (tabuleiro[i] !== 0) pistas++;
    return {
      tabuleiro: tabuleiro,
      solucaoReferencia: solucao,
      pistas: pistas,
      pedidas: qtdPistas,
      unicaGarantida: unicaGarantida,
      tempoMs: agora() - inicio
    };
  }

  // Interpreta texto (81 caracteres; 0 ou . para vazio).
  function lerTexto(txt) {
    var limpo = String(txt).replace(/[^0-9.]/g, '');
    if (limpo.length !== 81) return null;
    var t = [];
    for (var i = 0; i < 81; i++) {
      var ch = limpo[i];
      t.push(ch === '.' ? 0 : parseInt(ch, 10));
    }
    return t;
  }

  function paraTexto(t) {
    return t.map(function (x) { return x || '.'; }).join('');
  }

  global.SudokuGrafo = {
    N: N,
    grafo: GRAFO,
    adj: ADJ,
    linha: linha,
    coluna: coluna,
    bloco: bloco,
    algoritmos: ALGORITMOS,
    resolverDSATUR: resolverDSATUR,
    resolverSequencial: resolverSequencial,
    resolverWelshPowell: resolverWelshPowell,
    resolverDSATURGuloso: resolverDSATURGuloso,
    contarSolucoes: contarSolucoes,
    gerarTabuleiro: gerarTabuleiro,
    gerarSolucaoCompleta: gerarSolucaoCompleta,
    validarSolucao: validarSolucao,
    conflitos: conflitos,
    lerTexto: lerTexto,
    paraTexto: paraTexto,
    decodificarPasso: function (p) { return { v: (p / 16) | 0, c: p % 16 }; }
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
