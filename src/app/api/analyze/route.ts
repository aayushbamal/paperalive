import { handleAnalyze } from "@/lib/api/analyze";

export async function POST(req: Request): Promise<Response> {
  return handleAnalyze(req);
}
