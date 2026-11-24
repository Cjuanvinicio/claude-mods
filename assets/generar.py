#!/usr/bin/env python3 -I
"""Genera logo.svg, banner-oscuro.svg y banner-claro.svg de claude-mods.
La paleta oscura sale de INK en usage-monitor/hooks/svg.ts; la clara es su equivalente AA.
Uso: python3 -I assets/generar.py   (desde la raíz del repo)
La captura del panel se genera aparte con assets/generar-panel.ts (ver DISENO.md)."""
import math, pathlib, xml.etree.ElementTree as ET

AQUI = pathlib.Path(__file__).resolve().parent
SANS = "Inter, 'Segoe UI', system-ui, sans-serif"
MONO = "'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace"

P = {
 "oscuro": dict(bg="#0f1115", card="#16181d", track="#262a31", line="#1c1f25", text="#f3f4f6",
                soft="#d1d5db", dim="#8b9099", green="#34d399", amber="#fbbf24", violet="#a78bfa",
                cyan="#22d3ee", pink="#f472b6", pill_text="#34d399"),
 "claro":  dict(bg="#f6f7f9", card="#ffffff", track="#dfe3e9", line="#e6e9ee", text="#14161a",
                soft="#3b4048", dim="#5a6069", green="#0e8a61", amber="#b25e00", violet="#6a4bd8",
                cyan="#0a7f99", pink="#c2377f", pill_text="#0a6b4a"),
}
PLACA = dict(bg="#0f1115", card="#16181d", track="#262a31", line="#22252b", text="#f3f4f6", soft="#d1d5db",
             green="#34d399", amber="#fbbf24", violet="#a78bfa")

def lum(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def cr(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + .05) / (lb + .05)

def arco(cx, cy, r, pct, color, w, track):
    L = 2 * math.pi * r
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{track}" stroke-width="{w}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{color}" stroke-width="{w}" '
            f'stroke-linecap="round" stroke-dasharray="{L*pct/100:.2f} {L:.2f}" transform="rotate(-90 {cx} {cy})"/>')

def mini(cx, cy, k, c, bg):
    """El motivo: tres anillos (5 h, 7 días, contexto), prompt en el centro y punto de 'en vivo'.
    k = escala respecto a radios 130/98/66 con trazo 18 (tamaño banner)."""
    s = k
    o = arco(cx, cy, 130 * s, 38, c["green"], 18 * s, c["track"])
    o += arco(cx, cy, 98 * s, 71, c["amber"], 18 * s, c["track"])
    o += arco(cx, cy, 66 * s, 54, c["violet"], 18 * s, c["track"])
    o += f'<circle cx="{cx}" cy="{cy}" r="{48*s:.1f}" fill="{c["card"]}"/>'
    w = 6 * s
    o += (f'<polyline points="{cx-15*s:.1f},{cy-15*s:.1f} {cx+3*s:.1f},{cy:.1f} {cx-15*s:.1f},{cy+15*s:.1f}" fill="none" '
          f'stroke="{c["soft"]}" stroke-width="{w:.1f}" stroke-linecap="round" stroke-linejoin="round"/>'
          f'<line x1="{cx+10*s:.1f}" y1="{cy+15*s:.1f}" x2="{cx+24*s:.1f}" y2="{cy+15*s:.1f}" stroke="{c["violet"]}" '
          f'stroke-width="{w:.1f}" stroke-linecap="round"/>')
    return o

def logo():
    c = PLACA
    k = 0.66  # radios 86/65/44, trazo 12
    o = (f'<rect x="8" y="8" width="240" height="240" rx="56" fill="{c["bg"]}" stroke="{c["line"]}" stroke-width="2"/>'
         + mini(128, 128, k, c, c["bg"])
         + f'<circle cx="204" cy="52" r="13" fill="{c["green"]}" stroke="{c["bg"]}" stroke-width="6"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" role="img" '
            f'aria-labelledby="t"><title id="t">claude-mods: tres anillos de consumo y un prompt</title>{o}</svg>')

def banner(modo):
    c = P[modo]
    cx, cy = 1040, 160
    guias = "".join(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{c["line"]}" stroke-width="1.5"/>'
                    for r in (168, 208, 252, 300, 352, 408))
    punto = (f'<circle cx="{cx+118}" cy="{cy-118}" r="9" fill="{c["green"]}" stroke="{c["bg"]}" stroke-width="4"/>')
    dots = [c["violet"], c["green"], c["amber"], c["cyan"], c["pink"]]
    fila = "".join(f'<circle cx="{78+i*22}" cy="272" r="5.5" fill="{col}"/>' for i, col in enumerate(dots))
    o = (f'<rect width="1280" height="320" fill="{c["bg"]}"/>' + guias + mini(cx, cy, 1, c, c["bg"]) + punto
         # pastilla "en vivo" con la versión
         + f'<rect x="72" y="58" width="214" height="30" rx="15" fill="{c["green"]}" fill-opacity="0.14"/>'
         + f'<circle cx="91" cy="73" r="4" fill="{c["green"]}"/>'
         + f'<text x="104" y="78" font-family="{MONO}" font-size="14" font-weight="600" fill="{c["pill_text"]}">usage-monitor 0.2.0</text>'
         + f'<text x="70" y="168" font-family="{SANS}" font-size="64" font-weight="700" letter-spacing="-1.5" fill="{c["text"]}">claude-mods</text>'
         + f'<text x="72" y="212" font-family="{SANS}" font-size="26" fill="{c["soft"]}">Mods para Claude Code</text>'
         + fila
         + f'<text x="190" y="277" font-family="{SANS}" font-size="15" fill="{c["dim"]}">Se adapta a tus subagentes</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="320" viewBox="0 0 1280 320" role="img" '
            f'aria-labelledby="t"><title id="t">claude-mods: mods para Claude Code</title>{o}</svg>')

def validar(nombre, svg):
    ET.fromstring(svg)
    bajo = svg.lower()
    assert "<script" not in bajo and "http://" not in bajo.replace('xmlns="http://www.w3.org/2000/svg"', "") and "href" not in bajo, nombre
    (AQUI / nombre).write_text(svg + "\n", encoding="utf-8")
    print(f"{nombre}: {len(svg)/1024:.1f} KB")

if __name__ == "__main__":
    validar("logo.svg", logo())
    validar("banner-oscuro.svg", banner("oscuro"))
    validar("banner-claro.svg", banner("claro"))
    print("Contrastes (texto >= 4,5; gráficos >= 3):")
    for m, c in P.items():
        for k in ("text", "soft", "dim", "green", "amber", "violet", "cyan", "pink"):
            print(f"  {m:6} {k:6} {c[k]} sobre fondo {cr(c[k], c['bg']):5.2f}  sobre tarjeta {cr(c[k], c['card']):5.2f}")
        print(f"  {m:6} pastilla texto {c['pill_text']} sobre verde 14%:", end=" ")
        mezcla = "#%02x%02x%02x" % tuple(round(int(c['bg'][i:i+2],16)*.86 + int(c['green'][i:i+2],16)*.14) for i in (1,3,5))
        print(f"{cr(c['pill_text'], mezcla):.2f}")
