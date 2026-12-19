import { getStore } from "@netlify/blobs";
import { VISITOR, clean, check, listNotes, addNote, deleteNote } from "../lib/notes.mjs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const ipHash = async (ip) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("tc-notes:" + (ip || "unknown")))).slice(0, 10);
const randId = () => hex(crypto.getRandomValues(new Uint8Array(4)));

export default async (req, context) => {
  const store = getStore({ name: "program-notes", consistency: "strong" });
  try {
    if (req.method === "GET") {
      const visitor = new URL(req.url).searchParams.get("visitor") || "";
      return json({ notes: await listNotes(store, VISITOR.test(visitor) ? visitor : "") });
    }
    if (req.method === "POST") {
      let body;
      try {
        body = await req.json();
      } catch {
        return json({ error: "bad json" }, 400);
      }
      const { visitor, action } = body || {};
      if (!VISITOR.test(visitor || "")) return json({ error: "bad request" }, 400);
      if (action === "delete") {
        if (!/^[a-f0-9]{8}$/.test(body.id || "")) return json({ error: "bad request" }, 400);
        return json({ deleted: await deleteNote(store, { visitor, id: body.id }) });
      }
      if (action !== "add") return json({ error: "bad request" }, 400);
      const text = clean(body.text);
      const problem = check(text);
      if (problem) return json({ error: problem }, 422);
      const result = await addNote(store, { visitor, ipHash: await ipHash(context?.ip), text, rand: randId() });
      return result.error ? json(result, 429) : json(result);
    }
    return json({ error: "method not allowed" }, 405);
  } catch (err) {
    console.error(err);
    return json({ error: "server error" }, 500);
  }
};

export const config = { path: "/api/notes" };
