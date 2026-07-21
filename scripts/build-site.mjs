import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = dirname(__dirname);
const DIST = join(ROOT, "dist");

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const escapeHtml = (value) => value
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;");

const copyIntoDist = (relativePath) => {
  const source = join(ROOT, relativePath);
  const target = join(DIST, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true });
};

const titleFromHtml = (path) => {
  const content = readFileSync(path, "utf8");
  const match = content.match(/<title>(.*?)<\/title>/is);
  return match ? match[1] : path.split("/").at(-1);
};

const titleFromMarkdown = (path) => {
  const content = readFileSync(path, "utf8");
  const heading = content.split("\n").find((line) => line.startsWith("# "));
  return heading ? heading.replace(/^#\s+/, "").trim() : path.split("/").at(-1);
};

const relativeLinks = (relativeDir, extension) => {
  const absoluteDir = join(ROOT, relativeDir);
  if (!existsSync(absoluteDir)) return [];

  return readdirSync(absoluteDir)
    .filter((name) => name.endsWith(extension))
    .sort()
    .map((name) => {
      const relativePath = `${relativeDir}/${name}`;
      const absolutePath = join(ROOT, relativePath);
      const title = extension === ".html" ? titleFromHtml(absolutePath) : titleFromMarkdown(absolutePath);
      return [relativePath, title];
    });
};

if (existsSync(join(ROOT, "lessons"))) copyIntoDist("lessons");
if (existsSync(join(ROOT, "reference"))) copyIntoDist("reference");
if (existsSync(join(ROOT, "learning-records"))) copyIntoDist("learning-records");
if (existsSync(join(ROOT, "06-dsl-mini-gem"))) copyIntoDist("06-dsl-mini-gem");

[
  "README.md",
  "MISSION.md",
  "RESOURCES.md",
  "NOTES.md",
  "01-how-gems-work.md",
  "02-method-lookup.md",
  "03-singleton-classes.md",
  "04-extend-and-eager-load.md",
  "05-dsl-techniques.md",
  "07-methods-introspection.md"
].forEach((file) => {
  if (existsSync(join(ROOT, file))) copyIntoDist(file);
});

const lessons = relativeLinks("lessons", ".html");
const references = relativeLinks("reference", ".html");
const records = relativeLinks("learning-records", ".md");
const modules = readdirSync(ROOT)
  .filter((name) => /^0\d-.*\.md$/.test(name))
  .sort()
  .map((name) => [name, titleFromMarkdown(join(ROOT, name))]);

const renderList = (items) => items.map(([path, title]) => `          <li><a href="/${escapeHtml(path)}">${escapeHtml(title)}</a></li>`).join("\n");

const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ruby Internals Guide</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #f6f3ed;
      --paper: #fffdf8;
      --ink: #1f1d1a;
      --muted: #6a6258;
      --rule: #ddd4c4;
      --accent: #7a2e2e;
      --accent-soft: #efe4dd;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font: 18px/1.6 Georgia, "Times New Roman", serif;
    }
    main {
      max-width: 920px;
      margin: 0 auto;
      padding: 48px 24px 72px;
    }
    h1, h2 {
      line-height: 1.15;
      font-weight: 600;
      margin: 0 0 16px;
    }
    h1 { font-size: 2.5rem; }
    h2 {
      font-size: 1.2rem;
      margin-top: 34px;
      padding-top: 10px;
      border-top: 1px solid var(--rule);
    }
    p, li { max-width: 72ch; }
    .lede { color: var(--muted); }
    .card {
      background: var(--paper);
      border: 1px solid var(--rule);
      padding: 18px;
      margin: 18px 0;
    }
    .mission {
      background: var(--accent-soft);
      border-left: 4px solid var(--accent);
    }
    a { color: var(--accent); }
    ul { padding-left: 20px; }
    code {
      font-family: "SFMono-Regular", Consolas, monospace;
      font-size: 0.92em;
      background: #f3efe8;
      padding: 0.1em 0.32em;
      border-radius: 4px;
    }
  </style>
</head>
<body>
  <main>
    <h1>Ruby Internals Guide</h1>
    <p class="lede">A study site for short lessons, references, and source modules. Connect this repo to Cloudflare Workers Builds and each push to <code>main</code> will publish a fresh version from Cloudflare.</p>

    <div class="card mission">
      <strong>Mission</strong><br>
      Interview-grade Ruby internals mastery from a beginner starting point, with short practical lessons, extra theory, and retrieval drills.
    </div>

    <h2>Lessons</h2>
    <div class="card">
      <ul>
${renderList(lessons)}
      </ul>
    </div>

    <h2>Reference</h2>
    <div class="card">
      <ul>
${renderList(references)}
      </ul>
    </div>

    <h2>Core Modules</h2>
    <div class="card">
      <ul>
${renderList(modules)}
        <li><a href="/06-dsl-mini-gem/README.md">06 - DSL Mini Gem</a></li>
      </ul>
    </div>

    <h2>Learning Record</h2>
    <div class="card">
      <ul>
${renderList(records)}
      </ul>
    </div>

    <h2>Workspace Docs</h2>
    <div class="card">
      <ul>
        <li><a href="/MISSION.md">Mission</a></li>
        <li><a href="/RESOURCES.md">Resources</a></li>
        <li><a href="/NOTES.md">Notes</a></li>
        <li><a href="/README.md">Curriculum README</a></li>
      </ul>
    </div>
  </main>
</body>
</html>
`;

writeFileSync(join(DIST, "index.html"), indexHtml);
