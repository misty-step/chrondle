import { illustration, printId } from "@/lib/storyArt";
export function StoryImage({
  story,
  className = "story-stamp",
}: {
  story: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-print={printId(story)}
      className={className}
      style={{ backgroundImage: illustration(story) }}
    />
  );
}
