import sys, json
from py_mini_racer import MiniRacer

src = open(r'C:\Users\eriks\.gemini\antigravity\scratch\sudoku-coloracao\js\solver.js', encoding='utf-8').read()
ctx = MiniRacer()
ctx.eval(src)

test = r"""
(function(){
var S = globalThis.SudokuGrafo, out = {};
out.arestas = S.grafo.arestas.length;
out.graus = S.adj.every(function(a){return a.length===20;});
// 17 pistas conhecido
var p17 = S.lerTexto('000000010400000000020000000000050407008000300001090000300400200050100000000806000');
var esc = S.lerTexto('100007090030020008009600500005300900010080002600004000300000010040000007007000300'); // AI Escargot
out.casos = [];
[['p17',p17],['escargot',esc]].forEach(function(par){
  Object.keys(S.algoritmos).forEach(function(k){
    var r = S.algoritmos[k].fn(par[1], {limiteTempoMs: 20000});
    var val = S.validarSolucao(r.tabuleiro, par[1]);
    out.casos.push([par[0], k, r.sucesso, val.valido, r.tentativas, r.retrocessos, Math.round(r.tempoMs), r.naoColoridos, r.abortado]);
  });
  out[par[0]+'_unic'] = S.contarSolucoes(par[1], 2).quantidade;
});
// geração
out.ger = [];
[17, 25, 40, 81].forEach(function(n){
  var g = S.gerarTabuleiro(n);
  var r = S.resolverDSATUR(g.tabuleiro, {gravarPassos:true});
  out.ger.push([n, g.pistas, S.conflitos(g.tabuleiro).length, r.sucesso, S.validarSolucao(r.tabuleiro, g.tabuleiro).valido, r.tentativas, r.passos.length, Math.round(r.tempoMs*1000)/1000]);
});
var gu = S.gerarTabuleiro(22, {unica:true});
out.unica = [gu.pistas, S.contarSolucoes(gu.tabuleiro, 2).quantidade, Math.round(gu.tempoMs)];
// conflito
var bad = p17.slice(); bad[0]=1; bad[1]=1;
out.bad = S.resolverDSATUR(bad).mensagem;
return JSON.stringify(out);
})()
"""
res = json.loads(ctx.eval(test, timeout=200000))
for k, v in res.items():
    if k == 'casos':
        for c in v: print(c)
    else:
        print(k, v)
