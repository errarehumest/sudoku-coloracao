/*
 * grafo-view.js — Desenho interativo do grafo do Sudoku em <canvas>.
 * 81 vértices, 810 arestas; vértices coloridos de acordo com o número
 * da célula (cor do vértice). Suporta 3 disposições com transição suave.
 */
(function (global) {
  'use strict';
  var S = global.SudokuGrafo;

  var COR_VERTICE = ['#64748b', '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#a0522d'];
  var COR_TIPO = { linha: '96,165,250', coluna: '251,146,60', bloco: '74,222,128' };

  function posicoesTabuleiro() {
    var m = 0.05, gapBloco = 0.35;
    var w = (1 - 2 * m) / (9 + 2 * gapBloco);
    var p = [];
    for (var v = 0; v < 81; v++) {
      var r = S.linha(v), c = S.coluna(v);
      p.push({
        x: m + (c + 0.5 + Math.floor(c / 3) * gapBloco) * w,
        y: m + (r + 0.5 + Math.floor(r / 3) * gapBloco) * w
      });
    }
    return { p: p, raio: w * 0.3, curva: 0.3 };
  }

  function posicoesCircular() {
    var p = new Array(81);
    for (var v = 0; v < 81; v++) {
      var r = S.linha(v), c = S.coluna(v);
      var idx = S.bloco(v) * 9 + (r % 3) * 3 + (c % 3);
      var ang = -Math.PI / 2 + (2 * Math.PI * idx) / 81;
      p[v] = { x: 0.5 + 0.44 * Math.cos(ang), y: 0.5 + 0.44 * Math.sin(ang) };
    }
    return { p: p, raio: 0.0125, curva: 0 };
  }

  function posicoesBlocos() {
    var p = new Array(81);
    for (var v = 0; v < 81; v++) {
      var r = S.linha(v), c = S.coluna(v);
      var br = Math.floor(r / 3), bc = Math.floor(c / 3);
      var cx = 0.5 + (bc - 1) * 0.315, cy = 0.5 + (br - 1) * 0.315;
      var k = (r % 3) * 3 + (c % 3);
      var ang = -Math.PI / 2 + (2 * Math.PI * k) / 9;
      p[v] = { x: cx + 0.105 * Math.cos(ang), y: cy + 0.105 * Math.sin(ang) };
    }
    return { p: p, raio: 0.019, curva: 0.1 };
  }

  var LAYOUTS = { tabuleiro: posicoesTabuleiro, circular: posicoesCircular, blocos: posicoesBlocos };

  function VisualizadorGrafo(canvas, opcoes) {
    opcoes = opcoes || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cores = new Array(81).fill(0);
    this.origem = new Array(81).fill('');
    this.selecionado = -1;
    this.hover = -1;
    this.atual = -1;
    this.arestasConflito = [];
    this.tipos = { linha: true, coluna: true, bloco: true };
    this.onSelecionar = opcoes.onSelecionar || function () {};
    this.onHover = opcoes.onHover || function () {};
    this.nomeLayout = 'tabuleiro';
    var L = LAYOUTS.tabuleiro();
    this.pos = L.p.map(function (q) { return { x: q.x, y: q.y }; });
    this.raio = L.raio;
    this.curva = L.curva;
    this.transicao = null;
    this.pendente = false;
    this.largura = 0;
    this._configurarEventos();
    this._redimensionar();
  }

  VisualizadorGrafo.prototype._configurarEventos = function () {
    var self = this;
    if (global.ResizeObserver) {
      new ResizeObserver(function () { self._redimensionar(); }).observe(this.canvas.parentElement);
    } else {
      global.addEventListener('resize', function () { self._redimensionar(); });
    }
    this.canvas.addEventListener('pointermove', function (e) {
      var v = self._acertar(e);
      if (v !== self.hover) { self.hover = v; self.onHover(v); self.desenhar(); }
    });
    this.canvas.addEventListener('pointerleave', function () {
      if (self.hover !== -1) { self.hover = -1; self.onHover(-1); self.desenhar(); }
    });
    this.canvas.addEventListener('click', function (e) {
      var v = self._acertar(e);
      self.onSelecionar(v);
    });
  };

  VisualizadorGrafo.prototype._redimensionar = function () {
    var dpr = global.devicePixelRatio || 1;
    var w = this.canvas.clientWidth;
    if (!w) return;
    this.largura = w;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(w * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.desenhar();
  };

  VisualizadorGrafo.prototype._acertar = function (e) {
    var ret = this.canvas.getBoundingClientRect();
    var x = (e.clientX - ret.left) / ret.width;
    var y = (e.clientY - ret.top) / ret.height;
    var melhor = -1, melhorD = Infinity;
    var lim = Math.max(this.raio * 1.8, 0.022);
    for (var v = 0; v < 81; v++) {
      var dx = this.pos[v].x - x, dy = this.pos[v].y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < melhorD) { melhorD = d; melhor = v; }
    }
    return melhorD <= lim ? melhor : -1;
  };

  VisualizadorGrafo.prototype.definirLayout = function (nome) {
    if (!LAYOUTS[nome]) return;
    this.nomeLayout = nome;
    var L = LAYOUTS[nome]();
    var self = this;
    this.transicao = {
      de: this.pos.map(function (q) { return { x: q.x, y: q.y }; }),
      para: L.p,
      raioDe: this.raio, raioPara: L.raio,
      curvaDe: this.curva, curvaPara: L.curva,
      inicio: performance.now(), dur: 700
    };
    var passo = function (t) {
      var tr = self.transicao;
      if (!tr) return;
      var k = Math.max(0, Math.min(1, (t - tr.inicio) / tr.dur));
      var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      for (var v = 0; v < 81; v++) {
        self.pos[v].x = tr.de[v].x + (tr.para[v].x - tr.de[v].x) * e;
        self.pos[v].y = tr.de[v].y + (tr.para[v].y - tr.de[v].y) * e;
      }
      self.raio = tr.raioDe + (tr.raioPara - tr.raioDe) * e;
      self.curva = tr.curvaDe + (tr.curvaPara - tr.curvaDe) * e;
      self._desenharAgora();
      if (k < 1) requestAnimationFrame(passo); else self.transicao = null;
    };
    requestAnimationFrame(passo);
    // garantia: se o navegador suspender os quadros (aba/elemento fora da tela),
    // conclui a transição mesmo assim
    var tr0 = this.transicao;
    setTimeout(function () {
      if (self.transicao === tr0) {
        self.transicao = null;
        for (var v = 0; v < 81; v++) { self.pos[v].x = L.p[v].x; self.pos[v].y = L.p[v].y; }
        self.raio = L.raio; self.curva = L.curva;
        self._desenharAgora();
      }
    }, 1200);
  };

  VisualizadorGrafo.prototype.definirCores = function (cores, origem) {
    this.cores = cores.slice();
    if (origem) this.origem = origem.slice();
    this.desenhar();
  };

  VisualizadorGrafo.prototype.definirCor = function (v, c, origem) {
    this.cores[v] = c;
    if (origem !== undefined) this.origem[v] = origem;
  };

  VisualizadorGrafo.prototype.definirSelecionado = function (v) { this.selecionado = v; this.desenhar(); };
  VisualizadorGrafo.prototype.definirHover = function (v) { this.hover = v; this.desenhar(); };
  VisualizadorGrafo.prototype.definirAtual = function (v) { this.atual = v; };
  VisualizadorGrafo.prototype.definirConflitos = function (lista) { this.arestasConflito = lista || []; this.desenhar(); };
  VisualizadorGrafo.prototype.definirTipos = function (tipos) { this.tipos = tipos; this.desenhar(); };

  VisualizadorGrafo.prototype.desenhar = function () {
    if (this.pendente || this.transicao) return;
    var self = this;
    this.pendente = true;
    requestAnimationFrame(function () { self.pendente = false; self._desenharAgora(); });
  };

  VisualizadorGrafo.prototype._caminhoAresta = function (ctx, a, W) {
    var p = this.pos[a.u], q = this.pos[a.v];
    var x1 = p.x * W, y1 = p.y * W, x2 = q.x * W, y2 = q.y * W;
    ctx.moveTo(x1, y1);
    var curvar = false;
    if (this.curva > 0.001) {
      if (this.nomeLayout === 'blocos') curvar = S.bloco(a.u) !== S.bloco(a.v);
      else curvar = a.tipo !== 'bloco';
    }
    if (curvar) {
      var dx = x2 - x1, dy = y2 - y1;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      // deslocamento limitado: arcos longos não invadem as linhas vizinhas
      var k = Math.min(this.curva, (this.nomeLayout === 'tabuleiro' ? 0.11 : 0.2) * W / dist);
      var mx = (x1 + x2) / 2 - dy * k, my = (y1 + y2) / 2 + dx * k;
      ctx.quadraticCurveTo(mx, my, x2, y2);
    } else {
      ctx.lineTo(x2, y2);
    }
  };

  VisualizadorGrafo.prototype._desenharAgora = function () {
    var ctx = this.ctx, W = this.largura;
    if (!W) return;
    ctx.clearRect(0, 0, W, W);
    var arestas = S.grafo.arestas;
    var foco = this.hover >= 0 ? this.hover : this.selecionado;
    var claro = document.documentElement.getAttribute('data-tema') === 'claro';
    var alfaBase = foco >= 0 ? (claro ? 0.07 : 0.06) : (claro ? 0.22 : 0.2);
    var self = this;

    // 1) arestas agrupadas por tipo
    ['linha', 'coluna', 'bloco'].forEach(function (tipo) {
      if (!self.tipos[tipo]) return;
      ctx.beginPath();
      for (var k = 0; k < arestas.length; k++) {
        var a = arestas[k];
        if (a.tipo === tipo) self._caminhoAresta(ctx, a, W);
      }
      ctx.strokeStyle = 'rgba(' + COR_TIPO[tipo] + ',' + alfaBase + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // 2) arestas do vértice em foco
    var vizinhos = null;
    if (foco >= 0) {
      vizinhos = {};
      ['linha', 'coluna', 'bloco'].forEach(function (tipo) {
        if (!self.tipos[tipo]) return;
        ctx.beginPath();
        for (var k = 0; k < arestas.length; k++) {
          var a = arestas[k];
          if (a.tipo === tipo && (a.u === foco || a.v === foco)) self._caminhoAresta(ctx, a, W);
        }
        ctx.strokeStyle = 'rgba(' + COR_TIPO[tipo] + ',0.95)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      });
      S.adj[foco].forEach(function (w) { vizinhos[w] = true; });
    }

    // 3) arestas em conflito (mesma cor nas duas pontas)
    if (this.arestasConflito.length) {
      ctx.beginPath();
      for (var k = 0; k < this.arestasConflito.length; k++) this._caminhoAresta(ctx, this.arestasConflito[k], W);
      ctx.strokeStyle = 'rgba(244,63,94,0.95)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 4) vértices
    var R = Math.max(3, this.raio * W);
    var mostrarRotulo = R >= 7.5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(R * 1.05) + 'px "Segoe UI", system-ui, sans-serif';
    for (var v = 0; v < 81; v++) {
      var p = this.pos[v], x = p.x * W, y = p.y * W;
      var c = this.cores[v];
      var esmaecer = foco >= 0 && v !== foco && !vizinhos[v];
      ctx.globalAlpha = esmaecer ? 0.35 : 1;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      if (c > 0) {
        ctx.fillStyle = COR_VERTICE[c];
        ctx.fill();
      } else {
        ctx.fillStyle = claro ? 'rgba(100,116,139,0.18)' : 'rgba(100,116,139,0.28)';
        ctx.fill();
        ctx.strokeStyle = claro ? 'rgba(71,85,105,0.6)' : 'rgba(148,163,184,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      if (this.origem[v] === 'pista') {
        ctx.strokeStyle = claro ? '#111530' : '#ffffff';
        ctx.lineWidth = Math.max(1.5, R * 0.22);
        ctx.stroke();
      }
      if (mostrarRotulo && c > 0) {
        ctx.fillStyle = '#fff';
        ctx.fillText(String(c), x, y + 0.5);
      }
      ctx.globalAlpha = 1;
    }

    // 5) destaques
    function anel(v, cor, extra, larg) {
      var p = self.pos[v];
      ctx.beginPath();
      ctx.arc(p.x * W, p.y * W, R + extra, 0, Math.PI * 2);
      ctx.strokeStyle = cor;
      ctx.lineWidth = larg;
      ctx.stroke();
    }
    if (foco >= 0) anel(foco, '#22d3ee', 3, 3);
    if (this.selecionado >= 0 && this.selecionado !== foco) anel(this.selecionado, 'rgba(34,211,238,.6)', 3, 2);
    if (this.atual >= 0) {
      anel(this.atual, '#22d3ee', 4, 3);
      anel(this.atual, 'rgba(34,211,238,.35)', 9, 4);
    }
  };

  VisualizadorGrafo.COR_VERTICE = COR_VERTICE;
  global.VisualizadorGrafo = VisualizadorGrafo;
})(window);
