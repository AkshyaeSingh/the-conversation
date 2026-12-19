// Visitor ideas stuck on the "And many more" card. Each note is its own record:
//   note/<time base36>-<ip hash>-<visitor id>-<random>  ->  { text }
// so writes never collide, notes sort newest-first by key, and per-browser and
// per-network limits can be counted from the key names alone.
export const VISITOR = /^[a-z0-9]{16,40}$/;
export const LIMITS = { maxChars: 80, minChars: 3, perVisitor: 3, perIp: 8, maxTotal: 300, show: 24 };

const PREFIX = "note/";
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|ai|io|co|xyz|ly|gg|me|app|dev|info|biz|ru|cn|tk)\b/i;
const BLOCK = [
  /f+[u*]+c+k/i, /\bsh[i1!]+t/i, /\bc+u+n+t/i, /b[i1!]+t+c+h/i, /a+s+s+h+o+l+e/i, /\bd[i1!]+c?k+s?\b/i,
  /p+u+s+s+y/i, /n+[i1!]+g+(?:a|e|u)/i, /f+[a@]+g+(?:g|o)/i, /r+[e3]+t+[a@]+r+d/i, /wh[o0]+re/i,
  /\bsl[u]+t/i, /\bporn/i, /\brap(?:e|ist)\b/i, /\bkys\b/i, /kill\s+yourself/i,
];

export function clean(raw) {
  return String(raw ?? "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Returns an error message for the visitor, or null when the text is fine.
export function check(text) {
  const n = [...text].length;
  if (n < LIMITS.minChars) return "Write a few words first.";
  if (n > LIMITS.maxChars) return `Keep it under ${LIMITS.maxChars} characters.`;
  if (LINK.test(text)) return "No links, please.";
  if (BLOCK.some((re) => re.test(text))) return "Let's keep it kind.";
  return null;
}

const parse = (key) => {
  const [ts, ip, visitor, rand] = key.slice(PREFIX.length).split("-");
  return { key, ts, ip, visitor, rand };
};

async function allKeys(store) {
  const { blobs } = await store.list({ prefix: PREFIX });
  return blobs.map((b) => parse(b.key)).sort((a, b) => (a.key < b.key ? 1 : -1));
}

export async function listNotes(store, visitor) {
  const keys = (await allKeys(store)).slice(0, LIMITS.show);
  const notes = await Promise.all(
    keys.map(async (k) => {
      const v = await store.get(k.key, { type: "json" });
      return v && typeof v.text === "string" ? { id: k.rand, text: v.text, mine: !!visitor && k.visitor === visitor } : null;
    })
  );
  return notes.filter(Boolean);
}

export async function addNote(store, { visitor, ipHash, text, now = Date.now(), rand }) {
  const keys = await allKeys(store);
  if (keys.length >= LIMITS.maxTotal) return { error: "The board is full right now. Thank you!" };
  if (keys.filter((k) => k.visitor === visitor).length >= LIMITS.perVisitor) return { error: `You've added ${LIMITS.perVisitor} ideas already. Thank you!` };
  if (keys.filter((k) => k.ip === ipHash).length >= LIMITS.perIp) return { error: "Lots of ideas from your network already. Thank you!" };
  const id = rand;
  const key = `${PREFIX}${now.toString(36).padStart(9, "0")}-${ipHash}-${visitor}-${id}`;
  await store.setJSON(key, { text });
  return { note: { id, text, mine: true } };
}

export async function deleteNote(store, { visitor, id }) {
  const match = (await allKeys(store)).find((k) => k.visitor === visitor && k.rand === id);
  if (!match) return false;
  await store.delete(match.key);
  return true;
}
