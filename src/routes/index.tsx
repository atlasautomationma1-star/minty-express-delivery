import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Bike,
  Sandwich,
  Leaf,
  Milk,
  Search,
  ShoppingCart,
  UserCircle2,
  Carrot,
  Plus,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import heroImage from "@/assets/morocco-cyclist-hero.jpg";
import khobzImage from "@/assets/product-khobz.jpg";
import mintTeaImage from "@/assets/product-mint-tea.jpg";
import vegetablesImage from "@/assets/product-vegetables.jpg";
import dairyImage from "@/assets/product-dairy.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bzaf Fresh — Grocery Delivery Morocco" },
      {
        name: "description",
        content:
          "Fast, eco-friendly daily grocery delivery across Morocco with bicycle couriers and fresh essentials in minutes.",
      },
      { property: "og:title", content: "Bzaf Fresh — Grocery Delivery Morocco" },
      {
        property: "og:description",
        content:
          "Order Moroccan essentials with zero-emission bicycle delivery, curated categories, and fresh products every day.",
      },
      { name: "twitter:title", content: "Bzaf Fresh — Grocery Delivery Morocco" },
      {
        name: "twitter:description",
        content: "Moroccan daily essentials delivered by bicycle with zero emissions.",
      },
    ],
    links: [{ rel: "canonical", href: "https://id-preview--d3fabfd6-6e10-4019-b625-dad909d25879.lovable.app/" }],
  }),
  component: Index,
});

const categories = [
  { name: "Bakery & Bread", icon: Sandwich },
  { name: "Dairy", icon: Milk },
  { name: "Fresh Mint & Tea", icon: Leaf },
  { name: "Vegetables", icon: Carrot },
];

const products = [
  { name: "Khobz Artisan Bread", price: 8, image: khobzImage, alt: "Fresh Moroccan khobz bread" },
  { name: "Fresh Mint & Tea Pack", price: 19, image: mintTeaImage, alt: "Fresh mint leaves with Moroccan tea" },
  { name: "Seasonal Vegetable Mix", price: 24, image: vegetablesImage, alt: "Colorful selection of fresh vegetables" },
  { name: "Daily Dairy Bundle", price: 28, image: dairyImage, alt: "Milk and yogurt dairy essentials" },
];

function Index() {
  const [cartCount, setCartCount] = useState(0);

  const cartLabel = useMemo(() => `${cartCount} item${cartCount === 1 ? "" : "s"}`, [cartCount]);

  return (
    <main className="app-shell min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border/70 glass-panel">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a href="#" className="inline-flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Bike className="size-5" />
            </span>
            <span className="text-base font-semibold tracking-tight text-gradient-brand">Bzaf Fresh</span>
          </a>

          <div className="relative ml-auto hidden min-w-0 flex-1 max-w-md sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              aria-label="Search products"
              placeholder="Search essentials"
              className="h-10 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
            />
          </div>

          <button
            aria-label="User profile"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
          >
            <UserCircle2 className="size-5" />
          </button>

          <button
            aria-label={cartLabel}
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
          >
            <ShoppingCart className="size-5" />
            <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-accent-foreground">
              {cartCount}
            </span>
          </button>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-3 sm:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              aria-label="Search products"
              placeholder="Search essentials"
              className="h-10 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
            />
          </div>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-6 sm:px-6 md:grid-cols-2 md:gap-8 md:pt-10">
        <div className="flex flex-col justify-center gap-4 animate-fade-in">
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="size-3.5" />
            Bicycle delivery across Morocco
          </p>
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Daily groceries delivered in minutes, cleanly and reliably.
          </h1>
          <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
            Fresh essentials from bakery to vegetables, delivered by local bicycle couriers for a
            faster and zero-emission Moroccan city experience.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <Button variant="hero" size="xl" className="rounded-2xl">
              Start shopping
            </Button>
            <span className="text-sm font-medium text-muted-foreground">Avg. delivery: 18 min</span>
          </div>
        </div>

        <div className="signature-tilt overflow-hidden rounded-2xl border border-border/70 bg-card animate-enter">
          <img
            src={heroImage}
            alt="Bicycle courier delivering groceries in Morocco"
            className="h-full w-full object-cover"
            width={1920}
            height={1080}
          />
        </div>
      </section>

      <section className="mx-auto mt-8 w-full max-w-6xl px-4 sm:px-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Quick categories</h2>
          <span className="text-xs font-medium text-muted-foreground">Essentials first</span>
        </div>
        <div className="category-scroll flex gap-3 overflow-x-auto pb-1">
          {categories.map((category) => {
            const Icon = category.icon;
            return (
              <button
                key={category.name}
                className="surface-panel inline-flex min-w-max items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-surface-foreground transition hover:-translate-y-0.5 hover:border-primary/30 hover:text-foreground"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary">
                  <Icon className="size-4" />
                </span>
                {category.name}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mx-auto mt-8 w-full max-w-6xl px-4 pb-10 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Featured products</h2>
          <span className="text-xs font-medium text-muted-foreground">Prices in MAD</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {products.map((product) => (
            <article
              key={product.name}
              className="signature-tilt group overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="aspect-[4/3] overflow-hidden">
                <img
                  src={product.image}
                  alt={product.alt}
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  loading="lazy"
                  width={1024}
                  height={768}
                />
              </div>
              <div className="space-y-3 p-3 sm:p-4">
                <div>
                  <h3 className="line-clamp-2 text-sm font-semibold tracking-tight sm:text-base">
                    {product.name}
                  </h3>
                  <p className="mt-1 text-sm font-semibold text-primary">{product.price} MAD</p>
                </div>
                <Button
                  variant="soft"
                  size="sm"
                  className="w-full rounded-xl"
                  onClick={() => setCartCount((count) => count + 1)}
                >
                  <Plus className="size-4" />
                  Add
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto mb-10 w-full max-w-6xl px-4 sm:px-6">
        <div className="surface-panel flex items-center gap-3 rounded-2xl border border-success/30 px-4 py-4">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Zero Carbon Emissions</p>
            <p className="text-sm text-muted-foreground">
              Every order is delivered by bicycle, reducing traffic and keeping Moroccan air cleaner.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
