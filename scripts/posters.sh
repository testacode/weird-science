#!/usr/bin/env bash
# Posters de la portada: abre cada lab con ?captura (solo la escena 3D) en un Chromium headless propio,
# espera a que la escena se asiente, saca una captura y la guarda en src/posters/<slug>.webp (la portada la importa).
# El encuadre de cada lab está en posters.json, en px de una ventana de 1600x900: `recorte` [x, y, ancho] en 16:9, `boton` (uno o
# varios) que se aprieta antes, `girar` [x, y] la cámara, `espera` en ms antes de la foto y `escala` de la captura (2; el circuito a 2 cuelga la captura headless).
# Uso: con un dev server corriendo, `scripts/posters.sh [url-base] [slug...]` (default http://localhost:5173, todos los labs).
set -euo pipefail

BASE="${1:-http://localhost:5173}"
shift || true
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SALIDA="$RAIZ/src/posters"
TMP="/tmp/posters-wk"
SESION="posters"
ESPERA_MS="${ESPERA_MS:-3000}"
ENCUADRES="$RAIZ/scripts/posters.json"
AB=(npx agent-browser --session "$SESION")

mkdir -p "$SALIDA" "$TMP"
# Solo los labs con página (labs/<slug>/index.html): sin ella, Vite sirve la portada y saldría su captura.
SLUGS=("$@")
if [ "${#SLUGS[@]}" -eq 0 ]; then
  for f in "$RAIZ"/labs/*/index.html; do SLUGS+=("$(basename "$(dirname "$f")")"); done
fi

# Cerrar la sesión siempre (si no, el daemon queda vivo y la próxima corrida ignora --profile).
trap '"${AB[@]}" close >/dev/null 2>&1 || true' EXIT
# El perfil propio va en el primer comando: con el daemon ya andando, --profile se ignora.
"${AB[@]}" --profile "$TMP/profile" open "about:blank" >/dev/null

for slug in "${SLUGS[@]}"; do
  # shellcheck disable=SC2016 # es JavaScript: el shell no tiene que expandir nada.
  # Escala, recorte (ya en px de la captura) y lo que hay que hacer en la página antes de la foto.
  read -r escala espera x y ancho alto < <(node -e '
    const { escala = 2, espera = process.argv[4], recorte: [x, y, w] = [0, 0, 1600], boton, girar } = JSON.parse(require("fs").readFileSync(process.argv[1]))[process.argv[2]] ?? {}
    console.log(escala, espera, ...[x, y, w, (w * 9) / 16].map((n) => Math.floor(n * escala)))
    const pagina = (boton, girar) => {
      const botones = () => [...document.querySelectorAll("button")]
      const saltar = () => botones().find((b) => b.textContent.startsWith("Saltar"))?.click()
      saltar()
      for (const texto of [boton ?? []].flat()) { botones().find((b) => b.textContent.includes(texto)).click(); saltar() }
      if (girar) {
        const c = document.querySelector(".lab > canvas")
        c.setPointerCapture = c.releasePointerCapture = () => {}
        const mover = (tipo, dx, dy) => c.dispatchEvent(new PointerEvent(tipo, { pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: 480 + dx, clientY: 300 + dy, bubbles: true }))
        mover("pointerdown", 0, 0); mover("pointermove", ...girar); mover("pointerup", ...girar)
      }
      return "listo"
    }
    require("fs").writeFileSync(process.argv[3], `(${pagina})(${JSON.stringify(boton ?? null)}, ${JSON.stringify(girar ?? null)})`)
  ' "$ENCUADRES" "$slug" "$TMP/accion.js" "$ESPERA_MS")
  "${AB[@]}" set viewport 1600 900 "$escala" >/dev/null
  url="$BASE/labs/$slug/?captura"
  "${AB[@]}" open "$url" >/dev/null
  # Frenar si la sesión terminó en otra página (otra sesión la navegó).
  actual="$("${AB[@]}" eval "location.href" | tr -d '"')"
  if [ "$actual" != "$url" ]; then echo "✗ $slug: la sesión está en $actual, freno" >&2; exit 1; fi
  # Que la escena exista (canvas con tamaño) y después darle tiempo a asentarse.
  hay="$("${AB[@]}" eval "new Promise((r) => { const t0 = Date.now(); const i = setInterval(() => { const c = document.querySelector('.lab > canvas'); if ((c && c.width > 0) || Date.now() - t0 > 15000) { clearInterval(i); r(!!(c && c.width > 0)) } }, 200) })")"
  if [ "$hay" != "true" ]; then echo "✗ $slug: sin escena 3D, freno" >&2; exit 1; fi
  "${AB[@]}" eval "new Promise((r) => setTimeout(r, 2500))" >/dev/null
  "${AB[@]}" eval "$(cat "$TMP/accion.js")" >/dev/null
  "${AB[@]}" eval "new Promise((r) => setTimeout(r, $espera))" >/dev/null
  "${AB[@]}" screenshot "$TMP/$slug.png" >/dev/null
  cwebp -quiet -q 82 -crop "$x" "$y" "$ancho" "$alto" -resize 1280 720 "$TMP/$slug.png" -o "$SALIDA/$slug.webp"
  echo "✓ $slug ($(du -h "$SALIDA/$slug.webp" | cut -f1))"
done

