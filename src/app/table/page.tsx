import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
import { Table } from "./Table";

export function generateMetadata(_: unknown, parent: ResolvingMetadata) {
  return pageMetadata(
    parent,
    "/table",
    "Chrondle Table · A history game with friends",
    "Build a timeline together. Five stories, one double, two to twelve players.",
  );
}

export default async function TablePage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const code = (await searchParams).room;
  return <Table initialCode={typeof code === "string" ? code.slice(0, 4).toUpperCase() : ""} />;
}
