"""
Monta a pasta publicada no GitHub Pages (padrão: _site/).

- site/      vai para a raiz do endereço
- estoque/   vai para /estoque/

O estoque/index.html é escrito para o claude.ai, que coloca sozinho a "moldura"
da página (doctype, cabeçalho e a instrução de tela do celular). Fora do Claude
essa moldura não existe, e sem ela o celular desenha a página com 980px de
largura e encolhe tudo. Aqui a moldura é montada igual à do Claude.

Uso: python3 scripts/montar-site.py [pasta_de_saida]
"""
import shutil
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "_site"

# Igual ao que o claude.ai põe em volta da página
CABECALHO = (
    '<!doctype html><html lang="pt-BR"><head>'
    '<meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    "<style>"
    ":root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}"
    "body{margin:0}img{max-width:100%}[hidden]{display:none!important}"
    "</style>"
)


def emoldurar(html: str) -> str:
    # Título, metas e links do topo do arquivo vão para o cabeçalho
    corte = html.index("<style>")
    topo, resto = html[:corte], html[corte:]
    return CABECALHO + topo.strip() + "</head><body>" + resto + "</body></html>\n"


def main() -> None:
    if SAIDA.exists():
        shutil.rmtree(SAIDA)
    shutil.copytree(RAIZ / "site", SAIDA)
    destino = SAIDA / "estoque"
    destino.mkdir()
    origem = RAIZ / "estoque"
    (destino / "index.html").write_text(emoldurar((origem / "index.html").read_text(encoding="utf-8")), encoding="utf-8")
    for nome in ("firebase-config.js", "firebase-messaging-sw.js", "manifest.webmanifest"):
        shutil.copy2(origem / nome, destino / nome)
    shutil.copytree(origem / "img", destino / "img")
    (SAIDA / ".nojekyll").touch()
    print(f"Pronto: {SAIDA}")


if __name__ == "__main__":
    main()
