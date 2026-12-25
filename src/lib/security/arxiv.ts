const ARXIV_ID_RE =
  /^(\d{4}\.\d{4,5}(v\d+)?|[a-z-]+(\.[A-Z]{2})?\/\d{7}(v\d+)?)$/;

const ALLOWED_ARXIV_HOSTS = new Set(["arxiv.org", "export.arxiv.org"]);

export function validateArxivId(raw: string): string | null {
  const input = raw.trim();
  if (!input || input.length > 200) return null;

  if (ARXIV_ID_RE.test(input)) return input;

  // Allow canonical https://arxiv.org/abs/<id> or /pdf/<id>(.pdf)
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_ARXIV_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const match = parsed.pathname.match(/^\/(?:abs|pdf)\/(.+?)(?:\.pdf)?$/);
    if (!match) return null;
    const id = match[1];
    return ARXIV_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

export function isAllowedArxivRedirect(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_ARXIV_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

export function buildArxivPdfUrl(id: string): string {
  const clean = validateArxivId(id);
  if (!clean) throw new Error("Invalid arXiv ID");
  return `https://arxiv.org/pdf/${clean}.pdf`;
}
