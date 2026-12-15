import { illustration, printId } from "@/lib/storyArt";
export function StoryImage({
  story,
  year,
  print,
  className = "story-stamp",
}: {
  story: string;
  year?: number;
  print?: string;
  className?: string;
}) {
  // During a Table vote only the opaque image ID may leave the server.
  const id = year === undefined ? print : printId(year, story);
  const backgroundImage = illustration(id);
  if (!backgroundImage) return null;
  return (
    <span aria-hidden="true" data-print={id} className={className} style={{ backgroundImage }} />
  );
}
