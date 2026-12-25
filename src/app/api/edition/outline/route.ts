import { handleEditionOutline } from "@/lib/api/edition";

export async function POST(req: Request): Promise<Response> {
  return handleEditionOutline(req);
}
