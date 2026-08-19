import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function LandingNav() {
  return (
    <header className="px-4 py-4 sm:px-6">
      <div className="mx-auto flex max-w-5xl items-center justify-between">
        <span className="bg-gradient-to-b from-foreground to-foreground/60 bg-clip-text text-lg font-medium text-transparent">
          luuup
        </span>
        <Button size="sm" nativeButton={false} render={<Link href="/agents" />}>
          Launch app
          <ArrowRightIcon className="size-4" data-icon="inline-end" />
        </Button>
      </div>
    </header>
  );
}
