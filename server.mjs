import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const PORT = Number(process.env.OPENROUTER_UI_PORT || 8788);
const API_KEY = process.env.OPENROUTER_API_KEY || "";
const API_BASE = "https://openrouter.ai/api/v1";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function requireApiKey(res) {
  if (API_KEY) return true;
  sendJson(res, 500, {
    error:
      "OPENROUTER_API_KEY is missing. Set it before starting the local UI.",
  });
  return false;
}

async function openRouterFetch(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://127.0.0.1:8788",
      "X-Title": "Vini OpenRouter UI",
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const message =
      data?.error?.message || data?.message || `OpenRouter error ${response.status}`;
    throw new Error(message);
  }

  return data;
}

function normalizeModels(rawModels) {
  return (rawModels || [])
    .map((model) => ({
      id: model.id,
      name: model.name || model.id,
      description: model.description || "",
      context_length: model.context_length || 0,
      pricing: model.pricing || {},
      top_provider: model.top_provider || {},
      promptPrice: Number(model.pricing?.prompt || 0),
      completionPrice: Number(model.pricing?.completion || 0),
      isFree:
        model.id?.includes(":free") ||
        (Number(model.pricing?.prompt || 0) === 0 &&
          Number(model.pricing?.completion || 0) === 0),
    }))
    .sort((a, b) => {
      if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

async function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const requestPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.join(publicDir, requestPath);

  if (!filePath.startsWith(publicDir) || !existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath);
  const content = await readFile(filePath);
  res.writeHead(200, {
    "Content-Type": mimeTypes[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  res.end(content);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "GET" && url.pathname === "/api/models") {
      if (!requireApiKey(res)) return;
      const data = await openRouterFetch("/models");
      const models = normalizeModels(data.data);
      sendJson(res, 200, { models });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/chat") {
      if (!requireApiKey(res)) return;
      const rawBody = await readBody(req);
      const body = rawBody ? JSON.parse(rawBody) : {};
      const payload = {
        model: body.model,
        messages: body.messages,
        temperature: Number.isFinite(body.temperature) ? body.temperature : 0.7,
      };

      const data = await openRouterFetch("/chat/completions", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      sendJson(res, 200, {
        id: data.id,
        model: data.model,
        message: data.choices?.[0]?.message || { role: "assistant", content: "" },
      });
      return;
    }

    await serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, {
      error: error instanceof Error ? error.message : "Unexpected server error",
    });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`OpenRouter UI listening on http://127.0.0.1:${PORT}`);
});

