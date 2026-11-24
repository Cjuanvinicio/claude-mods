<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-oscuro.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/banner-claro.svg">
  <img alt="claude-mods: mods para Claude Code" src="assets/banner-oscuro.svg" width="100%">
</picture>

# claude-mods

Colección de mods para Claude Code. Por ahora incluye **usage-monitor**: una burbuja sobre el prompt y un panel (`/consumo`) que te dicen cuánto llevas gastado y qué ha hecho cada uno de tus subagentes.

## usage-monitor 0.2.0

<table>
<tr>
<td width="400" valign="top">
  <img src="assets/panel-ejemplo-oscuro.svg" alt="Panel de consumo: límites de 5 horas y 7 días, contexto, tokens de la sesión, coste estimado y una tabla con la actividad de cinco subagentes de ejemplo" width="380">
</td>
<td valign="top">

**Qué muestra**

- **Burbuja** sobre el prompt: anillo exterior con tu límite de 5 horas, anillo interior con el contexto, y un punto verde cuando la sesión está activa.
- **Límites de uso** de 5 horas y 7 días, con el tiempo que falta para el reinicio.
- **Contexto**: cuánto ocupa y cuánto queda libre. El color pasa de verde a ámbar (60 %) y a rojo (85 %).
- **Tokens** del último prompt y de la sesión: entrada, salida, caché leída y caché escrita.
- **Coste estimado** y acierto de caché.
- **Equipo**: una fila por subagente con usos, tokens, cuándo trabajó por última vez y su último encargo.

<sub>La captura es el panel real dibujado con datos de ejemplo.</sub>

</td>
</tr>
</table>

### Se adapta a tus subagentes

No hay lista que configurar. Al empezar la sesión, el mod lee las definiciones de agentes que ya tienes:

- `~/.claude/agents` (o `$CLAUDE_CONFIG_DIR/agents`)
- `.claude/agents` del proyecto (si hay un agente con el mismo nombre, gana el del proyecto)
- la carpeta `agents/` de cada plugin instalado

Cada agente aparece como una fila. Los agentes integrados (`Explore`, `general-purpose`) se agrupan en **Otros**. Si no tienes ningún agente propio, cada agente que uses tendrá su fila.

Tres campos opcionales del encabezado de la definición controlan cómo se ve:

```markdown
---
name: revisor-codigo
description: Revisa un diff y señala riesgos antes de integrar
label: Revisor        # nombre corto en el panel
color: yellow         # red, blue, green, yellow, purple, orange, pink o cyan
order: 3              # el 1 sale primero; sin order, por orden alfabético
---
Eres el **Revisor de código**: lees el diff y señalas lo que puede romperse.
```

- **Nombre**: el campo `label`; si falta, el texto en negrita de "Eres el **X**" o "You are **X**" (máximo 16 caracteres); si tampoco, el nombre del archivo en formato legible.
- **Color**: el campo `color`; si falta, se reparte uno de la paleta del panel.
- **Orden**: el campo `order` (el menor primero); los que no lo tienen van después, por orden alfabético.

## Instalación

Dentro de Claude Code:

```text
/plugin marketplace add Cjuanvinicio/claude-mods
/plugin install usage-monitor@cecco-mods
```

El repositorio es privado: necesitas tener acceso con tu cuenta de GitHub desde esta máquina (`gh auth status`).

Para actualizar: `/plugin update usage-monitor@cecco-mods`.

## Desinstalación

```text
/plugin uninstall usage-monitor@cecco-mods
/plugin marketplace remove cecco-mods
```

## Uso

| Comando | Qué hace |
|---|---|
| `/consumo` | Abre el panel con el detalle. |
| `/consumo izquierda` | Mueve la burbuja a la esquina izquierda. |
| `/consumo derecha` | La devuelve a la derecha (es la posición por defecto). |

El mod recuerda el lado elegido. Pasa el ratón por una fila del equipo para ver su registro completo.

## Privacidad

Todo ocurre en tu máquina. El mod lee dos cosas: tus definiciones de agentes (para saber qué filas dibujar) y el consumo de la sesión que Claude Code ya mide. No envía nada a ningún servidor ni hace peticiones de red.

- El **coste es una estimación** del cliente de Claude Code, no la factura. Consulta tu cuenta para el importe real.
- La fila de cada agente muestra su **último encargo**: revisa el panel antes de compartir una captura.

## Requisitos

- Claude Code con soporte de mods (plugins con módulos `hooks`, como este).
- Para los límites de 5 horas y 7 días, una cuenta que los exponga; sin ellos la burbuja muestra el contexto.

## Licencia

[MIT](LICENSE), titular Cjuanvinicio, 2026. La identidad visual y cómo se ha construido están en [assets/DISENO.md](assets/DISENO.md).
