/**
 * Generador de feed RSS para el Blog de Homescreen.
 * Se ejecuta en el servidor (node) y produce /rss.xml.
 */

const fs = require("fs");
const path = require("path");

const blogDir = __dirname;
const postsPath = path.join(blogDir, "posts.json");

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDate(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toUTCString().replace(/, /g, "").trim();
}

function readPosts() {
  try {
    const raw = fs.readFileSync(postsPath, "utf8");
    const data = JSON.parse(raw);
    return Array.isArray(data) && data.length ? data : [];
  } catch (_) {
    return [];
  }
}

function buildRssFeed(posts) {
  // Base URL configurable via env; defaults to localhost for dev
  const baseUrl = process.env.BLOG_BASE_URL || `http://localhost:${process.env.PORT || 8080}`;

  const channel = `
    <title>${escapeXml("Blog de Homescreen - RSS Feed")}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml("Novedades, ideas y guías de Homescreen.")}</description>
    <language>es</language>
    <lastBuildDate>${formatDate(new Date().toISOString())}</lastBuildDate>
    <ttl>60</ttl>
  `;

  const items = posts
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map(post => {
      const postUrl = `${baseUrl}#/post/${encodeURIComponent(post.slug)}`;
      const content = post.sampleHTML || "";
      return `
        <item>
          <title>${escapeXml(post.title)}</title>
          <link>${escapeXml(postUrl)}</link>
          <guid isPermaLink="false">${escapeXml(baseUrl)}#/${escapeXml(post.slug)}</guid>
          <description>
            ${escapeXml(post.description || "")}
            <br><br>
            ${escapeXml(content)}
          </description>
          <pubDate>${formatDate(post.date)}</pubDate>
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
</rss>`;
}

// Generar el archivo rss.xml directamente (modo CLI)
if (require.main === module && process.argv[2] === "--generate") {
  const posts = readPosts();
  const rss = buildRssFeed(posts);
  fs.writeFileSync(path.join(blogDir, "rss.xml"), rss);
  console.log(`RSS generado: ${path.join(blogDir, "rss.xml")} (${posts.length} artículos)`);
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
