import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import hljs from "highlight.js";
import sanitizeHtml from "sanitize-html";

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, "posts");
const BLOG_DIR = path.join(ROOT, "blog");
const OUT_DIR = path.join(BLOG_DIR, "posts");
const DATA_DIR = path.join(BLOG_DIR, "data");
const CHECK_ONLY = process.argv.includes("--check");
const BLOG_BASE = normalizeBase(process.env.BLOG_BASE_PATH || "/blog/");
const SITE_ROOT = normalizeBase(process.env.SITE_ROOT_PATH || "/");
const SITE_URL = (process.env.SITE_URL || "https://capybaragalaxy.github.io").replace(/\/+$/, "");
const SITE_NAME = "Homescreen Blog";

function normalizeBase(value) {
  const clean = String(value || "/").replace(/^\/+|\/+$/g, "");
  return clean ? `/${clean}/` : "/";
}
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}
function attrs(source = "") {
  const result = {};
  const re = /([a-zA-Z][\w-]*)\s*=\s*"([^"]*)"/g;
  let match;
  while ((match = re.exec(source))) result[match[1]] = match[2];
  return result;
}
function safeSlug(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "articulo";
}
function readingTime(text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}
function dateValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Fecha no válida: ${value}`);
  return date.toISOString();
}
function parseDirectives(source) {
  const lines = source.split(/\r?\n/);
  const output = [];
  const replacements = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const block = line.match(/^ {0,3}:::(callout|gallery|version|fold)\s*(\{.*\})?\s*$/);
    const button = line.match(/^ {0,3}::button\s*(\{.*\})?\s*$/);
    const app = line.match(/^ {0,3}::appcard\s*(\{.*\})?\s*$/);
    const video = line.match(/^ {0,3}::video\s*(\{.*\})?\s*$/);
    if (block || button) {
      const type = block ? block[1] : "button";
      const closing = block ? ":::" : "::";
      const body = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim() !== closing) body.push(lines[j++]);
      if (j >= lines.length) throw new Error(`Directiva ${closing}${type} sin cierre ${closing}`);
      const token = `HSBLOGDIRECTIVE${replacements.length}TOKEN`;
      replacements.push([token, renderDirective(type, attrs((block || button)[2] || ""), body.join("\n"))]);
      output.push(token);
      i = j;
    } else if (app || video) {
      const token = `HSBLOGDIRECTIVE${replacements.length}TOKEN`;
      const directive = app ? "appcard" : "video";
      const sourceAttrs = app ? app[1] : video[1];
      replacements.push([token, renderDirective(directive, attrs(sourceAttrs || ""), "")]);
      output.push(token);
    } else {
      output.push(line);
    }
  }
  return { source: output.join("\n"), replacements };
}
function renderDirective(type, a, body) {
  const renderedBody = md.render(body);
  if (type === "callout") {
    const allowed = ["info", "success", "warning", "danger", "tip"];
    const kind = allowed.includes(a.type) ? a.type : "info";
    return `<section class="callout callout--${kind}" role="note"><strong class="callout__title">${escapeHtml(a.title || kind.toUpperCase())}</strong>${renderedBody}</section>`;
  }
  if (type === "gallery") return `<div class="blog-gallery">${renderedBody}</div>`;
  if (type === "fold") return `<details class="blog-fold"><summary>${escapeHtml(a.title || "Más información")}</summary>${renderedBody}</details>`;
  if (type === "version") {
    const status = ["stable", "beta", "preview", "deprecated"].includes(a.status) ? a.status : "stable";
    return `<section class="version-card"><header><strong>Versión ${escapeHtml(a.number || "")}</strong><span class="version-status version-status--${status}">${status}</span>${a.date ? `<time>${escapeHtml(a.date)}</time>` : ""}</header>${renderedBody}</section>`;
  }
  if (type === "button") {
    const url = a.url || "#";
    const variant = ["primary", "secondary", "outline", "text"].includes(a.variant) ? a.variant : "primary";
    return `<p class="button-row"><a class="blog-button blog-button--${variant}" href="${escapeHtml(url)}">${md.renderInline(body.trim())}</a></p>`;
  }
  if (type === "appcard") {
    const kind = a.type === "app" ? "app" : "tool";
    return `<div class="app-card-placeholder" data-app-type="${kind}" data-app-id="${escapeHtml(a.id || "")}"><span class="app-card-placeholder__icon">◇</span><span><strong>${escapeHtml(a.id || "Aplicación")}</strong><small>Cargando información…</small></span></div>`;
  }
  if (type === "video") {
    const raw = a.url || "";
    let match = raw.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (match) return `<div class="blog-video"><iframe src="https://www.youtube-nocookie.com/embed/${match[1]}" title="${escapeHtml(a.title || "Vídeo")}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
    match = raw.match(/vimeo\.com\/(?:video\/)?([0-9]+)/);
    if (match) return `<div class="blog-video"><iframe src="https://player.vimeo.com/video/${match[1]}" title="${escapeHtml(a.title || "Vídeo")}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>`;
    if (/^https:\/\/.+\.(mp4|webm|ogg)(?:\?.*)?$/i.test(raw)) return `<video class="blog-video-file" controls preload="metadata"><source src="${escapeHtml(raw)}"></video>`;
    throw new Error("Vídeo no compatible: usa YouTube, Vimeo o un archivo MP4/WebM/OGG HTTPS");
  }
  return "";
}

const md = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: true,
  breaks: false,
  highlight(code, language) {
    if (language && hljs.getLanguage(language)) {
      return `<pre class="hljs"><code>${hljs.highlight(code, { language }).value}</code></pre>`;
    }
    return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
  }
});
md.use(anchor, { permalink: false, slugify: safeSlug });

const allowedTags = [
  ...sanitizeHtml.defaults.allowedTags,
  "img", "figure", "figcaption", "details", "summary", "section", "time",
  "input", "pre", "code", "span", "div", "h1", "h2", "h3", "h4", "iframe", "video", "source"
];
const cleanOptions = {
  allowedTags,
  allowedAttributes: {
    "*": ["class", "id", "title", "aria-label", "role", "data-app-type", "data-app-id"],
    a: ["href", "name", "target", "rel"],
    img: ["src", "alt", "title", "loading", "width", "height"],
    time: ["datetime"],
    iframe: ["src", "title", "loading", "allow", "allowfullscreen"],
    video: ["controls", "preload", "class"],
    source: ["src", "type"]
  },
  allowedIframeHostnames: ["www.youtube-nocookie.com", "player.vimeo.com"],
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: {
    "a": sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }, true)
  }
};

await fs.mkdir(POSTS_DIR, { recursive: true });
const entries = await fs.readdir(POSTS_DIR, { withFileTypes: true });
const markdownFiles = entries.filter(e => e.isFile() && e.name.toLowerCase().endsWith(".md"));
const posts = [];
const errors = [];
const seenSlugs = new Set();

for (const entry of markdownFiles) {
  const file = path.join(POSTS_DIR, entry.name);
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = matter(raw);
    const data = parsed.data || {};
    const required = ["title", "description", "date", "author", "category", "status"];
    for (const key of required) {
      if (!data[key]) throw new Error(`Falta el metadato obligatorio "${key}"`);
    }
    if (!["draft", "published", "scheduled"].includes(data.status)) {
      throw new Error(`Estado desconocido "${data.status}"`);
    }
    const slug = safeSlug(data.slug || path.basename(entry.name, ".md"));
    if (seenSlugs.has(slug)) throw new Error(`Slug duplicado: "${slug}"`);
    seenSlugs.add(slug);
    if (data.status === "scheduled" && !data.publishAt) throw new Error('Los artículos scheduled necesitan "publishAt"');
    const date = dateValue(data.date);
    const updated = data.updated ? dateValue(data.updated) : null;
    const body = parseDirectives(parsed.content);
    let html = md.render(body.source);
    for (const [token, replacement] of body.replacements) {
      html = html.replace(`<p>${token}</p>`, replacement).replace(token, replacement);
    }
    const rendered = sanitizeHtml(html, cleanOptions);
    const minutes = data.readingTime === "auto" || data.readingTime == null
      ? readingTime(parsed.content) : Math.max(1, Number(data.readingTime) || 1);
    posts.push({
      slug, url: `${BLOG_BASE}posts/${slug}/`, title: String(data.title),
      description: String(data.description), date, updated,
      author: String(data.author), category: String(data.category),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      cover: data.cover ? String(data.cover) : "",
      featured: Boolean(data.featured), status: data.status,
      publishAt: data.publishAt ? dateValue(data.publishAt) : null,
      readingTime: minutes, content: rendered, source: entry.name
    });
  } catch (error) {
    errors.push(`${entry.name}: ${error.message}`);
  }
}

if (errors.length) {
  console.error("\nErrores al compilar Homescreen Blog:");
  errors.forEach(e => console.error(` - ${e}`));
  process.exitCode = 1;
}
if (process.exitCode) process.exit();

const now = new Date();
const published = posts.filter(p =>
  p.status === "published" ||
  (p.status === "scheduled" && p.publishAt && new Date(p.publishAt) <= now)
).sort((a, b) => new Date(b.date) - new Date(a.date));

const publicPosts = published.map(({ content, source, status, publishAt, ...meta }) => meta);
const categories = [...new Set(published.map(p => p.category))]
  .sort((a, b) => a.localeCompare(b, "es"))
  .map(name => ({ name, slug: safeSlug(name), count: published.filter(p => p.category === name).length }));
const searchIndex = published.map(p => ({
  slug: p.slug, url: p.url, title: p.title, description: p.description,
  category: p.category, tags: p.tags,
  text: p.content.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 12000)
}));

if (CHECK_ONLY) {
  console.log(`Validación correcta: ${published.length} artículos publicados.`);
  process.exit(0);
}

await fs.rm(OUT_DIR, { recursive: true, force: true });
await fs.mkdir(OUT_DIR, { recursive: true });
await fs.mkdir(DATA_DIR, { recursive: true });
for (const post of published) {
  const folder = path.join(OUT_DIR, post.slug);
  await fs.mkdir(folder, { recursive: true });
  const html = articleTemplate(post);
  await fs.writeFile(path.join(folder, "index.html"), html);
}
await fs.writeFile(path.join(DATA_DIR, "posts.json"), JSON.stringify(publicPosts, null, 2));
await fs.writeFile(path.join(DATA_DIR, "categories.json"), JSON.stringify(categories, null, 2));
await fs.writeFile(path.join(DATA_DIR, "search-index.json"), JSON.stringify(searchIndex, null, 2));
const homeTemplate = await fs.readFile(path.join(BLOG_DIR, "index.template.html"), "utf8");
const homeHtml = homeTemplate
  .replaceAll("__BLOG_BASE__", BLOG_BASE)
  .replaceAll("__SITE_ROOT__", SITE_ROOT);
await fs.writeFile(path.join(BLOG_DIR, "index.html"), homeHtml);
await fs.writeFile(path.join(BLOG_DIR, "feed.xml"), makeFeed(published));
await fs.writeFile(path.join(BLOG_DIR, "sitemap.xml"), makeSitemap(published));
console.log(`Homescreen Blog generado: ${published.length} artículos.`);

function articleTemplate(post) {
  const canonical = `${SITE_URL}${post.url}`;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(post.title)} · ${SITE_NAME}</title>
<meta name="description" content="${escapeHtml(post.description)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(post.title)}">
<meta property="og:description" content="${escapeHtml(post.description)}">
${post.cover ? `<meta property="og:image" content="${escapeHtml(post.cover)}">` : ""}
<link rel="stylesheet" href="${BLOG_BASE}assets/css/blog.css">
<meta name="blog-base" content="${BLOG_BASE}"><meta name="site-root" content="${SITE_ROOT}">
</head>
<body data-page="article">
<header class="site-header"><a class="brand" href="${BLOG_BASE}"><span class="brand-mark">H</span><span>Homescreen <b>Blog</b></span></a><nav><a href="${BLOG_BASE}">Inicio</a><a href="${BLOG_BASE}#articulos">Artículos</a></nav></header>
<main class="article-layout">
<article class="article">
<a class="back-link" href="${BLOG_BASE}">← Volver al blog</a>
<div class="article-meta"><span>${escapeHtml(post.category)}</span><time datetime="${post.date}">${new Date(post.date).toLocaleDateString("es-ES", {day:"numeric",month:"long",year:"numeric"})}</time><span>${post.readingTime} min de lectura</span></div>
<h1>${escapeHtml(post.title)}</h1><p class="article-description">${escapeHtml(post.description)}</p>
<div class="article-byline">Por ${escapeHtml(post.author)}${post.updated ? ` · Actualizado ${new Date(post.updated).toLocaleDateString("es-ES")}` : ""}</div>
${post.cover ? `<img class="article-cover" src="${escapeHtml(post.cover)}" alt="" loading="eager">` : ""}
<div class="article-content">${post.content}</div>
<div class="article-footer"><button type="button" class="share-button" data-share>Compartir artículo</button><a href="${BLOG_BASE}">Más artículos →</a></div>
</article><aside class="article-aside"><div class="toc-box"><strong>En este artículo</strong><nav id="article-toc"></nav></div></aside>
</main>
<footer class="site-footer"><span>Homescreen Blog</span><a href="${SITE_ROOT}">Volver a Homescreen</a></footer>
<script type="module" src="${BLOG_BASE}assets/js/blog.js"></script>
</body></html>`;
}
function makeFeed(list) {
  const items = list.slice(0, 30).map(p => `<item><title>${escapeHtml(p.title)}</title><link>${SITE_URL}${p.url}</link><guid>${SITE_URL}${p.url}</guid><description>${escapeHtml(p.description)}</description><pubDate>${new Date(p.date).toUTCString()}</pubDate></item>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${SITE_NAME}</title><link>${SITE_URL}${BLOG_BASE}</link><description>Novedades y artículos de Homescreen</description><language>es-es</language>${items}</channel></rss>`;
}
function makeSitemap(list) {
  const urls = [`${SITE_URL}${BLOG_BASE}`, ...list.map(p => `${SITE_URL}${p.url}`)];
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<url><loc>${escapeHtml(url)}</loc></url>`).join("")}</urlset>`;
}
