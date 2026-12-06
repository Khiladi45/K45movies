import { LocalVideos } from "@/components/local-videos";

export default async function LocalVideosPage({ searchParams }: { searchParams: Promise<{ file?: string }> }) {
  const { file } = await searchParams;
  return <LocalVideos initialId={typeof file === "string" ? file : undefined} />;
}
