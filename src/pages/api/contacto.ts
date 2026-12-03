// src/pages/api/contacto.ts
// Única ruta del sitio que se renderiza a demanda (prerender = false): todo lo demás sigue
// siendo estático. En Vercel se despliega como función; en `astro dev` corre igual, así que el
// formulario se prueba local sin `vercel dev`.
// Entrega el formulario a nuestro propio servidor de correo: firma los datos y la API de Correo
// los deja en los buzones de hola@. No interviene ningún proveedor de envío.
//
// Variables de entorno requeridas en Vercel: CONTACTO_SECRETO y TURNSTILE_SECRETO (CONTACTO_URL solo
// para pruebas). Sin cualquiera de los dos la función responde 503 y el formulario muestra el correo
// como alternativa.

import type { APIContext } from "astro";
import { createHmac } from "node:crypto";

export const prerender = false;

const BUZON = "hola@coworkers.cl";
const API = "https://central.coworkers.cl/correo/entrada/contacto";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Mínimo de segundos entre que se pinta el formulario y se envía. Un bot rellena al instante. */
const MIN_SEGUNDOS = 3;

/** Cloudflare dice si el token del formulario es bueno. Ante cualquier duda, no pasa. */
async function esPersona(
  secreto: string,
  token: unknown,
  ip: string,
): Promise<boolean> {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const r = await fetch(SITEVERIFY, {
      method: "POST",
      body: new URLSearchParams({
        secret: secreto,
        response: token,
        remoteip: ip,
      }),
      signal: AbortSignal.timeout(3_000),
    });
    const { success } = (await r.json()) as { success?: unknown };
    return success === true;
  } catch (e) {
    console.error("[contacto] no se pudo verificar Turnstile", e);
    return false;
  }
}

/** Ventana y tope por IP. Es memoria del contenedor: se pierde en frío y no se comparte entre
 *  instancias. Frena el ruido repetido, no un ataque distribuido; para eso está el honeypot. */
const VENTANA_MS = 60_000;
const TOPE_VENTANA = 5;
const vistos = new Map<string, number[]>();

function limitado(ip: string): boolean {
  const ahora = Date.now();
  const previos = (vistos.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  previos.push(ahora);
  vistos.set(ip, previos);
  if (vistos.size > 500) vistos.clear(); // techo de memoria, no es un caché
  return previos.length > TOPE_VENTANA;
}

const limpiar = (v: unknown, max: number): string =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .trim()
        .slice(0, max)
        .toWellFormed() // el corte puede partir un emoji
    : "";

const json = (estado: number, cuerpo: Record<string, unknown>) =>
  new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

export async function POST({
  request,
  clientAddress,
}: APIContext): Promise<Response> {
  const ip =
    clientAddress ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "sin-ip";
  if (limitado(ip)) {
    return json(429, {
      error: "Demasiados envíos seguidos. Intenta en un minuto.",
    });
  }

  // Sin JavaScript el formulario postea nativo como form-urlencoded. En ese caso no sirve
  // devolver JSON (el navegador lo pintaría crudo): se responde con una redirección a /gracias.
  const tipo = request.headers.get("content-type") ?? "";
  const nativo = !tipo.includes("application/json");

  const responder = (estado: number, cuerpo: { error?: string }): Response => {
    if (!nativo) return json(estado, estado < 400 ? { ok: true } : cuerpo);
    return new Response(null, {
      status: 303,
      headers: { location: estado < 400 ? "/gracias" : "/gracias#problema" },
    });
  };

  let datos: Record<string, unknown>;
  try {
    datos = nativo
      ? Object.fromEntries(await request.formData())
      : await request.json();
  } catch {
    return responder(400, { error: "No pudimos leer el formulario." });
  }

  // Honeypot: campo oculto que una persona nunca ve. Si viene lleno, es un bot.
  // Se responde 200 a propósito: el bot cree que funcionó y no reintenta.
  if (limpiar(datos.empresa_web, 200)) return responder(200, {});

  const noVerificado = () =>
    responder(400, {
      error:
        "No pudimos verificar el envío. Reintenta o escríbenos a " +
        BUZON +
        ".",
    });

  // Sin `ts` válido (o enviado demasiado rápido) no sale nada. Se responde con error y no con un
  // falso «listo»: una persona sin JavaScript o con el reloj corrido tiene que enterarse.
  const abierto = Number(datos.ts || NaN);
  if (!((Date.now() - abierto) / 1000 >= MIN_SEGUNDOS)) return noVerificado();

  const nombre = limpiar(datos.nombre, 120);
  const telefono = limpiar(datos.telefono, 40);
  const correo = limpiar(datos.correo, 200);
  const mensaje = limpiar(datos.mensaje, 2000);

  if (nombre.length < 2) return responder(400, { error: "Falta tu nombre." });
  if (telefono.replace(/\D/g, "").length < 8) {
    return responder(400, { error: "Revisa el teléfono: faltan dígitos." });
  }
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
    return responder(400, { error: "Ese correo no se ve bien escrito." });
  }

  const secreto =
    process.env.CONTACTO_SECRETO ?? import.meta.env?.CONTACTO_SECRETO;
  const turnstile =
    process.env.TURNSTILE_SECRETO ?? import.meta.env?.TURNSTILE_SECRETO;
  const fallo = (estado: number) =>
    responder(estado, {
      error: "No pudimos enviarlo. Escríbenos a " + BUZON + ".",
    });
  if (!secreto || !turnstile) {
    console.error("[contacto] falta CONTACTO_SECRETO o TURNSTILE_SECRETO");
    return fallo(503);
  }
  if (!(await esPersona(turnstile, datos["cf-turnstile-response"], ip))) {
    return noVerificado();
  }

  const cuerpo = JSON.stringify({ nombre, telefono, correo, mensaje, ip });
  const momento = String(Math.floor(Date.now() / 1000));

  try {
    const r = await fetch(
      process.env.CONTACTO_URL ?? import.meta.env?.CONTACTO_URL ?? API,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-momento": momento,
          "x-firma": createHmac("sha256", secreto)
            .update(`${momento}.${cuerpo}`)
            .digest("hex"),
        },
        body: cuerpo,
        redirect: "manual",
        // Con los 3 s de Turnstile, menos que los 10 s en que Vercel puede cortar la función con su
        // propia página de error.
        signal: AbortSignal.timeout(6_000),
      },
    );

    if (r.status === 429) {
      return responder(429, {
        error: "Demasiados envíos seguidos. Intenta más tarde.",
      });
    }
    // La API responde 200 sin cuerpo; un 200 en HTML es un desafío o una página intermedia.
    const html = r.headers.get("content-type")?.includes("text/html");
    if (r.status !== 200 || html) {
      console.error("[contacto] la API respondió", r.status, await r.text());
      return fallo(502);
    }
  } catch (e) {
    console.error("[contacto] fallo de red", e);
    return fallo(502);
  }

  return responder(200, {});
}

/** Cualquier otro método: el formulario solo postea. */
export function GET(): Response {
  return json(405, { error: "Método no permitido." });
}

export const ALL = GET;
