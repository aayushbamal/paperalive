import { handleCustomSim } from "@/lib/api/custom-sim";

export async function POST(req: Request): Promise<Response> {
  return handleCustomSim(req);
}
