# Weird Science

Labs 3D de ciencias (Vite + TypeScript + Three.js, sin framework). Solo desktop. Deploy automático en Vercel con cada push a `main`.

## Reglas
- **Sin tests unitarios nuevos.** Verificar con `npm run check` (typecheck + lint) y en el navegador: captura del lab y consola sin errores.
- **Sin Tailwind ni frameworks de UI.** Usar el kit de `src/ui/` y el escenario de `src/escena/`.
- **Trabajo en paralelo:** ver `docs/plan-backlog.md`. Un agente de lab edita solo `src/labs/<slug>/` y `labs/<slug>/`. Si necesita algo del kit, lo reporta en lugar de editarlo.
- `docs/STATUS.md` y `docs/GOTCHAS.md` los mantiene el agente principal.
- Textos en español rioplatense, con tildes.

## Receta de un lab
El lab de referencia es `src/labs/digestivo/`: `model.ts` (simulación pura) → `escena.ts` (maqueta 3D) → `contenido.ts` (relato en vivo y "¿Cómo funciona?" con "Qué es real y qué no") → `main.ts` (HUD y controles) → `meta.ts` (tarjeta del catálogo) → `labs/<slug>/index.html`.

Todos los labs son realistas y llevan el selector Alta/Baja: seguir `docs/render-realista.md` para la escena y la portada.

## Analytics

PostHog cuenta visitas de forma anónima: sin cookies, sin perfiles de persona y con el texto de los clics enmascarado. Arranca en `src/analytics.ts` y etiqueta cada evento con `app: 'weird-science'`; todas las apps personales comparten un solo proyecto de PostHog. Necesita `VITE_POSTHOG_PROJECT_TOKEN` y `VITE_POSTHOG_HOST` (en `.env.local` y en el entorno de producción del host); sin ellas producción no hace nada y dev loguea un error. No agregar `identify()`, cookies ni otra herramienta de analytics sin preguntar. Un plugin en `vite.config.ts` lo inyecta en todas las páginas, así los labs no lo importan. En producción los pedidos salen por `/ingest` en el dominio de la app (rewrites en `vercel.json`), así los bloqueadores no los cortan: la variable de host en producción vale `/ingest`, y en local se habla directo con PostHog. Cómo instalar, nombres de eventos y consultas de uso: skill `analytics`.
