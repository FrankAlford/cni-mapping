import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createServer } from "node:http";

const args = process.argv.slice(2);
const defaultRoot = resolve("out");

function readRoot() {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];

    if (value === "--port" || value === "-p") {
      index += 1;
      continue;
    }

    if (!value.startsWith("-")) {
      return resolve(value);
    }
  }

  return defaultRoot;
}

const root = readRoot();

function readPort() {
  const portFlagIndex = args.findIndex((value) => value === "--port" || value === "-p");

  if (portFlagIndex >= 0 && args[portFlagIndex + 1]) {
    const parsed = Number(args[portFlagIndex + 1]);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) {
    return envPort;
  }

  return 3000;
}

const port = readPort();

if (!existsSync(root)) {
  console.error(`Static export directory not found: ${root}`);
  console.error('Run "npm run build" first to generate the "out" folder.');
  process.exit(1);
}

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".geojson": "application/geo+json; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function resolveFilePath(urlPath) {
  const sanitized = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  const requested = sanitized === "/" ? "/index.html" : sanitized;
  const primaryPath = join(root, requested);

  if (existsSync(primaryPath) && statSync(primaryPath).isFile()) {
    return primaryPath;
  }

  const htmlPath = join(root, requested, "index.html");
  if (existsSync(htmlPath) && statSync(htmlPath).isFile()) {
    return htmlPath;
  }

  const fallbackPath = join(root, `${requested}.html`);
  if (existsSync(fallbackPath) && statSync(fallbackPath).isFile()) {
    return fallbackPath;
  }

  return null;
}

const server = createServer((request, response) => {
  const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const filePath = resolveFilePath(requestUrl.pathname);

  if (!filePath) {
    response.statusCode = 404;
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    response.end("Not found");
    return;
  }

  const extension = extname(filePath).toLowerCase();
  response.statusCode = 200;
  response.setHeader("Content-Type", contentTypes[extension] ?? "application/octet-stream");
  createReadStream(filePath).pipe(response);
});

server.listen(port, () => {
  console.log(`Serving static export from ${root}`);
  console.log(`Local: http://localhost:${port}`);
});
