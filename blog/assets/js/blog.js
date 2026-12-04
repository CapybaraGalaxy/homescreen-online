const meta = name => document.querySelector(`meta[name="${name}"]`)?.content || "/";
const BLOG_BASE = meta("blog-base");
const SITE_ROOT = meta("site-root");
const $ = selector => document.querySelector(selector);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateFormat = value => new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric"}).format(new Date(value));

async function loadJSON(url, fallback = []) {
  try { const response = await fetch(url); if (!response.ok) throw new Error(response.status); return await response.json(); }
  catch { return fallback; }
}
const posts = await loadJSON(`${BLOG_BASE}data/posts.json`);
const searchIndex = await loadJSON(`${BLOG_BASE}data/search-index.json`);

function card(post) {
  return `<article class="post-card">
    <a class="post-card__link" href="${escapeHTML(post.url)}">
      ${post.cover ? `<div class="post-card__cover"><img src="${escapeHTML(post.cover)}" alt="" loading="lazy"></div>` : `<div class="post-card__cover post-card__cover--empty"><span>H</span></div>`}
      <div class="post-card__body"><div class="post-meta"><span>${escapeHTML(post.category)}</span><time>${dateFormat(post.date)}</time></div>
      <h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.description)}</p>
      <span class="read-more">Leer artículo <span>→</span></span></div>
    </a></article>`;
}

if (document.body.dataset.page === "home") {
  const featured = posts.find(post => post.featured) || posts[0];
  if (featured) {
    $("#featured-section").hidden = false;
    $("#featured").innerHTML = `<a class="featured-card" href="${escapeHTML(featured.url)}">
      ${featured.cover ? `<img src="${escapeHTML(featured.cover)}" alt="" loading="lazy">` : ""}
      <div><span class="eyebrow">${escapeHTML(featured.category)} · DESTACADO</span><h2>${escapeHTML(featured.title)}</h2><p>${escapeHTML(featured.description)}</p><span class="read-more">Leer artículo →</span></div></a>`;
  }
  const categories = [...new Set(posts.map(p => p.category))];
  const filter = $("#category-filters");
  filter.id = "categorias";
  let activeCategory = "Todas";
  let visibleCount = 9;
  categories.forEach(category => {
    const button = document.createElement("button");
    button.className = "filter-chip"; button.textContent = category;
    button.addEventListener("click", () => { activeCategory = category; visibleCount = 9; render(); });
    filter.append(button);
  });
  const all = document.createElement("button");
  all.className = "filter-chip is-active"; all.textContent = "Todas"; filter.prepend(all);
  all.addEventListener("click", () => { activeCategory = "Todas"; visibleCount = 9; render(); });
  const search = $("#blog-search");
  function render() {
    [...filter.children].forEach(b => b.classList.toggle("is-active", b.textContent === activeCategory));
    const query = search.value.trim().toLocaleLowerCase("es");
    const matches = posts.filter(post => {
      const categoryMatch = activeCategory === "Todas" || post.category === activeCategory;
      const index = searchIndex.find(item => item.slug === post.slug);
      const text = `${post.title} ${post.description} ${post.category} ${(post.tags || []).join(" ")} ${index?.text || ""}`.toLocaleLowerCase("es");
      return categoryMatch && (!query || text.includes(query));
    });
    $("#post-grid").innerHTML = matches.length ? matches.slice(0, visibleCount).map(card).join("") : `<p class="empty-state">No se han encontrado artículos.</p>`;
    $("#load-more").hidden = matches.length <= visibleCount;
  }
  search.addEventListener("input", () => { visibleCount = 9; render(); });
  $("#load-more").addEventListener("click", () => { visibleCount += 9; render(); });
  render();
}

if (document.body.dataset.page === "article") {
  const content = $(".article-content");
  const headings = [...content.querySelectorAll("h2, h3")];
  const toc = $("#article-toc");
  if (headings.length && toc) {
    toc.innerHTML = headings.map(h => `<a class="${h.tagName.toLowerCase()}" href="#${encodeURIComponent(h.id)}">${escapeHTML(h.textContent)}</a>`).join("");
    const links = [...toc.querySelectorAll("a")];
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (entry.isIntersecting) links.forEach(link => link.classList.toggle("is-current", decodeURIComponent(link.hash.slice(1)) === entry.target.id));
      }), {rootMargin:"-15% 0px -75% 0px"});
      headings.forEach(h => observer.observe(h));
    }
  } else if (toc) toc.closest(".toc-box").hidden = true;
  $("[data-share]")?.addEventListener("click", async () => {
    const shareData = {title: document.title, url: location.href};
    if (navigator.share) { try { await navigator.share(shareData); } catch {} }
    else if (navigator.clipboard) {
      try { await navigator.clipboard.writeText(location.href); const button = $("[data-share]"); button.textContent = "Enlace copiado"; setTimeout(() => button.textContent = "Compartir artículo", 1800); } catch {}
    }
  });
  document.querySelectorAll(".article-content a").forEach(a => {
    if (a.origin !== location.origin) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
  });
}

// App cards: look up existing Homescreen Online catalogs without duplicating their metadata.
const placeholders = [...document.querySelectorAll(".app-card-placeholder")];
if (placeholders.length) {
  const [tools, apps] = await Promise.all([
    loadJSON(`${SITE_ROOT}custom-tools/tools.json`, []),
    loadJSON(`${SITE_ROOT}custom-apps/apps.json`, [])
  ]);
  const flatten = value => {
    if (Array.isArray(value)) return value.flatMap(flatten);
    if (value && typeof value === "object") {
      const own = (value.id || value.slug || value.name || value.title) ? [value] : [];
      return [...own, ...Object.values(value).filter(v => typeof v === "object").flatMap(flatten)];
    }
    return [];
  };
  const findItem = (catalog, id) => flatten(catalog).find(item => [item.id,item.slug,item.name,item.title].some(v => String(v || "").toLowerCase() === id.toLowerCase()));
  placeholders.forEach(node => {
    const kind = node.dataset.appType, id = node.dataset.appId;
    const item = findItem(kind === "app" ? apps : tools, id);
    if (!item) { node.innerHTML = `<span class="app-card-placeholder__icon">?</span><span><strong>${escapeHTML(id)}</strong><small>No se encontró en el catálogo</small></span>`; return; }
    const title = item.name || item.title || item.id || id;
    const description = item.description || item.summary || "Descubre esta publicación de Homescreen.";
    const preview = item.previewImage || item.image || "";
    const imageURL = preview
      ? (/^(https?:)?\//i.test(preview) ? preview : `${SITE_ROOT}${kind === "app" ? "custom-apps/" : "custom-tools/"}${preview}`)
      : "";
    const fileURL = item.file
      ? `${SITE_ROOT}${kind === "app" ? "custom-apps/" : "custom-tools/"}${item.file}`
      : "";
    const url = item.url || item.href || item.link || item.demo || item.page || fileURL || (kind === "app" ? `${SITE_ROOT}store.html` : "#");
    node.innerHTML = `${imageURL ? `<img src="${escapeHTML(imageURL)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="app-card-placeholder__icon">◇</span>`}<span><strong>${escapeHTML(title)}</strong><small>${escapeHTML(description)}</small></span><a class="app-card-open" href="${escapeHTML(url)}">${kind === "app" ? "Ver en tienda" : "Abrir"} →</a>`;
  });
}
