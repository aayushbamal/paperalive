import type { InteractiveEdition } from "@/lib/schemas/edition";
import { ATTENTION_EDITION } from "@/data/editions/attention";

export const EDITIONS: InteractiveEdition[] = [ATTENTION_EDITION];

export function getEditionById(id: string): InteractiveEdition | undefined {
  return EDITIONS.find((edition) => edition.id === id);
}
