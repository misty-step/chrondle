import { GamesGallery } from "@/components/GamesGallery";
import { Footer } from "@/components/Footer";
import { CoverBar } from "@/components/AppHeader";

export const metadata = { alternates: { canonical: "/" } };

export default function Homepage() {
  return (
    <div className="edition-home">
      <CoverBar />
      <GamesGallery />
      <Footer />
    </div>
  );
}
