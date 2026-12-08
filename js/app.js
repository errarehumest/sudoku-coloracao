/*
 * app.js — Interface: geração, resolução, animação, modo manual,
 * verificação de unicidade, comparação de algoritmos e sincronização
 * entre tabuleiro e grafo.
 */
(function () {
  'use strict';
  var S = window.SudokuGrafo;
  var $ = function (id) { return document.getElementById(id); };

  var DESCRICOES = {
    dsatur: 'Escolhe sempre o vértice com maior grau de saturação (mais cores diferentes entre os vizinhos), tenta as cores livres e retrocede ao encontrar um vértice sem cor possível. Exato e muito rápido.',
    sequencial: 'Colore os vértices na ordem natural (linha a linha) com a menor cor livre e retrocede quando trava. Exato, porém pode fazer milhões de tentativas em tabuleiros difíceis.',
    dsaturGuloso: 'Mesma regra de escolha do DSATUR, mas sem retrocesso: cada vértice recebe a menor cor livre e nunca é revisto. Rápido, mas pode deixar vértices sem cor.',
    welshPowell: 'Ordena os vértices pelo grau (entre os não coloridos) e atribui a menor cor disponível, sem retrocesso. Mostra por que heurísticas gulosas sozinhas não bastam com apenas 9 cores.'
  };

  var estado = {
    pistas: new Array(81).fill(0),
    atual: new Array(81).fill(0),
    origem: new Array(81).fill(''),
    temTabuleiro: false,
    selecionado: -1,
    hover: -1,
    manual: false,
    ocupado: false,
    animacao: null,
    unicidade: null
  };

  var celulas = [];
  var grafo;

  // ------------------------------------------------------------------
  // Construção da interface
  // ------------------------------------------------------------------
  function construirTabuleiro() {
    var tab = $('tabuleiro');
    for (var v = 0; v < 81; v++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'celula';
      var r = S.linha(v), c = S.coluna(v);
      if (c === 2 || c === 5) b.classList.add('borda-dir');
      if (r === 2 || r === 5) b.classList.add('borda-baixo');
      if (c === 8) b.classList.add('ultima-col');
      if (r === 8) b.classList.add('ultima-lin');
      b.setAttribute('role', 'gridcell');
      b.setAttribute('aria-label', 'Linha ' + (r + 1) + ', coluna ' + (c + 1));
      b.dataset.v = v;
      b.dataset.cor = 0;
      var num = document.createElement('span');
      num.className = 'num';
      b.appendChild(num);
      b.addEventListener('click', aoClicarCelula);
      b.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'mouse') definirHover(+this.dataset.v);
      });
      b.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'mouse') definirHover(-1);
      });
      tab.appendChild(b);
      celulas.push(b);
    }
  }

  function construirPaleta() {
    var pal = $('paleta');
    for (var c = 1; c <= 9; c++) {
      var s = document.createElement('span');
      s.style.background = VisualizadorGrafo.COR_VERTICE[c];
      s.textContent = c;
      s.title = 'Cor ' + c;
      pal.appendChild(s);
    }
  }

  // ------------------------------------------------------------------
  // Renderização
  // ------------------------------------------------------------------
  function atualizarCelula(v, conflitantes) {
    var el = celulas[v];
    var c = estado.atual[v];
    el.firstChild.textContent = c ? c : '';
    el.dataset.cor = c;
    var o = estado.origem[v];
    el.classList.toggle('pista', o === 'pista');
    el.classList.toggle('algoritmo', o === 'algoritmo');
    el.classList.toggle('manual', o === 'manual');
    if (conflitantes) el.classList.toggle('conflito', !!conflitantes[v]);
  }

  function renderizarTudo() {
    var lista = S.conflitos(estado.atual);
    var conf = {};
    lista.forEach(function (a) { conf[a.u] = true; conf[a.v] = true; });
    for (var v = 0; v < 81; v++) atualizarCelula(v, conf);
    atualizarDestaques();
    grafo.definirCores(estado.atual, estado.origem);
    grafo.definirConflitos(lista);
    atualizarTeclado();
    return lista;
  }

  function atualizarDestaques() {
    var foco = estado.selecionado;
    var viz = {};
    if (foco >= 0) S.adj[foco].forEach(function (w) { viz[w] = true; });
    for (var v = 0; v < 81; v++) {
      celulas[v].classList.toggle('selecionada', v === foco);
      celulas[v].classList.toggle('vizinha', !!viz[v]);
    }
  }

  function atualizarTeclado() {
    var cont = new Array(10).fill(0);
    estado.atual.forEach(function (c) { cont[c]++; });
    var botoes = $('teclado').querySelectorAll('button[data-n]');
    botoes.forEach(function (b) {
      var n = +b.dataset.n;
      if (n > 0) b.classList.toggle('esgotado', cont[n] >= 9);
    });
  }

  function mensagem(txt, tipo) {
    var m = $('mensagem');
    m.innerHTML = txt;
    m.className = 'mensagem' + (tipo ? ' ' + tipo : '');
  }

  function formatarTempo(ms) {
    if (ms == null || isNaN(ms)) return '—';
    if (ms < 1) return (ms * 1000).toFixed(1).replace('.', ',') + ' µs';
    if (ms < 1000) return ms.toFixed(ms < 10 ? 3 : 1).replace('.', ',') + ' ms';
    return (ms / 1000).toFixed(2).replace('.', ',') + ' s';
  }

  function fmt(n) { return Number(n).toLocaleString('pt-BR'); }

  function infoVertice(v) {
    if (v < 0) {
      $('infoVertice').innerHTML = 'Toque/passe o mouse sobre um vértice (ou uma célula) para ver seus 20 vizinhos.';
      return;
    }
    var r = S.linha(v), c = S.coluna(v), b = S.bloco(v);
    var usadas = {};
    S.adj[v].forEach(function (w) { if (estado.atual[w]) usadas[estado.atual[w]] = true; });
    var sat = Object.keys(usadas).length;
    var livres = [];
    for (var k = 1; k <= 9; k++) if (!usadas[k]) livres.push(k);
    var cor = estado.atual[v];
    var tipo = estado.origem[v] === 'pista' ? 'pista (pré-colorido)' : (cor ? 'colorido' : 'não colorido');
    $('infoVertice').innerHTML =
      '<b>v<sub>' + v + '</sub></b> = célula (L' + (r + 1) + ', C' + (c + 1) + '), bloco ' + (b + 1) +
      ' · ' + tipo + (cor ? ' com a cor <b>' + cor + '</b>' : '') +
      '<br>grau 20 · saturação <b>' + sat + '</b> · cores livres: ' + (livres.length ? livres.join(', ') : 'nenhuma');
  }

  // ------------------------------------------------------------------
  // Seleção / foco
  // ------------------------------------------------------------------
  function definirHover(v) {
    estado.hover = v;
    grafo.definirHover(v);
    infoVertice(v >= 0 ? v : estado.selecionado);
  }

  function selecionar(v) {
    estado.selecionado = v;
    atualizarDestaques();
    grafo.definirSelecionado(v);
    infoVertice(v);
  }

  function aoClicarCelula() {
    var v = +this.dataset.v;
    if (estado.manual) {
      selecionar(v);
    } else {
      selecionar(estado.selecionado === v ? -1 : v);
    }
  }

  // ------------------------------------------------------------------
  // Botões / estado de ocupado
  // ------------------------------------------------------------------
  function atualizarBotoes() {
    var livre = !estado.ocupado && !estado.animacao;
    $('btnGerar').disabled = !livre;
    ['btnResolver', 'btnLimpar', 'btnUnicidade', 'btnComparar', 'btnDica'].forEach(function (id) {
      $(id).disabled = !livre || !estado.temTabuleiro;
    });
  }

  function sobreposicao(mostrar, txt) {
    $('sobreposicao').classList.toggle('oculto', !mostrar);
    if (txt) $('sobreposicaoTxt').textContent = txt;
  }

  // Executa uma tarefa pesada depois de dar chance ao navegador de pintar a tela.
  function executarPesado(txt, fn) {
    estado.ocupado = true;
    atualizarBotoes();
    sobreposicao(true, txt);
    // dois setTimeout seguidos garantem que a sobreposição seja pintada antes
    // do cálculo (e funcionam mesmo com a aba em segundo plano)
    setTimeout(function () {
      setTimeout(function () {
        try { fn(); }
        catch (e) { console.error(e); mensagem('Erro: ' + e.message, 'erro'); }
        finally {
          estado.ocupado = false;
          sobreposicao(false);
          atualizarBotoes();
        }
      }, 0);
    }, 30);
  }

  // ------------------------------------------------------------------
  // Estatísticas e validação
  // ------------------------------------------------------------------
  function limparStats() {
    $('sTempo').textContent = '—';
    $('sTentativas').textContent = '—';
    $('sRetrocessos').textContent = '—';
    $('sAlg').textContent = '—';
    $('listaValidacao').innerHTML = '<li class="neutro">Nenhuma solução ainda.</li>';
  }

  function atualizarPistasStat() {
    var n = estado.pistas.filter(function (x) { return x; }).length;
    $('sPistas').textContent = n + ' / ' + (81 - n);
  }

  function atualizarUnicidadeStat() {
    var u = estado.unicidade;
    var el = $('sUnica');
    if (u === null) el.textContent = 'não verificada';
    else if (u === 1) el.textContent = 'única ✔';
    else if (u === 2) el.textContent = 'múltiplas (≥ 2)';
    else if (u === 0) el.textContent = 'sem solução';
    else el.textContent = 'indeterminada';
  }

  function mostrarValidacao(tab) {
    var val = S.validarSolucao(tab, estado.pistas);
    var coloridos = tab.filter(function (x) { return x; }).length;
    var nPistas = estado.pistas.filter(function (x) { return x; }).length;
    var itens = [];
    itens.push([val.completo ? 'ok' : 'falha', coloridos + ' de 81 vértices coloridos']);
    itens.push([val.coresValidas ? 'ok' : 'falha', 'Todas as cores pertencem a {1, …, 9}']);
    itens.push([val.arestasConflitantes === 0 ? 'ok' : 'falha',
      fmt(val.arestasVerificadas) + ' arestas verificadas — ' + val.arestasConflitantes + ' com extremos da mesma cor']);
    itens.push([val.pistasPreservadas ? 'ok' : 'falha', 'Cores das ' + nPistas + ' pistas preservadas']);
    itens.push([val.valido ? 'ok' : 'falha', val.valido
      ? '<b>Coloração própria com 9 cores: Sudoku resolvido!</b>'
      : '<b>Não é uma solução válida.</b>']);
    $('listaValidacao').innerHTML = itens.map(function (i) { return '<li class="' + i[0] + '">' + i[1] + '</li>'; }).join('');
    return val;
  }

  // Mede o tempo de execução. Para algoritmos muito rápidos repete a
  // execução e divide o tempo total acumulado pelo número de repetições,
  // evitando erros de quantização do relógio do navegador.
  function medir(chave) {
    var alg = S.algoritmos[chave];
    var r = alg.fn(estado.pistas, { limiteTempoMs: 15000 });
    var k = 1;
    var tempoMedio = r.tempoMs;
    if (!r.abortado && r.tempoMs < 25) {
      var inicio = performance.now();
      var reps = 0;
      while (reps < 400 && performance.now() - inicio < 120) {
        alg.fn(estado.pistas, { limiteTempoMs: 15000 });
        reps++;
      }
      var decorrido = performance.now() - inicio;
      if (reps > 0) {
        k = reps;
        tempoMedio = decorrido / reps;
      }
    }
    r.tempoMedio = tempoMedio;
    r.execucoes = k;
    return r;
  }

  function mostrarStats(r) {
    $('sTempo').innerHTML = formatarTempo(r.tempoMedio) +
      (r.execucoes > 1 ? ' <small style="font-size:.55em;font-weight:500;opacity:.75">média de ' + r.execucoes + ' execuções</small>' : '');
    $('sTentativas').textContent = fmt(r.tentativas);
    $('sRetrocessos').textContent = fmt(r.retrocessos);
    $('sAlg').textContent = S.algoritmos[$('selAlgoritmo').value].nome;
  }

  // ------------------------------------------------------------------
  // Ações
  // ------------------------------------------------------------------
  function lerQtdPistas() {
    var n = parseInt($('numPistas').value, 10);
    if (isNaN(n)) n = 30;
    n = Math.max(17, Math.min(81, n));
    $('numPistas').value = n;
    $('rangePistas').value = n;
    return n;
  }

  function gerar() {
    pararAnimacao(false);
    var n = lerQtdPistas();
    var unica = $('chkUnica').checked;
    executarPesado(unica ? 'Gerando tabuleiro com solução única…' : 'Gerando tabuleiro…', function () {
      var g = S.gerarTabuleiro(n, { unica: unica, limiteTempoMs: 3500 });
      estado.pistas = g.tabuleiro.slice();
      estado.atual = g.tabuleiro.slice();
      estado.origem = g.tabuleiro.map(function (x) { return x ? 'pista' : ''; });
      estado.temTabuleiro = true;
      estado.unicidade = g.unicaGarantida ? 1 : null;
      selecionar(-1);
      limparStats();
      atualizarPistasStat();
      atualizarUnicidadeStat();
      $('cartaoComparacao').classList.add('oculto');
      renderizarTudo();
      if (unica && g.pistas > n) {
        mensagem('Não foi possível chegar a ' + n + ' pistas mantendo a solução única no tempo disponível. Gerado com <b>' + g.pistas + '</b> pistas (solução única garantida).', 'aviso');
      } else {
        mensagem('Tabuleiro gerado com <b>' + g.pistas + '</b> pistas aleatórias em ' + formatarTempo(g.tempoMs) +
          (unica ? ' — solução única garantida.' : ' — existe pelo menos uma solução.') + ' Agora clique em <b>Resolver</b>.', 'ok');
      }
    });
  }

  function resolver() {
    if (!estado.temTabuleiro) return;
    pararAnimacao(false);
    var chave = $('selAlgoritmo').value;
    var animar = $('chkAnimar').checked;
    executarPesado('Colorindo o grafo…', function () {
      var r = medir(chave);
      mostrarStats(r);
      if (animar) {
        var rg = S.algoritmos[chave].fn(estado.pistas, { gravarPassos: true, limitePassos: 60000, limiteTempoMs: 15000, pararAoTruncar: true });
        // volta ao tabuleiro só com pistas antes de animar
        estado.atual = estado.pistas.slice();
        estado.origem = estado.pistas.map(function (x) { return x ? 'pista' : ''; });
        renderizarTudo();
        iniciarAnimacao(rg.passos, r, rg.passosTruncados);
      } else {
        aplicarResultado(r);
      }
    });
  }

  function aplicarResultado(r) {
    for (var v = 0; v < 81; v++) {
      if (estado.origem[v] === 'pista') continue;
      estado.atual[v] = r.tabuleiro[v];
      estado.origem[v] = r.tabuleiro[v] ? 'algoritmo' : '';
    }
    renderizarTudo();
    var val = mostrarValidacao(estado.atual);
    if (val.valido) {
      mensagem('✔ Coloração própria encontrada por <b>' + r.algoritmo + '</b> em ' + formatarTempo(r.tempoMedio) +
        ' (' + fmt(r.tentativas) + ' tentativas, ' + fmt(r.retrocessos) + ' retrocessos).', 'ok');
    } else {
      mensagem('✘ ' + r.algoritmo + ': ' + (r.mensagem || 'não encontrou solução.') + ' Experimente o DSATUR + retrocesso.', 'erro');
    }
  }

  function limpar() {
    pararAnimacao(false);
    estado.atual = estado.pistas.slice();
    estado.origem = estado.pistas.map(function (x) { return x ? 'pista' : ''; });
    limparStats();
    renderizarTudo();
    mensagem('Solução removida. O tabuleiro voltou às pistas iniciais.');
  }

  function verificarUnicidade() {
    executarPesado('Contando soluções…', function () {
      var r = S.contarSolucoes(estado.pistas, 2, 10000);
      estado.unicidade = r.abortado ? -1 : r.quantidade;
      atualizarUnicidadeStat();
      if (r.abortado) mensagem('A verificação excedeu o tempo limite; unicidade indeterminada.', 'aviso');
      else if (r.quantidade === 1) mensagem('🔍 Este tabuleiro possui <b>solução única</b> (verificado em ' + formatarTempo(r.tempoMs) + ').', 'ok');
      else if (r.quantidade >= 2) mensagem('🔍 Este tabuleiro possui <b>mais de uma solução</b> — existem várias 9-colorações que estendem as pistas.', 'aviso');
      else mensagem('Este tabuleiro não possui solução.', 'erro');
    });
  }

  function comparar() {
    pararAnimacao(false);
    executarPesado('Executando os 4 algoritmos…', function () {
      var linhas = [], resultados = [];
      Object.keys(S.algoritmos).forEach(function (k) {
        var r = medir(k);
        r.chave = k;
        resultados.push(r);
        linhas.push('<tr><td>' + S.algoritmos[k].nome + '</td><td>' +
          (r.sucesso ? '<span class="sim">sim</span>' : '<span class="nao">' + (r.abortado ? 'limite' : 'não') + '</span>') +
          '</td><td>' + formatarTempo(r.tempoMedio) + '</td><td>' + fmt(r.tentativas) + '</td><td>' + fmt(r.retrocessos) +
          '</td><td>' + r.naoColoridos + '</td></tr>');
      });
      $('corpoComparacao').innerHTML = linhas.join('');
      var max = Math.max.apply(null, resultados.map(function (r) { return Math.log10(1 + r.tentativas); })) || 1;
      $('graficoComparacao').innerHTML = '<h3>Tentativas realizadas (escala logarítmica)</h3>' + resultados.map(function (r) {
        var w = Math.max(2, 100 * Math.log10(1 + r.tentativas) / max);
        return '<div class="barra-linha"><span>' + S.algoritmos[r.chave].nome + '</span><div class="barra-fundo"><div class="barra" style="width:' +
          w + '%">' + fmt(r.tentativas) + '</div></div></div>';
      }).join('');
      $('cartaoComparacao').classList.remove('oculto');
      $('cartaoComparacao').scrollIntoView({ behavior: 'smooth', block: 'start' });
      mensagem('Comparação concluída — veja a tabela abaixo.', 'ok');
    });
  }

  function dica() {
    pararAnimacao(false);
    // tenta resolver mantendo as jogadas manuais; se forem inconsistentes, usa só as pistas
    var base = estado.atual.map(function (c, v) { return estado.origem[v] === 'algoritmo' ? 0 : c; });
    var r = S.resolverDSATUR(base);
    if (!r.sucesso) r = S.resolverDSATUR(estado.pistas);
    if (!r.sucesso) return;
    var candidatos = [];
    for (var v = 0; v < 81; v++) {
      if (estado.origem[v] !== 'pista' && estado.atual[v] !== r.tabuleiro[v]) candidatos.push(v);
    }
    if (!candidatos.length) { mensagem('O tabuleiro já está completo!', 'ok'); return; }
    // prefere a célula mais "saturada" (a mais fácil de deduzir)
    candidatos.sort(function (a, b) { return sat(b) - sat(a); });
    var alvo = candidatos[0];
    estado.atual[alvo] = r.tabuleiro[alvo];
    estado.origem[alvo] = 'manual';
    renderizarTudo();
    selecionar(alvo);
    celulas[alvo].classList.remove('dica'); void celulas[alvo].offsetWidth; celulas[alvo].classList.add('dica');
    mensagem('💡 Dica: o vértice da linha ' + (S.linha(alvo) + 1) + ', coluna ' + (S.coluna(alvo) + 1) + ' recebe a cor <b>' + r.tabuleiro[alvo] + '</b>.');
    verificarFimManual();
    function sat(v) {
      var u = {};
      S.adj[v].forEach(function (w) { if (estado.atual[w]) u[estado.atual[w]] = 1; });
      return Object.keys(u).length;
    }
  }

  // ------------------------------------------------------------------
  // Animação do processo de coloração
  // ------------------------------------------------------------------
  function passosPorSegundo() {
    var v = +$('rangeVelocidade').value;
    return 2 * Math.pow(1.095, v);
  }

  function iniciarAnimacao(passos, resultado, truncado) {
    if (!passos || !passos.length) { aplicarResultado(resultado); return; }
    var anim = { passos: passos, i: 0, resultado: resultado, truncado: truncado, acumulado: 0, ultimo: performance.now(), raf: 0 };
    estado.animacao = anim;
    $('barraAnimacao').classList.remove('oculto');
    atualizarBotoes();
    mensagem('Animando o processo de coloração (' + fmt(passos.length) + ' passos' + (truncado ? ', primeiros 60 000' : '') + ')…');
    var desfeitas = [];
    function quadro(t) {
      if (estado.animacao !== anim) return;
      var dt = Math.min(100, t - anim.ultimo);
      anim.ultimo = t;
      anim.acumulado += dt / 1000 * passosPorSegundo();
      var n = Math.floor(anim.acumulado);
      anim.acumulado -= n;
      desfeitas.forEach(function (v) { celulas[v].classList.remove('desfeita'); });
      desfeitas = [];
      var tocadas = {};
      var ultimoV = -1;
      for (var k = 0; k < n && anim.i < passos.length; k++, anim.i++) {
        var p = S.decodificarPasso(passos[anim.i]);
        estado.atual[p.v] = p.c;
        estado.origem[p.v] = p.c ? 'algoritmo' : '';
        grafo.definirCor(p.v, p.c, estado.origem[p.v]);
        tocadas[p.v] = true;
        if (!p.c) desfeitas.push(p.v);
        ultimoV = p.v;
      }
      if (ultimoV >= 0) {
        Object.keys(tocadas).forEach(function (v) { atualizarCelula(+v); });
        desfeitas.forEach(function (v) { celulas[v].classList.add('desfeita'); });
        celulas.forEach(function (el) { el.classList.remove('atual'); });
        celulas[ultimoV].classList.add('atual');
        grafo.definirAtual(ultimoV);
        grafo.desenhar();
      }
      $('progressoAnim').style.width = (100 * anim.i / passos.length) + '%';
      $('txtAnim').textContent = 'Passo ' + fmt(anim.i) + ' / ' + fmt(passos.length);
      if (anim.i >= passos.length) { pararAnimacao(true); return; }
      anim.raf = requestAnimationFrame(quadro);
    }
    anim.raf = requestAnimationFrame(quadro);
  }

  function pararAnimacao(concluir) {
    var anim = estado.animacao;
    if (!anim) return;
    cancelAnimationFrame(anim.raf);
    estado.animacao = null;
    celulas.forEach(function (el) { el.classList.remove('atual', 'desfeita'); });
    grafo.definirAtual(-1);
    $('barraAnimacao').classList.add('oculto');
    atualizarBotoes();
    if (concluir) {
      aplicarResultado(anim.resultado);
      if (anim.truncado) {
        $('mensagem').innerHTML += ' <small>(A animação mostrou apenas os primeiros 60 000 passos; o resultado final é o do algoritmo completo.)</small>';
      }
    }
  }

  // ------------------------------------------------------------------
  // Modo manual
  // ------------------------------------------------------------------
  function jogar(n) {
    var v = estado.selecionado;
    if (!estado.manual || v < 0 || !estado.temTabuleiro) return;
    if (estado.origem[v] === 'pista') { mensagem('Esse vértice é uma pista (pré-colorido) e não pode ser alterado.', 'aviso'); return; }
    if (estado.animacao) return;
    estado.atual[v] = n;
    estado.origem[v] = n ? 'manual' : '';
    var lista = renderizarTudo();
    infoVertice(v);
    if (n && lista.some(function (a) { return a.u === v || a.v === v; })) {
      mensagem('Conflito: a cor ' + n + ' já está em um vértice adjacente (mesma linha, coluna ou bloco).', 'erro');
    } else {
      mensagem('');
    }
    verificarFimManual();
  }

  function verificarFimManual() {
    if (estado.atual.every(function (x) { return x; })) {
      var val = mostrarValidacao(estado.atual);
      if (val.valido) mensagem('🎉 Parabéns! Você encontrou uma coloração própria do grafo — Sudoku resolvido!', 'ok');
      else mensagem('O tabuleiro está completo, mas há ' + val.arestasConflitantes + ' aresta(s) em conflito.', 'erro');
    }
  }

  function moverSelecao(dl, dc) {
    var v = estado.selecionado < 0 ? 0 : estado.selecionado;
    var r = (S.linha(v) + dl + 9) % 9, c = (S.coluna(v) + dc + 9) % 9;
    selecionar(r * 9 + c);
    celulas[r * 9 + c].focus({ preventScroll: true });
  }

  // ------------------------------------------------------------------
  // Eventos
  // ------------------------------------------------------------------
  function configurarEventos() {
    $('rangePistas').addEventListener('input', function () { $('numPistas').value = this.value; marcarAtalho(); });
    $('numPistas').addEventListener('change', function () { lerQtdPistas(); marcarAtalho(); });
    $('atalhosPistas').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      $('numPistas').value = b.dataset.v;
      lerQtdPistas();
      marcarAtalho();
    });
    $('btnGerar').addEventListener('click', gerar);
    $('btnResolver').addEventListener('click', resolver);
    $('btnLimpar').addEventListener('click', limpar);
    $('btnUnicidade').addEventListener('click', verificarUnicidade);
    $('btnComparar').addEventListener('click', comparar);
    $('btnDica').addEventListener('click', dica);
    $('btnPular').addEventListener('click', function () { pararAnimacao(true); });

    $('selAlgoritmo').addEventListener('change', function () { $('descAlgoritmo').textContent = DESCRICOES[this.value]; });
    $('descAlgoritmo').textContent = DESCRICOES[$('selAlgoritmo').value];

    $('chkAnimar').addEventListener('change', function () { $('grupoVelocidade').classList.toggle('oculto', !this.checked); });

    $('chkManual').addEventListener('change', function () {
      estado.manual = this.checked;
      $('teclado').classList.toggle('oculto', !this.checked);
      if (this.checked) {
        mensagem('Modo manual: selecione uma célula vazia e escolha um número (teclado, setas ou botões abaixo).');
        if (estado.selecionado < 0) {
          var v = estado.origem.indexOf('');
          if (v >= 0) selecionar(v);
        }
      } else {
        mensagem('');
      }
    });
    $('teclado').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-n]');
      if (b) jogar(+b.dataset.n);
    });

    $('chkCores').addEventListener('change', function () { $('tabuleiro').classList.toggle('modo-cores', this.checked); });

    ['chkLinha', 'chkColuna', 'chkBloco'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        grafo.definirTipos({ linha: $('chkLinha').checked, coluna: $('chkColuna').checked, bloco: $('chkBloco').checked });
      });
    });
    $('selLayout').addEventListener('change', function () { grafo.definirLayout(this.value); });

    document.addEventListener('keydown', function (e) {
      var alvo = e.target;
      if (alvo && alvo.matches && alvo.matches('input, select, textarea')) return;
      if (estado.selecionado < 0 && !estado.manual) return;
      var k = e.key;
      if (/^[1-9]$/.test(k)) { jogar(+k); e.preventDefault(); }
      else if (k === '0' || k === 'Backspace' || k === 'Delete') { jogar(0); e.preventDefault(); }
      else if (k === 'ArrowUp') { moverSelecao(-1, 0); e.preventDefault(); }
      else if (k === 'ArrowDown') { moverSelecao(1, 0); e.preventDefault(); }
      else if (k === 'ArrowLeft') { moverSelecao(0, -1); e.preventDefault(); }
      else if (k === 'ArrowRight') { moverSelecao(0, 1); e.preventDefault(); }
      else if (k === 'Escape') { selecionar(-1); }
    });

    $('btnTema').addEventListener('click', function () {
      var claro = document.documentElement.getAttribute('data-tema') === 'claro';
      definirTema(claro ? 'escuro' : 'claro');
    });
  }

  function marcarAtalho() {
    var v = $('numPistas').value;
    $('atalhosPistas').querySelectorAll('button').forEach(function (b) { b.classList.toggle('ativo', b.dataset.v === v); });
  }

  function definirTema(t) {
    if (t === 'claro') document.documentElement.setAttribute('data-tema', 'claro');
    else document.documentElement.removeAttribute('data-tema');
    document.querySelector('meta[name=theme-color]').setAttribute('content', t === 'claro' ? '#f3f4fb' : '#0e1120');
    try { localStorage.setItem('sudoku-tema', t); } catch (e) { /* ignorado */ }
    if (grafo) grafo.desenhar();
  }

  // ------------------------------------------------------------------
  // Inicialização
  // ------------------------------------------------------------------
  function iniciar() {
    var tema = null;
    try { tema = localStorage.getItem('sudoku-tema'); } catch (e) { /* ignorado */ }
    if (!tema && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) tema = 'claro';
    definirTema(tema || 'escuro');

    construirTabuleiro();
    construirPaleta();
    grafo = new VisualizadorGrafo($('canvasGrafo'), {
      onSelecionar: function (v) { selecionar(v === estado.selecionado ? -1 : v); },
      onHover: function (v) { estado.hover = v; infoVertice(v >= 0 ? v : estado.selecionado); }
    });
    configurarEventos();
    marcarAtalho();
    atualizarBotoes();
    atualizarUnicidadeStat();
    renderizarTudo();
    // gera um primeiro tabuleiro para a página não começar vazia
    gerar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
