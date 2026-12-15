import type { Metadata } from "next";
import { Studies } from "./Studies";
import "./study.css";

export const metadata: Metadata = {
  title: "Chrondle · Play studies",
  robots: { index: false, follow: false },
};

export default function StudyPage() {
  return <Studies />;
}
