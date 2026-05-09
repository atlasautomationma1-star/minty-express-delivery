import { createFileRoute, Link } from "@tanstack/react-router";
import {
  LayoutDashboard,
  PackageCheck,
  Store,
  Boxes,
  Settings,
  ChevronRight,
  TrendingUp,
  MapPin,
  CircleDollarSign,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

type AdminTab = "overview" | "orders" | "vendors" | "catalog" | "settings";

const navItems: Array<{ label: string; tab: AdminTab; icon: React.ComponentType<{ className?: string }> }> = [
  { label: "Overview", tab: "overview", icon: LayoutDashboard },
  { label: "Orders", tab: "orders", icon: PackageCheck },
  { label: "Vendors", tab: "vendors", icon: Store },
  { label: "Global Catalog", tab: "catalog", icon: Boxes },
  { label: "Settings", tab: "settings", icon: Settings },
];

const vendorRows = [
  { name: "Atlas Fresh", zone: "Casablanca - Maarif", status: "Active" },
  { name: "Rabat Daily", zone: "Rabat - Agdal", status: "Offline" },
  { name: "Marrakech Pantry", zone: "Marrakech - Gueliz", status: "Active" },
  { name: "Tangier Essentials", zone: "Tangier - Malabata", status: "Active" },
];

const catalogRows = [
  { item: "Organic Tomatoes", category: "Vegetables", unit: "kg" },
  { item: "Moroccan Mint", category: "Herbs", unit: "bundle" },
  { item: "Full Cream Milk", category: "Dairy", unit: "liter" },
  { item: "Khobz Standard", category: "Bakery", unit: "piece" },
];

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>) => {
    const tab = typeof search.tab === "string" ? search.tab : "overview";
    if (["overview", "orders", "vendors", "catalog", "settings"].includes(tab)) {
      return { tab: tab as AdminTab };
    }
    return { tab: "overview" as AdminTab };
  },
  component: AdminPage,
  head: () => ({
    meta: [
      { title: "Super Admin Dashboard — Bzaf Fresh" },
      {
        name: "description",
        content:
          "Super-admin command center for orders, vendors, and global catalog operations across the marketplace.",
      },
    ],
  }),
});

function AdminPage() {
  const { tab } = Route.useSearch();

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-muted/30">
        <AdminSidebar activeTab={tab} />
        <SidebarInset className="bg-transparent">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur">
            <SidebarTrigger className="h-9 w-9 rounded-md border border-border" />
            <div>
              <h1 className="text-base font-semibold text-foreground">Super-Admin Dashboard</h1>
              <p className="text-xs text-muted-foreground">Marketplace operations and control center</p>
            </div>
          </header>

          <main className="space-y-5 p-4 md:p-6">
            {tab === "overview" ? <OverviewSection /> : null}
            {tab === "vendors" ? <VendorsSection /> : null}
            {tab === "catalog" ? <CatalogSection /> : null}
            {tab === "orders" ? <OrdersPlaceholder /> : null}
            {tab === "settings" ? <SettingsPlaceholder /> : null}
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

function AdminSidebar({ activeTab }: { activeTab: AdminTab }) {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <Sidebar collapsible="icon" className="border-r border-border/60">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{collapsed ? "" : "Control Center"}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.tab}>
                  <SidebarMenuButton asChild isActive={activeTab === item.tab} tooltip={item.label}>
                    <Link
                      to="/admin"
                      search={{ tab: item.tab }}
                      className="flex items-center gap-2 rounded-md hover:bg-sidebar-accent/70"
                    >
                      <item.icon className="size-4" />
                      {!collapsed ? <span>{item.label}</span> : null}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

function OverviewSection() {
  const metrics = [
    { label: "Total Orders Today", value: "1,248", icon: PackageCheck },
    { label: "Active Vendors", value: "86", icon: Store },
    { label: "Total Revenue", value: "194,320 MAD", icon: CircleDollarSign },
  ];

  return (
    <>
      <section className="grid gap-4 md:grid-cols-3">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="rounded-lg border border-border bg-card p-4 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <p className="text-sm text-muted-foreground">{metric.label}</p>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                <metric.icon className="size-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-semibold text-foreground">{metric.value}</p>
          </article>
        ))}
      </section>

      <section className="rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">Weekly Order Trends</h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <TrendingUp className="size-3.5" />
            +12.4%
          </span>
        </div>
        <div className="grid h-56 grid-cols-7 items-end gap-2 rounded-md border border-dashed border-border bg-muted/40 p-3">
          {[34, 52, 48, 62, 72, 66, 79].map((height, index) => (
            <div key={index} className="flex h-full flex-col justify-end gap-2">
              <div
                className="rounded-sm bg-primary/80"
                style={{ height: `${height}%` }}
                aria-label={`Day ${index + 1} trend bar`}
              />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function VendorsSection() {
  return (
    <section className="rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Vendors Management</h2>
          <p className="text-sm text-muted-foreground">Manage onboarding and zone availability</p>
        </div>
        <Button variant="hero" className="rounded-md">
          + Add New Vendor
        </Button>
      </div>

      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Vendor Name</th>
              <th className="px-4 py-3">Zone / Location</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {vendorRows.map((vendor) => (
              <tr key={vendor.name} className="border-t border-border bg-card">
                <td className="px-4 py-3 font-medium text-foreground">{vendor.name}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5" />
                    {vendor.zone}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={
                      vendor.status === "Active"
                        ? "inline-flex rounded-full bg-success/15 px-2.5 py-1 text-xs font-medium text-success"
                        : "inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
                    }
                  >
                    {vendor.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Button variant="soft" size="sm" className="rounded-md">
                    Manage
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CatalogSection() {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Master Product List</h2>
          <p className="text-sm text-muted-foreground">
            Add standard grocery items once for shared vendor distribution.
          </p>
        </div>
        <Button variant="hero" className="rounded-md">
          + Add Master Item
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {catalogRows.map((row) => (
          <article key={row.item} className="rounded-md border border-border bg-background p-3">
            <p className="font-medium text-foreground">{row.item}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {row.category} · Unit: {row.unit}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

function OrdersPlaceholder() {
  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <h2 className="text-base font-semibold text-foreground">Orders</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        This section is ready for marketplace-wide order monitoring and SLA controls.
      </p>
    </section>
  );
}

function SettingsPlaceholder() {
  return (
    <section className="rounded-lg border border-border bg-card p-5 shadow-sm">
      <h2 className="text-base font-semibold text-foreground">Settings</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Configure global marketplace policies, payout windows, and operational preferences.
      </p>
      <Link to="/admin" search={{ tab: "overview" }} className="mt-4 inline-flex items-center gap-1 text-sm text-primary">
        Back to Overview <ChevronRight className="size-4" />
      </Link>
    </section>
  );
}