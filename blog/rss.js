/**
 * Generador de feed RSS para el Blog de Homescreen.
 * Se ejecuta en el servidor (node) y produce /rss.xml.
 * npm run rss: Genera el archivo rss.xml directamente desde posts.json.
 */
const fs = require("fs");
const path = require("path");

const blogDir = __dirname;
const postsPath = path.join(blogDir, "posts.json");
const rssOutputPath = path.join(blogDir, "rss.xml");
const DEFAULT_BASE_URL = "https://capybaragalaxy.github.io/homescreen-online/blog";

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(dateString, fallbackDate = new Date()) {
  const date = dateString ? new Date(dateString) : fallbackDate;
  if (Number.isNaN(date.getTime())) {
    return fallbackDate.toUTCString();
  }
  return date.toUTCString();
}

function readPosts() {
  try {
    const raw = fs.readFileSync(postsPath, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error("Error leyendo posts.json:", err.message);
    return [];
  }
}

function buildRssFeed(posts) {
  const baseUrl = (process.env.BLOG_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const feedUrl = `${baseUrl}/rss.xml`;
  const now = new Date();

  const channel = `
    <title>${escapeXml("Blog de Homescreen - RSS Feed")}</title>
    <link>${escapeXml(baseUrl)}</link>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
    <description>${escapeXml("Novedades, ideas y guías de Homescreen.")}</description>
    <language>es</language>
    <lastBuildDate>${escapeXml(formatDate(now.toISOString(), now))}</lastBuildDate>
    <ttl>60</ttl>
  `;

  const items = [...posts]
    .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
    .map((post) => {
      const slug = String(post.slug || "").trim();
      const postUrl = `${baseUrl}/#/post/${encodeURIComponent(slug)}`;
      const guid = `${baseUrl}/#/${slug}`;
      const descriptionText = [
        post.description || "",
        post.sampleHTML || "",
      ]
        .filter(Boolean)
        .join("\n\n");

      return `
        <item>
          <title>${escapeXml(post.title || "Sin título")}</title>
          <link>${escapeXml(postUrl)}</link>
          <guid isPermaLink="false">${escapeXml(guid)}</guid>
          <description>${escapeXml(descriptionText)}</description>
          <pubDate>${escapeXml(formatDate(post.date, now))}</pubDate>
          <category>${escapeXml(post.category || "General")}</category>
        </item>
      `;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
${channel}
${items}
</channel>
</rss>
`;
}

// Generar el archivo rss.xml directamente (modo CLI)
if (require.main === module && process.argv[2] === "--generate") {
  const posts = readPosts();
  const rss = buildRssFeed(posts);
  fs.writeFileSync(rssOutputPath, rss, "utf8");
  console.log(`RSS generado: ${rssOutputPath} (${posts.length} artículos)`);
  process.exit(0);
}

// Ejecutar en modo servidor para servir /rss.xml y archivos estáticos
if (require.main === module) {
  const express = require("express");
  const app = express();
  const port = process.env.PORT || 8080;

  app.get("/rss.xml", (req, res) => {
    const posts = readPosts();
    const rss = buildRssFeed(posts);
    res.set("Content-Type", "application/rss+xml; charset=UTF-8");
    res.send(rss);
  });

  // Servir archivos estáticos del blog
  app.use(express.static(blogDir));

  app.listen(port, () => {
    console.log(`Blog RSS disponible en http://localhost:${port}/rss.xml`);
  });
}

module.exports = { readPosts, buildRssFeed, escapeXml, formatDate };