import { Hero } from "@/components/hero";
import { LandingNav } from "@/components/landing-nav";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <LandingNav />
      <Hero />
    </main>
  );
}
