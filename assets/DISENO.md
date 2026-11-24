# Identidad visual de claude-mods

**Dirección en una frase:** el propio instrumento, en negro neutro y con tres anillos que se leen como un semáforo suave; tech oscuro y elegante, con sobriedad corporativa y sin marca.

## Idea

El repo no tiene un logo inventado: reutiliza lo que ya dibuja el mod. La burbuja y el panel miden con anillos y colorean por estado, así que la identidad es ese mismo lenguaje.

- **Motivo único: tres anillos concéntricos** (límite de 5 horas, límite de 7 días y contexto), cada uno con su arco empezando a las 12 y rematado en punta redonda, como en el panel. En el centro, un prompt (`>_`): el mod vive encima del prompt.
- **Punto verde** en la esquina: sesión en vivo, igual que en la burbuja.
- **Fondo neutro** `#0f1115` (el del panel), sin matiz azul ni verdoso: es lo que separa esta identidad de equipo-agentes (azul tinta e índigo, constelación) y de tokens-justos (grafito verdoso, ámbar y verde agua, hilo que se estrecha).
- **Un solo gesto memorable**: los anillos grandes del banner con ondas finas que salen de ellos. Todo lo demás es tipografía y vacío.

## Color (significado fijo, igual que en el panel)

| Token | Oscuro | Claro | Significa |
|---|---|---|---|
| Fondo | `#0f1115` | `#f6f7f9` | Lienzo |
| Tarjeta | `#16181d` | `#ffffff` | Centro de los anillos |
| Pista | `#262a31` | `#dfe3e9` | Lo que falta por gastar |
| Filete | `#1c1f25` | `#e6e9ee` | Ondas decorativas (no es texto) |
| Texto / suave / tenue | `#f3f4f6` / `#d1d5db` / `#8b9099` | `#14161a` / `#3b4048` / `#5a6069` | Título, subtítulo, notas |
| Verde | `#34d399` | `#0e8a61` | Holgado (menos del 60 %) y "en vivo" |
| Ámbar | `#fbbf24` | `#b25e00` | A vigilar (60 a 85 %) |
| Violeta | `#a78bfa` | `#6a4bd8` | Contexto |
| Rojo (solo en el panel) | `#f87171` | `#c4302b` | Cerca del límite (85 % o más); no aparece en logo ni banner para no alarmar |
| Cian, rosa | `#22d3ee`, `#f472b6` | `#0a7f99`, `#c2377f` | Solo los puntos de subagentes, que en el panel salen de su paleta de reparto |

Los colores oscuros son exactamente los de `INK` en `usage-monitor/hooks/svg.ts`. Contraste medido por `generar.py`: texto principal 17:1 (oscuro) y 16,9:1 (claro); texto tenue 5,9:1 en ambos; acentos entre 4,1:1 y 11,3:1 (los anillos son gráficos, exigen 3:1); pastilla de versión 7,7:1 y 5,1:1. El panel solo existe en oscuro, no hay variante clara.

## Tipografía

Fuentes de sistema, sin recursos externos, las mismas que el panel: `Inter, 'Segoe UI', system-ui, sans-serif` para títulos y `'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace` para la versión y las cifras. Wordmark `claude-mods` en 64 px negrita con interletrado -1,5; subtítulo 26 px normal; notas 15 px. Escala de tres tamaños en el banner; sin versalitas ni acentos de una sola palabra. Se comprobó la maqueta con DejaVu (más ancha que Inter): si cabe ahí, cabe con las fuentes previstas.

## Piezas

| Archivo | Uso |
|---|---|
| `logo.svg` | 256 x 256 con placa oscura propia, válido en modo claro y oscuro. Nunca se recolorea. |
| `banner-oscuro.svg`, `banner-claro.svg` | 1280 x 320 para la cabecera del README con `<picture>`. |
| `panel-ejemplo-oscuro.svg` | Captura real del panel con datos de ejemplo (equipo genérico de cinco agentes y "Otros"). |

Reglas de uso: respeta un margen de media rueda alrededor del logo; no pongas los anillos sobre fotos; los tres arcos mantienen sus colores (verde exterior, ámbar medio, violeta interior).

## Cómo regenerar

Desde la raíz del repo:

```sh
python3 -I assets/generar.py          # logo y banners (imprime los contrastes)
docker run --rm --user $(id -u):$(id -g) -v "$PWD":/w -w /w kuadre-video:0.9.86 \
  node --experimental-strip-types assets/generar-panel.ts   # panel, con Node 24
```

`generar-panel.ts` importa `panel()` de `usage-monitor/hooks/svg.ts` sin tocarlo: la captura es la salida real del código, con la animación de pulso incluida. Para la vista previa en PNG: `rsvg-convert assets/banner-oscuro.svg -o preview/banner-oscuro.png` (`preview/` está en `.gitignore`).

## Tono de los textos

Español neutro, frases cortas, verbos simples, minúsculas salvo inicio de frase. Se nombra lo que la persona ve (consumo, subagentes, contexto), no cómo está construido. El panel dice "Costo est."; en el README se usa "coste estimado", que es lo que es: una estimación.
