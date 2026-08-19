import { ProductNav } from "@/components/product-nav";

export default function AgentsLayout({ children }: LayoutProps<"/agents">) {
  return (
    <div className="flex h-svh flex-col">
      <ProductNav />
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
    </div>
  );
}
