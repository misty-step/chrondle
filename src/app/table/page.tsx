import type { Metadata } from "next";
import { invitation } from "@/lib/site";
import { Table } from "./Table";
import { parseRoomCode } from "../../../vendor/parlor/core";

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
  const { room } = await searchParams;
  const code = typeof room === "string" ? room.trim().slice(0, 4).toUpperCase() : "";
  return <Table initialCode={code} cutOff={Boolean(code) && !parseRoomCode(code).ok} />;
}
