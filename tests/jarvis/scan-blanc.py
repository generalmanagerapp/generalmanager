# Analyse des photos du scan (scan-blanc.mjs) : écran « blanc » = une seule couleur couvre presque toute l'image,
# ou contraste du texte quasi nul. Usage : python3 tests/jarvis/scan-blanc.py [dossier]
import json, glob, sys, os
from collections import Counter
from PIL import Image
d = sys.argv[1] if len(sys.argv) > 1 else "/tmp/scan"
res = []
for f in sorted(glob.glob(d + "/resultats_*.json")): res += json.load(open(f))
def dominant(path):
    im = Image.open(path).convert("RGB"); im.thumbnail((120, 120))
    px = [(r // 12, g // 12, b // 12) for r, g, b in im.getdata()]
    c = Counter(px); col, n = c.most_common(1)[0]
    return n / len(px), tuple(v * 12 for v in col)
blancs, contr, erreurs, vides = [], [], [], []
for r in res:
    if r.get("err"): erreurs.append(r); continue
    if r.get("erreurs"): erreurs.append(r)
    if r.get("img") and os.path.exists(r["img"]):
        part, col = dominant(r["img"]); r["part"], r["col"] = part, col
        if part > 0.93: blancs.append(r)
    if (r.get("nt") or 0) < 15: vides.append(r)
    if r.get("nbad", 0) >= 1: contr.append(r)
print(len(res), "écrans analysés")
print("\n== Presque uniformes (>93 % d'une couleur) :", len(blancs))
for r in blancs[:40]: print("  ", r["nom"], r["lib"], round(r["part"] * 100), "%", r["col"], os.path.basename(r["img"]))
print("\n== Écran sans texte :", len(vides))
for r in vides[:20]: print("  ", r["nom"], r["lib"], r.get("ecran"), os.path.basename(r.get("img", "")))
print("\n== Erreurs JS / actions impossibles :", len(erreurs))
for r in erreurs[:20]: print("  ", r["nom"], r["lib"], r.get("err") or r.get("erreurs"))
g = {}
for r in contr:
    for b in r["bad"]:
        k = (b["el"], b["txt"], b["col"], b["bg"]); g.setdefault(k, []).append(r["nom"] + "/" + r["lib"])
print("\n== Texte quasi invisible (contraste < 1,5), regroupé :", len(g))
for k, v in sorted(g.items(), key=lambda x: -len(x[1]))[:40]: print("  ", len(v), "×", k, "ex:", v[0])
