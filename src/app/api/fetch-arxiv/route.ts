import { handleFetchArxiv } from "@/lib/api/fetch-arxiv";

export async function GET(req: Request): Promise<Response> {
  return handleFetchArxiv(req);
}
