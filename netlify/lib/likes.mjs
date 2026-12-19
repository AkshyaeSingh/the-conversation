// Likes for the program cards. Each like is its own record, keyed by card and
// an anonymous per-browser id, so writes never collide and a browser can like
// a card once. A card's count is the number of records under its prefix.
export const IDS = ["crossfire", "premieres", "briefings", "creator-lab", "studio"];
export const VISITOR = /^[a-z0-9]{16,40}$/;

const prefix = (id) => `like/${id}/`;

async function countOne(store, id) {
  const { blobs } = await store.list({ prefix: prefix(id) });
  return blobs.length;
}

export async function readAll(store) {
  const counts = {};
  await Promise.all(IDS.map(async (id) => (counts[id] = await countOne(store, id))));
  return counts;
}

export async function setLike(store, id, visitor, on) {
  const key = prefix(id) + visitor;
  if (on) await store.setJSON(key, { at: Date.now() });
  else await store.delete(key);
  return countOne(store, id);
}
