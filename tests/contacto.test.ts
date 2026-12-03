import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { beforeEach, test } from "node:test";
import { POST } from "../src/pages/api/contacto.ts";

const SECRETO = "s3creto";
const URL_API = "https://central.coworkers.cl/correo/entrada/contacto";
const DATOS = {
  nombre: "Ana",
  telefono: "+56 9 1234 5678",
  correo: "ana.cliente@example.cl",
  mensaje: "Quiero una reunión",
};
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Lo que agrega el navegador además de lo que escribe la persona. */
const navegador = () => ({
  ts: String(Date.now() - 10_000),
  "cf-turnstile-response": "token-bueno",
});

const firma = (momento: string, cuerpo: string) =>
  createHmac("sha256", SECRETO).update(`${momento}.${cuerpo}`).digest("hex");

let llamadas: { url: string; init: RequestInit }[] = [];
let responde: () => Response;
let verificaciones: URLSearchParams[] = [];
let verifica: () => Response;
let visitante = 0;

beforeEach(() => {
  process.env.CONTACTO_SECRETO = SECRETO;
  process.env.TURNSTILE_SECRETO = "t0ken";
  verificaciones = [];
  verifica = () => Response.json({ success: true });
  delete process.env.CONTACTO_URL;
  llamadas = [];
  responde = () => new Response(null, { status: 200 });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (url === SITEVERIFY) {
      verificaciones.push(init.body as URLSearchParams);
      return verifica();
    }
    llamadas.push({ url, init });
    return responde();
  }) as typeof fetch;
  console.error = () => {};
});

/** Cada envío sale de una IP distinta para no chocar con el límite de la propia función. */
async function enviar(
  campos: Record<string, string | undefined> = DATOS,
  nativo = false,
) {
  // Un campo en `undefined` no viaja: así se prueba que falte.
  const datos = JSON.parse(JSON.stringify({ ...navegador(), ...campos }));
  const ip = `203.0.113.${++visitante}`;
  const request = new Request("https://coworkers.cl/api/contacto", {
    method: "POST",
    headers: nativo ? {} : { "content-type": "application/json" },
    body: nativo ? new URLSearchParams(datos) : JSON.stringify(datos),
  });
  const r = await POST({ request, clientAddress: ip } as never);
  return { r, ip };
}

test("el vector común de la firma coincide con la API", () => {
  assert.equal(
    firma("1700000000", '{"nombre":"Ana"}'),
    "660f16ef44b468861a96993d430971c4ffd068e5f48b0659ae96dcb014b7758c",
  );
});

test("firma y envía los campos con la IP del visitante", async () => {
  const { r, ip } = await enviar({ ...DATOS, para: "victima@example.cl" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
  assert.equal(llamadas.length, 1);
  const { url, init } = llamadas[0];
  assert.equal(url, URL_API);
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "manual");
  assert.ok(init.signal);
  const cuerpo = init.body as string;
  assert.deepEqual(JSON.parse(cuerpo), { ...DATOS, ip });
  const cabeceras = new Headers(init.headers);
  const momento = cabeceras.get("x-momento")!;
  assert.ok(Math.abs(Date.now() / 1000 - Number(momento)) < 5);
  assert.equal(cabeceras.get("x-firma"), firma(momento, cuerpo));
});

test("deja de esperar antes de que Vercel corte la función a los 10 s", async (t) => {
  const plazo = t.mock.method(AbortSignal, "timeout");
  await enviar();
  assert.deepEqual(
    plazo.mock.calls.map((c) => c.arguments[0]),
    [3_000, 6_000],
  );
});

test("CONTACTO_URL reemplaza la dirección", async () => {
  process.env.CONTACTO_URL = "http://127.0.0.1:9/prueba";
  await enviar();
  assert.equal(llamadas[0].url, "http://127.0.0.1:9/prueba");
});

test("sin secreto responde 503 y no llama a nadie", async () => {
  delete process.env.CONTACTO_SECRETO;
  const { r } = await enviar();
  assert.equal(r.status, 503);
  assert.match((await r.json()).error, /hola@coworkers\.cl/);
  assert.equal(llamadas.length, 0);
});

test("el límite de la API se explica a la persona", async () => {
  responde = () => new Response("{}", { status: 429 });
  const { r } = await enviar();
  assert.equal(r.status, 429);
  assert.equal(
    (await r.json()).error,
    "Demasiados envíos seguidos. Intenta más tarde.",
  );
});

for (const [caso, respuesta] of Object.entries({
  "API con error": () => new Response("{}", { status: 500 }),
  "página de error": () =>
    new Response("<html>", {
      status: 403,
      headers: { "content-type": "text/html" },
    }),
  "desafío con 200": () =>
    new Response("<html>", {
      headers: { "content-type": "text/html; charset=UTF-8" },
    }),
  redirección: () =>
    new Response(null, { status: 303, headers: { location: "/accede" } }),
  "red caída": (): Response => {
    throw new TypeError("fetch failed");
  },
})) {
  test(`${caso}: 502 con el correo como alternativa`, async () => {
    responde = respuesta;
    const { r } = await enviar();
    assert.equal(r.status, 502);
    assert.match((await r.json()).error, /hola@coworkers\.cl/);
  });
}

test("un emoji cortado por el límite no viaja a medias", async () => {
  await enviar({ ...DATOS, nombre: "a".repeat(119) + "😀" });
  const { nombre } = JSON.parse(llamadas[0].init.body as string);
  assert.ok(nombre.isWellFormed());
});

test("la trampa antibots responde 200 sin enviar", async () => {
  const { r } = await enviar({ ...DATOS, empresa_web: "spam" });
  assert.equal(r.status, 200);
  assert.equal(llamadas.length, 0);
});

for (const [caso, ts] of Object.entries({
  "sin ts": undefined,
  "ts vacío": "",
  "ts que no es número": "ayer",
  "ts de recién": String(Date.now() + 60_000),
})) {
  test(`${caso}: se rechaza sin generar correo`, async () => {
    const { r } = await enviar({ ...DATOS, ts });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /hola@coworkers\.cl/);
    assert.equal(llamadas.length + verificaciones.length, 0);
  });
}

test("el token de Turnstile se verifica con el secreto y la IP", async () => {
  const { ip } = await enviar();
  assert.deepEqual(Object.fromEntries(verificaciones[0]), {
    secret: "t0ken",
    response: "token-bueno",
    remoteip: ip,
  });
});

for (const [caso, preparar] of Object.entries({
  "sin token": () => ({ "cf-turnstile-response": undefined }),
  "token rechazado": () => {
    verifica = () => Response.json({ success: false });
    return {};
  },
  "Turnstile caído": () => {
    verifica = () => {
      throw new TypeError("fetch failed");
    };
    return {};
  },
})) {
  test(`${caso}: se rechaza y ofrece el correo`, async () => {
    const { r } = await enviar({ ...DATOS, ...preparar() });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /hola@coworkers\.cl/);
    assert.equal(llamadas.length, 0);
  });
}

test("sin secreto de Turnstile responde 503", async () => {
  delete process.env.TURNSTILE_SECRETO;
  const { r } = await enviar();
  assert.equal(r.status, 503);
  assert.equal(llamadas.length, 0);
});

test("sin JavaScript no hay token: va al aviso de problema", async () => {
  const { r } = await enviar({ ...DATOS, ts: "" }, true);
  assert.equal(r.headers.get("location"), "/gracias#problema");
  assert.equal(llamadas.length, 0);
});

test("el envío nativo con todo en regla redirige a /gracias", async () => {
  const bien = await enviar(DATOS, true);
  assert.equal(bien.r.status, 303);
  assert.equal(bien.r.headers.get("location"), "/gracias");
  responde = () => new Response("{}", { status: 500 });
  const mal = await enviar(DATOS, true);
  assert.equal(mal.r.headers.get("location"), "/gracias#problema");
});
