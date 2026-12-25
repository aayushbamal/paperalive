import { handleNarrate } from "@/lib/api/narrate";

export async function POST(req: Request): Promise<Response> {
  return handleNarrate(req);
}
