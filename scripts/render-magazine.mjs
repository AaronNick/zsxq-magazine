#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function args(argv) {
  const out = { embedImages: true, imageMaxPx: 1600, imageQuality: 90 };
  for (let i = 2; i < argv.length; i += 1) {
    const value = argv[i];
    if (value === "--no-embed-images") out.embedImages = false;
    else if (value === "--image-max-px") out.imageMaxPx = Number(argv[++i]);
    else if (value === "--image-quality") out.imageQuality = Number(argv[++i]);
    else if (value.startsWith("--")) out[value.slice(2)] = argv[++i];
    else throw new Error(`Unexpected argument: ${value}`);
  }
  if (!Number.isInteger(out.imageMaxPx) || out.imageMaxPx < 800 || out.imageMaxPx > 4096) {
    throw new Error("--image-max-px must be an integer between 800 and 4096");
  }
  if (!Number.isInteger(out.imageQuality) || out.imageQuality < 70 || out.imageQuality > 100) {
    throw new Error("--image-quality must be an integer between 70 and 100");
  }
  return out;
}

const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
})[char]);

const editorialText = (value = "") => String(value)
  .replace(/“([^”]*)”/g, "「$1」")
  .replace(/‘([^’]*)’/g, "『$1』")
  .replace(/([\p{Script=Han}])([A-Za-z0-9])/gu, "$1 $2")
  .replace(/([A-Za-z0-9])([\p{Script=Han}])/gu, "$1 $2");

const safeColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || "") ? value : fallback;
const decode = (value = "") => { try { return decodeURIComponent(value); } catch { return value; } };

function titleEmphasis(value) {
  const values = Array.isArray(value) ? value : (value ? [value] : []);
  return [...new Set(values.map((item) => editorialText(item).trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
}

function renderTitleLine(line, emphasis) {
  const source = editorialText(line);
  const phrases = titleEmphasis(emphasis).filter((phrase) => source.includes(phrase));
  if (!phrases.length) return escapeHtml(source);
  let html = "";
  let cursor = 0;
  while (cursor < source.length) {
    const matches = phrases
      .map((phrase) => ({ phrase, index: source.indexOf(phrase, cursor) }))
      .filter((match) => match.index >= 0)
      .sort((a, b) => a.index - b.index || b.phrase.length - a.phrase.length);
    if (!matches.length) break;
    const match = matches[0];
    html += escapeHtml(source.slice(cursor, match.index));
    html += `<span>${escapeHtml(match.phrase)}</span>`;
    cursor = match.index + match.phrase.length;
  }
  return html + escapeHtml(source.slice(cursor));
}

function inline(source = "") {
  const replacements = [];
  const token = (html) => { replacements.push(html); return `%%MAG${replacements.length - 1}%%`; };
  source = source.replace(/<e\s+type="hashtag"[^>]*?title="([^"]+)"[^>]*\/>/g, (_, title) => token(`<span class="tag">${escapeHtml(decode(title))}</span>`));
  source = source.replace(/<e\s+type="mention"[^>]*?title="([^"]+)"[^>]*\/>/g, (_, title) => token(`<span class="mention">${escapeHtml(decode(title))}</span>`));
  source = source.replace(/<e\s+type="web"[^>]*?href="([^"]+)"[^>]*?title="([^"]*)"[^>]*\/>/g, (_, href, title) => token(`<a href="${escapeHtml(decode(href))}">${escapeHtml(decode(title) || decode(href))}</a>`));
  source = source.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+(?:\)[^\s)]*)?)\)/g, (_, title, href) => token(`<a href="${escapeHtml(href)}">${escapeHtml(title)}</a>`));
  source = source.replace(/`([^`]+)`/g, (_, code) => token(`<code>${escapeHtml(code)}</code>`));
  let text = escapeHtml(source);
  text = text.replace(/%%MAG(\d+)%%/g, (_, index) => replacements[Number(index)]);
  return text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function contentToHtml(content = "") {
  const lines = content.replace(/\\-/g, "-").replace(/\\\*/g, "*").split(/\r?\n/);
  let output = "";
  let list = null;
  let quote = false;
  const closeList = () => { if (list) { output += `</${list}>`; list = null; } };
  const closeQuote = () => { if (quote) { output += "</blockquote>"; quote = false; } };
  for (const raw of lines) {
    const line = raw.replace(/!\[[^\]]*\]\(https?:\/\/[^)]+\)/g, "").trim();
    if (!line) { closeList(); closeQuote(); continue; }
    const quoted = line.match(/^>\s?(.*)$/);
    if (quoted) {
      closeList();
      if (!quote) { output += "<blockquote>"; quote = true; }
      output += quoted[1] ? `<p>${inline(quoted[1])}</p>` : "<br>";
      continue;
    }
    closeQuote();
    if (/^---+$/.test(line)) { closeList(); output += "<hr>"; continue; }
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    if (heading) { closeList(); output += `<h3>${inline(heading[1])}</h3>`; continue; }
    const ordered = line.match(/^(\d+)[.、]\s+(.+)$/);
    const bullet = line.match(/^[-*●○]\s*(.+)$/);
    if (ordered || bullet) {
      const wanted = ordered ? "ol" : "ul";
      if (list !== wanted) { closeList(); list = wanted; output += `<${list}>`; }
      output += `<li>${inline(ordered ? ordered[2] : bullet[1])}</li>`;
      continue;
    }
    closeList();
    output += `<p>${inline(line)}</p>`;
  }
  closeList();
  closeQuote();
  return output;
}

let imageProcessor;
let warnedAboutImageProcessor = false;

function getImageProcessor() {
  if (imageProcessor !== undefined) return imageProcessor;
  for (const command of ["magick", "convert"]) {
    const probe = spawnSync(command, ["-version"], { encoding: "utf8" });
    if (!probe.error && probe.status === 0) {
      imageProcessor = command;
      return imageProcessor;
    }
  }
  imageProcessor = null;
  return imageProcessor;
}

function fittedDimensions(width, height, maxPx) {
  const scale = Math.min(1, maxPx / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

function compressImage(buffer, image, maxPx, quality) {
  const command = getImageProcessor();
  if (!command) {
    if (!warnedAboutImageProcessor) {
      console.warn("ImageMagick not found; embedding original images without recompression.");
      warnedAboutImageProcessor = true;
    }
    return null;
  }
  const result = spawnSync(command, [
    "-", "-auto-orient", "-resize", `${maxPx}x${maxPx}>`,
    "-strip", "-quality", String(quality), "webp:-"
  ], { input: buffer, maxBuffer: 128 * 1024 * 1024 });
  if (result.error || result.status !== 0 || !result.stdout?.length) {
    const detail = result.stderr?.toString().trim() || result.error?.message || `exit ${result.status}`;
    console.warn(`Image compression failed; embedding original image instead: ${detail}`);
    return null;
  }
  return { data: result.stdout, mime: "image/webp", ...fittedDimensions(image.width, image.height, maxPx) };
}

async function preparedImage(image, embed, maxPx, quality) {
  if (!embed || String(image.url).startsWith("data:image/")) return { ...image, src: image.url };
  const response = await fetch(image.url);
  if (!response.ok) throw new Error(`Image download failed: ${response.status} ${image.url}`);
  const original = Buffer.from(await response.arrayBuffer());
  const compressed = compressImage(original, image, maxPx, quality);
  const mime = compressed?.mime || response.headers.get("content-type")?.split(";")[0] || image.mime_type || "image/jpeg";
  const data = compressed?.data || original;
  return {
    ...image,
    width: compressed?.width || image.width,
    height: compressed?.height || image.height,
    src: `data:${mime};base64,${data.toString("base64")}`
  };
}

function groupImages(images) {
  const rows = [];
  let pending = [];
  const flush = () => {
    if (!pending.length) return;
    const count = pending.length;
    const costs = Array(count + 1).fill(Infinity);
    const previous = Array(count + 1).fill(-1);
    costs[0] = 0;
    for (let end = 1; end <= count; end += 1) {
      for (let size = 1; size <= Math.min(3, end); size += 1) {
        const start = end - size;
        const row = pending.slice(start, end);
        const ratioSum = row.reduce((sum, image) => sum + image.width / image.height, 0);
        const lonePenalty = size === 1 && count > 1 ? 2.2 : 0;
        const cost = costs[start] + (ratioSum - 3) ** 2 + lonePenalty;
        if (cost < costs[end]) { costs[end] = cost; previous[end] = start; }
      }
    }
    const grouped = [];
    for (let end = count; end > 0;) {
      const start = previous[end];
      grouped.unshift(pending.slice(start, end));
      end = start;
    }
    rows.push(...grouped);
    pending = [];
  };
  for (const image of images) {
    if (image.width / image.height >= 2.35) { flush(); rows.push([image]); }
    else pending.push(image);
  }
  flush();
  return rows;
}

function renderImages(images) {
  if (!images.length) return "";
  let imageIndex = 0;
  const rows = groupImages(images).map((row) => {
    const figures = row.map((image) => {
      const ratio = image.width / image.height;
      const shape = ratio < 0.78 ? "portrait" : ratio > 1.35 ? "landscape" : "balanced";
      imageIndex += 1;
      return `<figure class="shape-${shape}" style="--ratio:${ratio.toFixed(4)}"><img src="${escapeHtml(image.src)}" width="${image.width}" height="${image.height}" alt="原帖图片 ${imageIndex}" loading="lazy"><figcaption>${imageIndex} / ${images.length}</figcaption></figure>`;
    }).join("");
    return `<div class="figure-row${row.length === 1 ? " is-single" : ""}">${figures}</div>`;
  }).join("");
  return `<div class="figures adaptive-gallery">${rows}</div>`;
}

function resolveCover(publication, articles) {
  const cover = publication.cover;
  if (!cover || cover.mode !== "image") return null;
  const article = articles.find(({ topic }) => String(topic.topic_id) === String(cover.topic_id));
  const imageIndex = Number(cover.image_index) - 1;
  if (!article || !Number.isInteger(imageIndex) || imageIndex < 0 || !article.images[imageIndex]) {
    console.warn("Configured cover image was not found; rendering the text cover instead.");
    return null;
  }
  return {
    image: article.images[imageIndex],
    alt: editorialText(cover.alt || `《${publication.title}》封面图`),
    layout: cover.layout === "immersive" ? "immersive" : "split"
  };
}

function fileType(name = "") {
  const lower = name.toLowerCase();
  if (lower.endsWith(".html.zip")) return "ZIP";
  const extension = extname(lower).slice(1);
  return ({ html: "HTML", htm: "HTML", md: "MD", markdown: "MD", pdf: "PDF", zip: "ZIP", mp3: "MP3", m4a: "M4A", wav: "WAV", mp4: "MP4", mov: "MOV" })[extension] || (extension ? extension.toUpperCase() : "FILE");
}

function fileSize(bytes = 0) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;
}

function duration(seconds = 0) {
  if (!seconds) return "";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  return minutes ? `${minutes} 分 ${String(remainder).padStart(2, "0")} 秒` : `${remainder} 秒`;
}

function renderAttachments(files, topicUrl) {
  if (!files.length) return "";
  const items = files.map((file) => {
    const type = fileType(file.name);
    const detail = [type, fileSize(file.size), duration(file.duration)].filter(Boolean).join(" · ");
    return `<li class="attachment"><span class="attachment-icon" aria-hidden="true">${escapeHtml(type)}</span><span class="attachment-body"><strong>${escapeHtml(file.name)}</strong><small>${escapeHtml(detail)}</small></span><a href="${escapeHtml(topicUrl)}">原帖附件↗</a></li>`;
  }).join("");
  return `<section class="attachments" aria-label="随帖附件"><div class="attachments-label">随帖附件</div><ul>${items}</ul></section>`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid create_time: ${value}`);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return { year, month, compact: `${year}.${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}`, cn: `${year} 年 ${month} 月 ${day} 日` };
}

function publicationRange(articles) {
  const dates = articles.map((article) => article.date).sort((a, b) => a.compact.localeCompare(b.compact));
  const first = dates[0];
  const last = dates.at(-1);
  if (first.year === last.year && first.month === last.month) return `${first.year} 年 ${first.month} 月`;
  if (first.year === last.year) return `${first.year} 年 ${first.month} 月至 ${last.month} 月`;
  return `${first.year} 年 ${first.month} 月至 ${last.year} 年 ${last.month} 月`;
}

const options = args(process.argv);
if (!options.source || !options.edition || !options.output) {
  console.error("Usage: render-magazine.mjs --source source.json --edition edition.json --output magazine.html [--no-embed-images] [--image-max-px 1600] [--image-quality 90]");
  process.exit(2);
}

const source = JSON.parse(readFileSync(resolve(options.source), "utf8"));
const edition = JSON.parse(readFileSync(resolve(options.edition), "utf8"));
const publication = edition.publication || {};
if (!publication.title || !Array.isArray(edition.articles) || !edition.articles.length) throw new Error("Invalid edition.json");
const topics = new Map((source.topics || []).map((topic) => [String(topic.topic_id), topic]));
const seen = new Set();
const articles = [];
for (const config of edition.articles) {
  const id = String(config.topic_id);
  if (seen.has(id)) throw new Error(`Duplicate topic_id: ${id}`);
  seen.add(id);
  const topic = topics.get(id);
  if (!topic) throw new Error(`Topic ${id} is missing from source.json`);
  const images = await Promise.all((topic.images || []).map((image) => preparedImage(image, options.embedImages, options.imageMaxPx, options.imageQuality)));
  articles.push({ config, topic, images, date: formatDate(topic.create_time) });
}

const group = source.publication || {};
const groupUrl = group.group_url || `https://wx.zsxq.com/group/${group.group_id}`;
const accent = safeColor(publication.accent, "#963c30");
const accentDark = safeColor(publication.accent_dark, "#682a23");
const cssPath = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/magazine.css");
const css = readFileSync(cssPath, "utf8")
  .replaceAll("__ACCENT__", accent)
  .replaceAll("__ACCENT_DARK__", accentDark)
  .replaceAll("__PRINT_GROUP__", JSON.stringify(group.group_name || ""))
  .replaceAll("__PRINT_TITLE__", JSON.stringify(editorialText(publication.title)))
  .replaceAll("__PRINT_ISSUE__", JSON.stringify(String(publication.issue || "")));

const toc = articles.map((article, index) => `<a href="#article-${index + 1}"><b>${String(index + 1).padStart(2, "0")}</b><span>${escapeHtml(editorialText(article.config.title))}</span><time>${article.date.compact}</time></a>`).join("");
let transitionNumber = 0;
const articleHtml = articles.map((article, index) => {
  const { config, topic } = article;
  const topicUrl = `${groupUrl}/topic/${topic.topic_id}`;
  const meta = `<div class="meta"><span>${escapeHtml(topic.owner?.name || "")}</span><span>${escapeHtml(group.group_name || "")}</span><span>${article.date.cn}</span><a href="${escapeHtml(topicUrl)}">打开原帖↗</a></div>`;
  const images = renderImages(article.images);
  const attachments = renderAttachments(topic.files || [], topicUrl);
  let transition = "";
  if (config.transition_after) {
    transitionNumber += 1;
    transition = `<aside class="transition"><div><b>编者过场 ${String(transitionNumber).padStart(2, "0")}</b><p>${escapeHtml(editorialText(config.transition_after))}</p></div></aside>`;
  }
  return `<section class="article-wrap" id="article-${index + 1}"><article class="article"><header class="article-head"><div class="number">${String(index + 1).padStart(2, "0")}</div><div><h2>${escapeHtml(editorialText(config.title))}</h2>${meta}</div></header><div class="editor-note"><b>编者导读</b><p>${escapeHtml(editorialText(config.note))}</p></div><div class="original">${contentToHtml(topic.content)}${images}${attachments}</div><footer class="article-end"><strong>${escapeHtml(editorialText(publication.title))}</strong><span>${String(index + 1).padStart(2, "0")} / ${String(articles.length).padStart(2, "0")}</span></footer></article></section>${transition}`;
}).join("");

const intro = (publication.intro || []).map((paragraph, index) => `<p${index === 0 ? " class=\"lead\"" : ""}>${escapeHtml(editorialText(paragraph))}</p>`).join("");
const policy = publication.show_editorial_policy ? `<aside class="policy"><h3>本刊编辑约定</h3><ol><li>只选直接支撑本刊问题的文章。</li><li>原帖正文全文收录，不摘句拼接。</li><li>日期、图片与原帖入口一并保留。</li></ol></aside>` : "";
const introGridClass = policy ? "intro-grid" : "intro-grid intro-grid-single";
const titleLines = (publication.title_lines?.length ? publication.title_lines : [publication.title])
  .map((line) => renderTitleLine(line, publication.title_emphasis))
  .join("<br>");
const cover = resolveCover(publication, articles);
const immersiveCover = cover?.layout === "immersive";
const coverVisual = cover && !immersiveCover ? `<figure class="cover-visual"><img src="${escapeHtml(cover.image.src)}" width="${cover.image.width}" height="${cover.image.height}" alt="${escapeHtml(cover.alt)}" loading="eager" decoding="async"></figure>` : "";
const coverStyle = immersiveCover ? ` style="background-image:url('${escapeHtml(cover.image.src)}')"` : "";
const imageCount = articles.reduce((sum, article) => sum + article.images.length, 0);
const fileCount = articles.reduce((sum, article) => sum + (article.topic.files || []).length, 0);
const counts = [`${articles.length} 篇主题`, imageCount ? `${imageCount} 张配图` : "", fileCount ? `${fileCount} 个附件` : ""].filter(Boolean).join(" · ");
const compiled = formatDate(publication.compiled_date || new Date().toISOString());
const author = publication.author || articles[0].topic.owner?.name || "";

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="author" content="${escapeHtml(author)}"><meta name="description" content="${escapeHtml(group.group_name)}专题小刊《${escapeHtml(editorialText(publication.title))}》"><title>${escapeHtml(editorialText(publication.title))}｜${escapeHtml(group.group_name)}专题小刊 ${escapeHtml(publication.issue || "")}</title><style>${css}</style></head><body><nav class="bar"><div><a class="mark" href="#top">${escapeHtml(group.group_name)}</a><a class="topic" href="#top">${escapeHtml(editorialText(publication.title))}</a><a class="nav" href="#contents">目录 ↓</a></div></nav><div class="publication-shell"><header class="cover${cover ? " cover-with-image" : ""}${immersiveCover ? " cover-immersive" : ""}" id="top"${coverStyle}><div class="cover-kicker"><span>专题小刊${publication.english_label ? ` / ${escapeHtml(publication.english_label)}` : ""}</span><span>${compiled.year}.${String(compiled.month).padStart(2, "0")}</span></div><div class="cover-main"><h1>${titleLines}</h1><p class="subtitle">${escapeHtml(editorialText(publication.subtitle || ""))}</p></div>${coverVisual}<div class="cover-foot"><span>${escapeHtml(author)} / ${escapeHtml(group.group_name)}</span><span>${escapeHtml(editorialText(publication.title))}</span></div></header><main><section class="front"><div class="label">编者导读</div><div class="${introGridClass}"><div class="intro"><h2>${escapeHtml(editorialText(publication.intro_title || publication.title))}</h2>${intro}</div>${policy}</div><nav class="toc" id="contents"><h2>目录</h2>${toc}</nav></section>${articleHtml}<section class="colophon-wrap"><div class="colophon"><div class="colophon-grid"><div><div class="label">刊后</div><h2>${escapeHtml(editorialText(publication.title))}</h2><p>${escapeHtml(editorialText(publication.closing || ""))}</p></div><div><h3>刊记</h3><dl class="publication-note"><div><dt>来源星球</dt><dd><a href="${escapeHtml(groupUrl)}">${escapeHtml(group.group_name)}↗</a></dd></div><div><dt>本刊专题</dt><dd>${escapeHtml(editorialText(publication.title))}</dd></div><div><dt>编制</dt><dd>${escapeHtml(author)}</dd></div><div><dt>收录内容</dt><dd>${counts}</dd></div><div><dt>收录时段</dt><dd>${publicationRange(articles)}</dd></div><div><dt>编制日期</dt><dd>${compiled.year} 年 ${compiled.month} 月 ${compiled.compact.slice(-2) * 1} 日</dd></div></dl></div></div><small>${escapeHtml(group.group_name)} · ${escapeHtml(editorialText(publication.title))}</small></div></section></main></div></body></html>`;
writeFileSync(resolve(options.output), html);
console.log(`${resolve(options.output)}\t${Buffer.byteLength(html)} bytes\t${articles.length} topics`);
