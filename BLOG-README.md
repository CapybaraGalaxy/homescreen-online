# Homescreen Blog — instalación

## Dónde colocar los archivos

Copia el contenido de este paquete en la raíz del repositorio `CapybaraGalaxy/HOMESCREEN-ONLINE`, conservando las carpetas:

- `blog/` → carpeta nueva en la raíz (incluye `index.template.html`; `index.html` se genera).
- `posts/` → carpeta nueva en la raíz.
- `scripts/` → carpeta nueva en la raíz.
- `.github/workflows/blog-build.yml` → dentro de `.github/workflows/`.
- `package.json` → raíz del repositorio.
- `.gitignore.blog` → copia sus reglas al `.gitignore` existente (no lo reemplaces).

Si ya existe `package.json`, NO lo reemplaces sin revisar su contenido: incorpora las dependencias y scripts de este archivo al existente.

## Primera compilación local

Requisitos: Node.js 20 o superior.

Desde la raíz del repositorio:

```bash
npm install
npm run build:blog
```

El generador escribirá los HTML individuales en `blog/posts/<slug>/index.html`, los índices en `blog/data/` y los feeds en `blog/`.

Para validar los artículos sin generar archivos:

```bash
npm run check:blog
```

## Publicación automática

El workflow `.github/workflows/blog-build.yml` compila el blog y confirma los archivos generados en la rama `main`. Esto está pensado para un sitio publicado desde la raíz de la rama.

IMPORTANTE: antes de activar el workflow, comprueba cómo está desplegado actualmente HOMESCREEN-ONLINE. Si el repositorio utiliza un workflow que publica un artefacto de Pages, integra el paso `npm run build:blog` en ese workflow en vez de usar este workflow para hacer commits. No añadas un segundo workflow que publique un artefacto de Pages independiente: podría reemplazar el sitio completo.

## Configuración de rutas

Valores iniciales del workflow:

Los valores iniciales del workflow están configurados para el formato habitual de GitHub Pages de este repositorio:

- `BLOG_BASE_PATH: /HOMESCREEN-ONLINE/blog/`
- `SITE_ROOT_PATH: /HOMESCREEN-ONLINE/`
- `SITE_URL: https://capybaragalaxy.github.io` (solo el origen, sin la ruta del repositorio)

**Comprueba la URL real de GitHub Pages antes de activar el workflow.** Si el repositorio se publica en un dominio personalizado en la raíz, cambia los valores a `/blog/`, `/` y el dominio real. Si GitHub Pages utiliza otra ruta de proyecto, adapta los tres valores en conjunto.

## Catálogos de aplicaciones

Las tarjetas intentan consultar:

- `custom-tools/tools.json`
- `custom-apps/apps.json`

La búsqueda admite colecciones en arrays y objetos anidados, y prueba los campos `id`, `slug`, `name` y `title`. Los campos visuales reconocidos inicialmente son `name`, `title`, `description`, `summary`, `icon`, `image`, `url`, `href`, `link`, `demo` y `page`.

Es posible que el esquema real de los catálogos requiera adaptar el normalizador de `blog/assets/js/blog.js`. No se modifica ningún catálogo original.

## Crear un artículo

Crea un archivo `.md` dentro de `posts/`. Copia como base `posts/bienvenida.md`.

Metadatos obligatorios:

- `title`
- `description`
- `date`
- `author`
- `category`
- `status`

Estados: `draft`, `published`, `scheduled`. Para `scheduled`, añade `publishAt` con fecha ISO. El artículo se publicará en la siguiente compilación posterior a esa fecha.

El slug debe ser único. Si se omite, se genera a partir del nombre del archivo.

## Extensiones disponibles

```markdown
:::callout{type="info" title="Información"}
Texto del aviso.
:::

::button{url="https://example.com" variant="primary"}
Abrir enlace
::

:::gallery
![Captura](/blog/assets/images/captura.png)
:::

:::version{number="1.2.0" date="2026-12-04" status="beta"}
- Cambio nuevo.
- Corrección.
:::

::appcard{type="tool" id="identificador"}
::

:::fold{title="Ver más"}
Contenido plegable.
:::
```

Vídeos (YouTube, Vimeo o MP4/WebM/OGG alojado por HTTPS):

```markdown
::video{url="https://youtu.be/VIDEO_ID" title="Demostración"}
```

Los bloques de código usan cercas Markdown convencionales:

````markdown
```js
console.log("Homescreen");
```
````

La tabla de contenidos se genera automáticamente a partir de encabezados `##` y `###`.

## Limitaciones conocidas de esta base

- El workflow de ejemplo presupone publicación desde la raíz de `main`; revisa el despliegue existente antes de activarlo. Incluye una ejecución diaria para que los artículos programados puedan publicarse sin un nuevo commit.
- El feed y sitemap se generan, pero la URL del sitio debe configurarse correctamente.
- Las tarjetas appcard necesitan confirmar el esquema real de los catálogos.
- Los vídeos incrustados no se habilitan como HTML arbitrario por seguridad; esta base admite imágenes y enlaces. Se puede añadir un componente de vídeo con proveedores permitidos.
- Los artículos programados requieren que se ejecute una compilación después de su fecha programada.
- La búsqueda inicial es local y sencilla; puede evolucionar sin cambiar el formato de los posts.
