import type { Metadata } from "next";
import { invitation } from "@/lib/site";
import { Table } from "./Table";

interface PageProps {
  searchParams: Promise<{ room?: string }>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  if ((await searchParams).room) return invitation("Table");
  return {
    title: "Chrondle Table · A history game with friends",
    description: "Build a timeline together. Five stories, one double, two to twelve players.",
  };
}

export default async function TablePage({ searchParams }: PageProps) {
  const code = (await searchParams).room;
  return <Table initialCode={typeof code === "string" ? code.slice(0, 4).toUpperCase() : ""} />;
}
