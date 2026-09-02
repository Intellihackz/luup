import { Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Luuper } from "@/components/luuper";

export function Hero() {
  return (
    <section
      id="top"
      className="relative flex flex-1 items-center overflow-hidden px-4 py-20 sm:px-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 flex -translate-y-1/2 justify-center"
      >
        <div className="h-[26rem] w-[26rem] animate-pulse rounded-full bg-primary/15 blur-3xl [animation-duration:6s] sm:h-[34rem] sm:w-[34rem]" />
        <div className="absolute h-64 w-64 translate-x-24 -translate-y-16 animate-pulse rounded-full bg-primary/10 blur-3xl [animation-duration:8s] sm:h-80 sm:w-80" />
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-7 text-center">
        <Luuper size={120} className="drop-shadow-xl sm:size-36" />

        <Badge variant="secondary" className="gap-1.5">
          <Sparkles className="size-3" />
          Mini agents for your defi · Coming soon
        </Badge>

        <h1 className="bg-gradient-to-b from-foreground to-foreground/60 bg-clip-text font-heading text-7xl font-semibold tracking-tight text-balance text-transparent sm:text-8xl">
          luuprs
        </h1>

        <p className="text-xl font-medium text-balance sm:text-2xl">
          Deploy mini agents for your defi tasks.
        </p>

        <p className="max-w-xl text-base text-muted-foreground text-balance sm:text-lg">
          Set the condition, grant scoped access, and deploy a luuper that
          watches your positions and acts the moment it matters. Build workflows
          with chained actions across the chains you already use. No repeated
          sign-offs, no missed windows.
        </p>
      </div>
    </section>
  );
}
