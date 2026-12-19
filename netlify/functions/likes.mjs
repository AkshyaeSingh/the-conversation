import { getStore } from "@netlify/blobs";
import { IDS, VISITOR, readAll, setLike } from "../lib/likes.mjs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

export default async (req) => {
  const store = getStore({ name: "program-likes", consistency: "strong" });
  try {
    if (req.method === "GET") return json({ counts: await readAll(store) });
    if (req.method === "POST") {
      let body;
      try {
        body = await req.json();
      } catch {
        return json({ error: "bad json" }, 400);
      }
      const { id, visitor, action } = body || {};
      if (!IDS.includes(id) || !VISITOR.test(visitor || "") || (action !== "like" && action !== "unlike")) {
        return json({ error: "bad request" }, 400);
      }
      const count = await setLike(store, id, visitor, action === "like");
      return json({ id, count });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (err) {
    console.error(err);
    return json({ error: "server error" }, 500);
  }
};

export const config = { path: "/api/likes" };
