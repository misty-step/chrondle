import { Table } from "./Table";

export const metadata = {
  title: "Chrondle Table · A history game with friends",
  description: "Build a timeline together. Five stories, one double, two to twelve players.",
};

export default async function TablePage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string }>;
}) {
  const code = (await searchParams).room;
  return <Table initialCode={typeof code === "string" ? code.slice(0, 4).toUpperCase() : ""} />;
}
