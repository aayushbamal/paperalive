import type { Metadata } from "next";
import Link from "next/link";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  EditionOutline,
  InteractiveBlock,
  InteractiveEdition,
} from "@/lib/schemas/edition";
import { ShareEditionClient } from "@/components/edition/ShareEditionClient";
import { PaperAliveLogo } from "@/components/brand/PaperAliveLogo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase || !/^[a-z0-9-]{4,80}$/i.test(slug)) {
    return {
      title: "Shared edition not found — PaperAlive",
      robots: { index: false, follow: false },
    };
  }

  const { data: paper } = await supabase
    .from("papers")
    .select("title, subtitle")
    .eq("share_slug", slug)
    .in("visibility", ["public", "unlisted"])
    .not("arxiv_id", "is", null)
    .maybeSingle();

  if (!paper) {
    return {
      title: "Edition unavailable — PaperAlive",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${paper.title} — PaperAlive`,
    description: paper.subtitle ?? undefined,
  };
}

export default async function SharedEditionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();

  if (!supabase || !/^[a-z0-9-]{4,80}$/i.test(slug)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <PaperAliveLogo size={36} />
        <p className="font-editorial text-2xl text-[#18181B]">Shared edition not found</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Return to PaperAlive
        </Link>
      </main>
    );
  }

  const { data: paper } = await supabase
    .from("papers")
    .select("id, arxiv_id, visibility, share_slug, editions(id, outline_json, edition_sections(section_id, blocks_json))")
    .eq("share_slug", slug)
    .in("visibility", ["public", "unlisted"])
    .not("arxiv_id", "is", null)
    .maybeSingle();

  const edRow = paper && (Array.isArray(paper.editions) ? paper.editions[0] : paper.editions);
  if (!paper || !edRow) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#FAF9F6] p-6 text-center">
        <PaperAliveLogo size={36} />
        <p className="font-editorial text-2xl text-[#18181B]">This edition is private or no longer shared</p>
        <Link href="/" className="text-xs font-medium text-[#0F766E] hover:underline">
          Explore PaperAlive
        </Link>
      </main>
    );
  }

  const outline = edRow.outline_json as EditionOutline;
  const sectionMap = new Map<string, InteractiveBlock[]>(
    ((edRow.edition_sections as Array<{ section_id: string; blocks_json: InteractiveBlock[] }>) ?? []).map(
      (s) => [s.section_id, s.blocks_json],
    ),
  );

  const edition: InteractiveEdition = {
    schemaVersion: "2.0",
    id: edRow.id as string,
    arxivId: paper.arxiv_id ?? undefined,
    meta: outline.meta,
    glossary: outline.glossary,
    sections: outline.sections.map((s) => ({
      ...s,
      blocks: sectionMap.get(s.id) ?? [],
    })),
  };

  return <ShareEditionClient edition={edition} />;
}
