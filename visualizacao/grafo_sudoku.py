"""
grafo_sudoku.py — Visualizações estáticas do grafo do Sudoku com NetworkX e Matplotlib.

Gera, na pasta ./imagens:
  1. grafo_completo.png      – os 81 vértices e 810 arestas na disposição do tabuleiro
  2. vizinhanca.png          – um vértice e seus 20 vizinhos (linha, coluna e bloco)
  3. grafo_circular.png      – disposição circular agrupada por blocos (cliques K9)
  4. antes_depois.png        – pré-coloração (pistas) e coloração própria final
  5. grau_saturacao.png      – mapa do grau de saturação DSATUR no estado inicial
  6. comparacao.png          – tentativas de cada algoritmo (escala log)

Uso:
    pip install networkx matplotlib
    python grafo_sudoku.py [quantidade_de_pistas]
"""
import os
import random
import sys
import time

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, Patch
import networkx as nx

CORES = ["#cbd5e1", "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
         "#3b82f6", "#8b5cf6", "#ec4899", "#a0522d"]
COR_TIPO = {"linha": "#60a5fa", "coluna": "#fb923c", "bloco": "#4ade80"}
PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "imagens")


# ----------------------------------------------------------------------
# Modelagem: G = (V, E)
# ----------------------------------------------------------------------
def construir_grafo():
    G = nx.Graph()
    for v in range(81):
        G.add_node(v, linha=v // 9, coluna=v % 9, bloco=(v // 27) * 3 + (v % 9) // 3)
    for u in range(81):
        for v in range(u + 1, 81):
            a, b = G.nodes[u], G.nodes[v]
            if a["linha"] == b["linha"]:
                G.add_edge(u, v, tipo="linha")
            elif a["coluna"] == b["coluna"]:
                G.add_edge(u, v, tipo="coluna")
            elif a["bloco"] == b["bloco"]:
                G.add_edge(u, v, tipo="bloco")
    return G


# ----------------------------------------------------------------------
# DSATUR com retrocesso (mesma lógica da aplicação web)
# ----------------------------------------------------------------------
def dsatur(G, pistas, estatisticas=None, cores_aleatorias=False):
    cor = list(pistas)
    est = estatisticas if estatisticas is not None else {}
    est.setdefault("tentativas", 0)
    est.setdefault("retrocessos", 0)

    def proibidas(v):
        return {cor[w] for w in G[v] if cor[w]}

    def escolher():
        melhor, chave = None, None
        for v in G:
            if cor[v]:
                continue
            p = proibidas(v)
            if len(p) == 9:
                return -2
            grau = sum(1 for w in G[v] if not cor[w])
            k = (len(p), grau)
            if chave is None or k > chave:
                melhor, chave = v, k
        return -1 if melhor is None else melhor

    def rec():
        v = escolher()
        if v == -1:
            return True
        if v == -2:
            return False
        livres = [c for c in range(1, 10) if c not in proibidas(v)]
        if cores_aleatorias:
            random.shuffle(livres)
        for c in livres:
            est["tentativas"] += 1
            cor[v] = c
            if rec():
                return True
            cor[v] = 0
            est["retrocessos"] += 1
        return False

    ok = rec()
    return cor if ok else None


def sequencial(G, pistas, est, limite=3_000_000):
    cor = list(pistas)
    ordem = [v for v in G if not cor[v]]
    est.update(tentativas=0, retrocessos=0)

    def rec(i):
        if i == len(ordem):
            return True
        v = ordem[i]
        usadas = {cor[w] for w in G[v]}
        for c in range(1, 10):
            if c in usadas:
                continue
            est["tentativas"] += 1
            if est["tentativas"] > limite:
                raise TimeoutError
            cor[v] = c
            if rec(i + 1):
                return True
            cor[v] = 0
            est["retrocessos"] += 1
        return False

    try:
        return cor if rec(0) else None
    except TimeoutError:
        return None


def guloso(G, pistas, ordem_dsatur, est):
    cor = list(pistas)
    est.update(tentativas=0, retrocessos=0)
    sem_cor = set()
    if ordem_dsatur:
        while True:
            cand = [v for v in G if not cor[v] and v not in sem_cor]
            if not cand:
                break
            v = max(cand, key=lambda x: (len({cor[w] for w in G[x] if cor[w]}),
                                         sum(1 for w in G[x] if not cor[w])))
            est["tentativas"] += 1
            livres = [c for c in range(1, 10) if c not in {cor[w] for w in G[v]}]
            if livres:
                cor[v] = livres[0]
            else:
                sem_cor.add(v)
    else:
        ordem = sorted((v for v in G if not cor[v]), key=lambda x: -sum(1 for w in G[x] if not cor[w]))
        for v in ordem:
            est["tentativas"] += 1
            livres = [c for c in range(1, 10) if c not in {cor[w] for w in G[v]}]
            if livres:
                cor[v] = livres[0]
    return cor


def coloracao_propria(G, cor):
    return all(cor[v] for v in G) and all(cor[u] != cor[v] for u, v in G.edges)


def gerar_tabuleiro(G, qtd):
    completo = dsatur(G, [0] * 81, cores_aleatorias=True)
    pos = list(range(81))
    random.shuffle(pos)
    tab = list(completo)
    for v in pos[: 81 - qtd]:
        tab[v] = 0
    return tab


# ----------------------------------------------------------------------
# Disposições
# ----------------------------------------------------------------------
def pos_tabuleiro():
    p = {}
    for v in range(81):
        r, c = v // 9, v % 9
        p[v] = (c + (c // 3) * 0.35, -(r + (r // 3) * 0.35))
    return p


def pos_circular():
    import math
    p = {}
    for v in range(81):
        r, c = v // 9, v % 9
        idx = ((r // 3) * 3 + c // 3) * 9 + (r % 3) * 3 + c % 3
        ang = math.pi / 2 - 2 * math.pi * idx / 81
        p[v] = (math.cos(ang), math.sin(ang))
    return p


def desenhar_arestas(ax, G, pos, arestas, curvar, alpha, largura):
    for u, v in arestas:
        tipo = G.edges[u, v]["tipo"]
        dist = ((pos[u][0] - pos[v][0]) ** 2 + (pos[u][1] - pos[v][1]) ** 2) ** 0.5
        rad = min(0.3, 1.1 / dist) if (curvar and tipo != "bloco") else 0.0
        ax.add_patch(FancyArrowPatch(pos[u], pos[v], connectionstyle=f"arc3,rad={rad}",
                                     arrowstyle="-", color=COR_TIPO[tipo], alpha=alpha,
                                     linewidth=largura, zorder=1))


def desenhar_vertices(ax, G, pos, cor, pistas, tamanho=330, rotulos=True, destaque=None, esmaecer=None):
    for v in G:
        x, y = pos[v]
        a = 0.25 if (esmaecer and v in esmaecer) else 1.0
        ax.scatter([x], [y], s=tamanho, c=CORES[cor[v]], alpha=a, zorder=3,
                   edgecolors="#111530" if pistas[v] else "#64748b",
                   linewidths=2.6 if pistas[v] else 0.8)
        if rotulos and cor[v]:
            ax.text(x, y, str(cor[v]), ha="center", va="center", fontsize=8.5,
                    fontweight="bold", color="white", alpha=a, zorder=4)
    if destaque is not None:
        x, y = pos[destaque]
        ax.scatter([x], [y], s=tamanho * 2.6, facecolors="none", edgecolors="#0891b2", linewidths=3, zorder=5)


def legenda_arestas(ax):
    ax.legend(handles=[Patch(color=COR_TIPO[t], label=f"aresta de {t}") for t in COR_TIPO],
              loc="upper center", bbox_to_anchor=(0.5, 0.02), ncol=3, frameon=False, fontsize=10)


def salvar(fig, nome):
    os.makedirs(PASTA, exist_ok=True)
    caminho = os.path.join(PASTA, nome)
    fig.savefig(caminho, dpi=150, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print("gerado:", caminho)


# ----------------------------------------------------------------------
# Figuras
# ----------------------------------------------------------------------
def main():
    qtd = int(sys.argv[1]) if len(sys.argv) > 1 else 25
    random.seed(2026)
    G = construir_grafo()
    print(f"|V| = {G.number_of_nodes()}, |E| = {G.number_of_edges()}, "
          f"graus = {set(d for _, d in G.degree())}")

    pistas = gerar_tabuleiro(G, qtd)
    est = {}
    t0 = time.perf_counter()
    solucao = dsatur(G, pistas, est)
    dt = (time.perf_counter() - t0) * 1000
    print(f"DSATUR: {est['tentativas']} tentativas, {est['retrocessos']} retrocessos, {dt:.2f} ms, "
          f"válida = {coloracao_propria(G, solucao)}")

    pt = pos_tabuleiro()

    # 1) grafo completo
    fig, ax = plt.subplots(figsize=(10, 10.6))
    desenhar_arestas(ax, G, pt, G.edges, True, 0.22, 0.8)
    desenhar_vertices(ax, G, pt, solucao, pistas)
    ax.set_title("Grafo do Sudoku: 81 vértices, 810 arestas, coloração própria com 9 cores\n"
                 "(contorno escuro = pista / vértice pré-colorido)", fontsize=13)
    legenda_arestas(ax)
    ax.set_aspect("equal"); ax.axis("off")
    salvar(fig, "grafo_completo.png")

    # 2) vizinhança de um vértice
    v0 = 40
    viz = set(G[v0])
    fig, ax = plt.subplots(figsize=(9, 9.6))
    desenhar_arestas(ax, G, pt, [e for e in G.edges if v0 not in e], True, 0.05, 0.6)
    desenhar_arestas(ax, G, pt, list(G.edges(v0)), True, 0.95, 2.2)
    resto = set(G) - viz - {v0}
    desenhar_vertices(ax, G, pt, solucao, pistas, destaque=v0, esmaecer=resto)
    ax.set_title(f"Vizinhança do vértice v{v0} (linha 5, coluna 5): grau 20 = 8 + 8 + 4", fontsize=13)
    legenda_arestas(ax)
    ax.set_aspect("equal"); ax.axis("off")
    salvar(fig, "vizinhanca.png")

    # 3) circular
    pc = pos_circular()
    fig, ax = plt.subplots(figsize=(10, 10.6))
    desenhar_arestas(ax, G, pc, G.edges, False, 0.16, 0.6)
    desenhar_vertices(ax, G, pc, solucao, pistas, tamanho=170, rotulos=True)
    ax.set_title("Disposição circular agrupada por blocos: cada bloco é uma clique K9", fontsize=13)
    legenda_arestas(ax)
    ax.set_aspect("equal"); ax.axis("off")
    salvar(fig, "grafo_circular.png")

    # 4) antes e depois (tabuleiro)
    fig, axs = plt.subplots(1, 2, figsize=(13, 6.6))
    for ax, tab, titulo in ((axs[0], pistas, f"Pré-coloração: {qtd} pistas"),
                            (axs[1], solucao, "Coloração própria encontrada (DSATUR)")):
        for v in range(81):
            r, c = v // 9, v % 9
            ax.add_patch(plt.Rectangle((c, 8 - r), 1, 1, facecolor=CORES[tab[v]] if tab[v] else "white",
                                       alpha=1 if pistas[v] else (0.75 if tab[v] else 1),
                                       edgecolor="#94a3b8", linewidth=0.6))
            if tab[v]:
                ax.text(c + 0.5, 8 - r + 0.5, str(tab[v]), ha="center", va="center",
                        fontsize=15, fontweight="bold" if pistas[v] else "normal", color="white")
        for k in range(0, 10, 3):
            ax.plot([k, k], [0, 9], color="#111530", linewidth=2.5)
            ax.plot([0, 9], [k, k], color="#111530", linewidth=2.5)
        ax.set_xlim(-0.1, 9.1); ax.set_ylim(-0.1, 9.1); ax.set_aspect("equal"); ax.axis("off")
        ax.set_title(titulo, fontsize=13)
    salvar(fig, "antes_depois.png")

    # 5) grau de saturação inicial
    fig, ax = plt.subplots(figsize=(6.6, 6.6))
    for v in range(81):
        r, c = v // 9, v % 9
        if pistas[v]:
            ax.add_patch(plt.Rectangle((c, 8 - r), 1, 1, facecolor="#e2e8f0", edgecolor="#94a3b8"))
            ax.text(c + 0.5, 8 - r + 0.5, str(pistas[v]), ha="center", va="center", fontsize=13, fontweight="bold")
        else:
            s = len({pistas[w] for w in G[v] if pistas[w]})
            ax.add_patch(plt.Rectangle((c, 8 - r), 1, 1, facecolor=plt.cm.magma_r(s / 9), edgecolor="#94a3b8"))
            ax.text(c + 0.5, 8 - r + 0.5, str(s), ha="center", va="center", fontsize=11,
                    color="white" if s > 4 else "black")
    for k in range(0, 10, 3):
        ax.plot([k, k], [0, 9], color="#111530", linewidth=2.5)
        ax.plot([0, 9], [k, k], color="#111530", linewidth=2.5)
    ax.set_xlim(-0.1, 9.1); ax.set_ylim(-0.1, 9.1); ax.set_aspect("equal"); ax.axis("off")
    ax.set_title("Grau de saturação inicial de cada vértice vazio\n(o DSATUR começa pelos mais escuros)", fontsize=12)
    salvar(fig, "grau_saturacao.png")

    # 6) comparação de algoritmos
    resultados = []
    for nome, fn in (("DSATUR +\nretrocesso", lambda e: dsatur(G, pistas, e)),
                     ("Retrocesso\nsequencial", lambda e: sequencial(G, pistas, e)),
                     ("DSATUR\nguloso", lambda e: guloso(G, pistas, True, e)),
                     ("Welsh-Powell\nguloso", lambda e: guloso(G, pistas, False, e))):
        e = {}
        t0 = time.perf_counter()
        cor = fn(e)
        dt = (time.perf_counter() - t0) * 1000
        ok = cor is not None and coloracao_propria(G, cor)
        resultados.append((nome, e["tentativas"], dt, ok))
        print(f"{nome.replace(chr(10), ' '):28s} tentativas={e['tentativas']:>9}  tempo={dt:9.2f} ms  resolveu={ok}")
    fig, ax = plt.subplots(figsize=(9, 4.8))
    nomes = [r[0] for r in resultados]
    barras = ax.bar(nomes, [max(1, r[1]) for r in resultados],
                    color=["#10b981" if r[3] else "#f43f5e" for r in resultados])
    ax.set_yscale("log")
    ax.set_ylabel("tentativas (escala log)")
    ax.set_title(f"Comparação dos algoritmos no mesmo tabuleiro ({qtd} pistas) — verde = resolveu")
    for b, r in zip(barras, resultados):
        ax.text(b.get_x() + b.get_width() / 2, b.get_height() * 1.15, f"{r[1]:,}".replace(",", ".") + f"\n{r[2]:.1f} ms",
                ha="center", va="bottom", fontsize=9)
    ax.set_ylim(top=max(r[1] for r in resultados) * 12)
    ax.spines[["top", "right"]].set_visible(False)
    salvar(fig, "comparacao.png")


if __name__ == "__main__":
    main()
