import { AppHeader } from "@/components/AppHeader";
import { Footer } from "@/components/Footer";
import { Atlas } from "@/components/atlas/Atlas";
import "./atlas.css";
export const metadata = {
  title: "Atlas of Time · Chrondle",
  robots: { index: false, follow: false },
};
export default function AtlasPage() {
  return (
    <div className="atlas-page">
      <AppHeader mode="atlas" />
      <Atlas />
      <Footer />
    </div>
  );
}
