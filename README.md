<div align="center">

# Coworkers.cl

**Landing pública de Coworkers.cl**, una empresa de software para pymes en Concepción, Chile, hecha con talento universitario.

Presenta con el mismo peso las dos ofertas de la empresa, **Central** (software ya construido para ventas, inventario, cobranza y cotizaciones) y **software a medida**, explica cómo trabajan e invita a agendar una reunión inicial de 30 minutos, sin costo. No es la plataforma del producto ni la página de Central.

![Astro](https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

[Secciones](#secciones) · [Diseño](#diseño) · [Inicio rápido](#inicio-rápido) · [Configuración](#configuración) · [Estructura](#estructura-del-repositorio) · [Contenido](#contenido-y-reglas)

![Vistas de Inicio, Central y a medida, y Agendar](docs/images/portada.png)

<sub>Capturas del tema oscuro. El sitio también tiene tema claro.</sub>

</div>

---

## Secciones

La página se arma en este orden dentro de `src/pages/index.astro`:

| Sección | Contenido |
|---|---|
| Hero | Titular rotativo "Tu pyme, …" sobre resultados del cliente, con las dos vías de entrada |
| Nos llaman cuando | Dos fechas con fuente (15 de octubre y 40 días), sobre la única banda saturada de la página |
| Dos formas de resolverlo | Tarjetas gemelas de Central y de software a medida, del mismo tamaño y esqueleto |
| Así se ve Central | Una captura con cinco pestañas: cobros, proyectos, correo, archivos y accesos |
| Cómo trabajamos | Cuatro pasos sobre una línea |
| Lo que puedes exigirnos | Los cuatro compromisos en una rejilla 2×2 |
| Equipo | La historia corta de los cinco socios |
| Agendar | Formulario de contacto y canales |

Además hay páginas de `/privacidad`, `/terminos`, `/gracias` y `/404`.

## Diseño

Sigue el manual de marca del diseñador, sobre el sistema Nocturne.

| Elemento | Detalle |
|---|---|
| Colores | Dark Blue `#12141e`, Purple `#522f9d`, Light Purple `#8f84d3` y White `#e9e9ed`, con dos gradientes de marca |
| Temas | Oscuro (predeterminado) y claro; se elige con el botón del header o sigue al sistema |
| Tipografía | [Inter](https://rsms.me/inter/), cargada desde Google Fonts |
| Imagen | Cintas 3D del manual en el hero y en el cierre |
| Formas | Botones y campos de esquinas suaves (10px), tarjetas de 24px |
| Íconos | [Phosphor](https://phosphoricons.com/) |
| Movimiento | Revelado al hacer scroll, titular rotativo y luz que sigue al puntero; todo respeta `prefers-reduced-motion` |

Los tokens (colores, radios, contenedor) viven en `src/styles/global.css` y se consumen con `var(--…)`. Las reglas completas están en [AGENTS.md](AGENTS.md).

## Tecnologías

| Capa | Herramienta |
|---|---|
| Framework | [Astro 7](https://astro.build/), sitio estático |
| Estilos | [Tailwind CSS 4](https://tailwindcss.com/) mediante `@tailwindcss/vite`, más CSS propio por componente |
| Lenguaje | TypeScript |
| Hosting | [Vercel](https://vercel.com/) con `@astrojs/vercel` |
| SEO | `@astrojs/sitemap`, JSON-LD de organización, `robots.txt` y `llms.txt` |
| Contenedores | Docker y Docker Compose |
| Calidad | `astro check`, Prettier y tests con `node --test` |

El sitio es estático. El adaptador de Vercel existe solo por `/api/contacto`, la única ruta que se ejecuta en el servidor.

## Inicio rápido

El proyecto se ejecuta con [Docker](https://www.docker.com/).

```bash
git clone https://github.com/LukasGarrido/CoWorkers.git
cd CoWorkers
cp .env.schema .env
docker compose up --build -d
```

La página queda en `http://localhost:4322`. El código de `src/` se sincroniza con el contenedor y los cambios se ven al instante.

### Comandos

| Comando | Acción |
|---|---|
| `docker compose up --build -d` | Levantar el entorno de desarrollo |
| `docker compose logs -f` | Ver los registros |
| `docker compose down` | Detener |
| `npm run build` | Compilar para producción |
| `npx astro check` | Revisar tipos |
| `npm run test` | Tests del formulario de contacto |
| `npm run format` | Formatear con Prettier |

`npm run build` y `npx astro check` deben pasar limpios antes de abrir un PR.

## Configuración

Las variables de entorno están documentadas en [`.env.schema`](.env.schema), que sí se versiona y nunca lleva valores.

| Variable | Uso |
|---|---|
| `CONTACTO_SECRETO` | Secreto compartido con la API de Correo: firma cada envío del formulario hacia hola@coworkers.cl |
| `PUBLIC_TURNSTILE_SITE_KEY` | Clave pública de Cloudflare Turnstile; entra en el build |
| `TURNSTILE_SECRETO` | Clave secreta de Turnstile: la función verifica con ella cada envío |

Para generarlo:

```bash
openssl rand -hex 32
```

Si falta alguno de los secretos, `/api/contacto` responde 503 y el formulario le indica a la persona que escriba por correo; la página no se cae. En producción las variables se cargan en Vercel (Settings → Environment Variables). El archivo `.env` contiene secretos y no debe subirse al repositorio.

Los datos de contacto (correo y WhatsApp) están en [`src/config.ts`](src/config.ts).

## Contenido y reglas

El texto de la página sale de [`docs/MENSAJES.md`](docs/MENSAJES.md), el marco de mensajes derivado de la estrategia de marca y la investigación de mercado. Cualquier cambio de copy debe respetarlo, en especial su sección "Lo que no se dice". Si cambia el copy, también cambia [`public/llms.txt`](public/llms.txt), que dice lo mismo para los asistentes de IA.

## Estructura del repositorio

```text
├── docker/                  # Dockerfile de producción y de desarrollo
├── docs/
│   └── MENSAJES.md          # Marco de mensajes: fuente de verdad del copy
├── public/
│   ├── img/
│   │   ├── marca/           # Cintas 3D del manual de marca
│   │   └── productos/       # Capturas de Central (pestañas)
│   ├── llms.txt             # Resumen para asistentes de IA
│   └── robots.txt
├── src/
│   ├── components/
│   │   ├── layout/          # Header y Footer, una sola vez por página
│   │   ├── sections/        # Un componente por bloque, sin props
│   │   └── ui/              # Piezas reutilizables con props
│   ├── layouts/             # Plantilla HTML base, SEO y tema
│   ├── pages/               # Páginas y /api/contacto
│   ├── styles/              # Tokens y estilos globales
│   └── config.ts            # Correo y WhatsApp
├── tests/                   # Tests del formulario
├── AGENTS.md                # Reglas para asistentes de IA
├── astro.config.mjs
├── docker-compose.yml
└── vercel.json              # Redirecciones y cabeceras
```

## Arquitectura de componentes

- **`layout/`**: piezas que envuelven toda la página, se usan una sola vez.
- **`sections/`**: un componente por bloque de contenido, ensamblados en orden en `index.astro`. Cada uno lleva sus textos como arrays y sus estilos en un `<style>` propio.
- **`ui/`**: piezas reutilizables (botón, antetítulo, formulario) que las secciones instancian con props.

## Personalización

| Qué cambiar | Dónde |
|---|---|
| Colores, radios y contenedor | `src/styles/global.css` |
| Textos de una sección | El array del frontmatter de su componente en `src/components/sections/` |
| Titulares rotativos del hero | `phrases` en `Hero.astro` |
| Correo y WhatsApp | `src/config.ts` |
| Capturas de Central | `public/img/productos/central-*.webp`, y las pestañas en `ProductShowcase.astro` |
| Cintas del manual de marca | `public/img/marca/` |

## Licencia

Sin licencia abierta: todos los derechos reservados por Coworkers SpA.
