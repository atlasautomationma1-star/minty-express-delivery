import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BadgeCheck,
  Boxes,
  Clock3,
  LogOut,
  Package,
  ShoppingBag,
  Store,
  Truck,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getVendorInventoryData, upsertVendorInventoryItem } from "@/lib/catalog.functions";
import { getVendorDashboardData, updateVendorOrderStatus } from "@/lib/orders.functions";

type MainView = "orders" | "inventory";
type OrderQueueTab = "new" | "preparing" | "ready";

type DashboardOrder = {
  id: string;
  customerName: string;
  customerPhone: string;
  deliveryNotes: string;
  status: "new" | "preparing" | "ready" | "delivered";
  totalMad: number;
  itemCount: number;
  items: Array<{ name: string; quantity: number; unitPriceMad: number }>;
  createdAt: string;
};

type InventoryItem = {
  id: string;
  name: string;
  measurementUnit: "Kg" | "Liter" | "Piece" | "Pack";
  vendorPrice: number;
  isAvailable: boolean;
};

export const Route = createFileRoute("/vendor/dashboard")({
  head: () => ({
    meta: [
      { title: "Vendor Dashboard | Bzaf Fresh" },
      {
        name: "description",
        content: "Vendor operations dashboard for live order fulfillment and inventory control.",
      },
    ],
  }),
  component: VendorDashboardPage,
});

function VendorDashboardPage() {
  const navigate = useNavigate({ from: "/vendor/dashboard" });
  const [isOnline, setIsOnline] = useState(true);
  const [mainView, setMainView] = useState<MainView>("orders");
  const [activeTab, setActiveTab] = useState<OrderQueueTab>("new");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [inventoryDraft, setInventoryDraft] = useState<
    Record<string, { vendorPrice: string; isAvailable: boolean }>
  >({});
  const [isSavingInventoryFor, setIsSavingInventoryFor] = useState<string | null>(null);
  const [rejectedOrderIds, setRejectedOrderIds] = useState<Record<string, boolean>>({});
  const [timeTick, setTimeTick] = useState(Date.now());

  const fetchDashboardData = useServerFn(getVendorDashboardData);
  const fetchInventoryData = useServerFn(getVendorInventoryData);
  const saveInventoryItem = useServerFn(upsertVendorInventoryItem);
  const updateStatus = useServerFn(updateVendorOrderStatus);

  const dashboardQuery = useQuery({
    queryKey: ["vendor", "dashboard"],
    queryFn: () => fetchDashboardData(),
  });

  const inventoryQuery = useQuery({
    queryKey: ["vendor", "inventory"],
    queryFn: () => fetchInventoryData(),
  });

  useEffect(() => {
    const timer = window.setInterval(() => setTimeTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const vendorStoreName =
    dashboardQuery.data?.vendor?.storeName ?? inventoryQuery.data?.vendor?.store_name ?? "Vendor Store";

  const orders = useMemo<DashboardOrder[]>(() => {
    const rows = dashboardQuery.data?.orders ?? [];
    return rows
      .map((row) => ({
        id: row.id,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        deliveryNotes: row.delivery_notes,
        status: row.status,
        totalMad: Number(row.total_price ?? 0),
        itemCount: Number(row.item_count ?? 0),
        items: Array.isArray(row.order_items) ? row.order_items : [],
        createdAt: row.created_at,
      }))
      .filter((order) => !rejectedOrderIds[order.id]);
  }, [dashboardQuery.data, rejectedOrderIds]);

  const queue = useMemo(
    () => ({
      new: orders.filter((order) => order.status === "new"),
      preparing: orders.filter((order) => order.status === "preparing"),
      ready: orders.filter((order) => order.status === "ready" || order.status === "delivered"),
    }),
    [orders],
  );

  const quickStats = useMemo(() => {
    const pendingOrders = queue.new.length + queue.preparing.length;
    const todayKey = new Date().toDateString();
    const completedTodayOrders = orders.filter(
      (order) =>
        (order.status === "ready" || order.status === "delivered") &&
        new Date(order.createdAt).toDateString() === todayKey,
    );

    return {
      pendingOrders,
      completedToday: completedTodayOrders.length,
      earningsTodayMad: completedTodayOrders.reduce((sum, order) => sum + Number(order.totalMad ?? 0), 0),
    };
  }, [orders, queue]);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const inventoryItems = useMemo<InventoryItem[]>(() => inventoryQuery.data?.products ?? [], [inventoryQuery.data]);

  useEffect(() => {
    if (inventoryItems.length === 0) {
      return;
    }

    setInventoryDraft((current) => {
      const next = { ...current };
      for (const item of inventoryItems) {
        next[item.id] = {
          vendorPrice: current[item.id]?.vendorPrice ?? (item.vendorPrice > 0 ? String(item.vendorPrice) : ""),
          isAvailable: current[item.id]?.isAvailable ?? item.isAvailable,
        };
      }
      return next;
    });
  }, [inventoryItems]);

  const handleAcceptOrder = async (orderId: string) => {
    try {
      setIsUpdating(orderId);
      await updateStatus({ data: { orderId, nextStatus: "preparing" } });
      await dashboardQuery.refetch();
      toast.success("Order moved to preparing.");
    } catch (error) {
      console.error("Failed to accept order:", error);
      toast.error("Failed to update order status.");
    } finally {
      setIsUpdating(null);
    }
  };

  const handleMarkReady = async (orderId: string) => {
    try {
      setIsUpdating(orderId);
      await updateStatus({ data: { orderId, nextStatus: "ready" } });
      await dashboardQuery.refetch();
      toast.success("Order marked as ready.");
    } catch (error) {
      console.error("Failed to mark order as ready:", error);
      toast.error("Failed to update order status.");
    } finally {
      setIsUpdating(null);
    }
  };

  const handleRejectOrder = (orderId: string) => {
    setRejectedOrderIds((current) => ({
      ...current,
      [orderId]: true,
    }));
    toast.success("Order removed from your active queue.");
  };

  const persistInventoryItem = async (item: InventoryItem, vendorPrice: number, isAvailable: boolean) => {
    try {
      setIsSavingInventoryFor(item.id);
      await saveInventoryItem({
        data: {
          masterProductId: item.id,
          vendorPrice,
          isAvailable,
        },
      });
      await inventoryQuery.refetch();
      toast.success("Inventory updated.");
    } catch (error) {
      console.error("Failed to save inventory item:", error);
      toast.error("Failed to save inventory item.");
    } finally {
      setIsSavingInventoryFor(null);
    }
  };

  const handleSaveInventoryItem = async (item: InventoryItem) => {
    const draft = inventoryDraft[item.id] ?? {
      vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
      isAvailable: item.isAvailable,
    };

    const numericPrice = Number(draft.vendorPrice);
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      toast.error("Please enter a valid price.");
      return;
    }

    await persistInventoryItem(item, numericPrice, draft.isAvailable);
  };

  const handleToggleAvailability = async (item: InventoryItem, checked: boolean) => {
    setInventoryDraft((current) => ({
      ...current,
      [item.id]: {
        ...(current[item.id] ?? {
          vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
          isAvailable: item.isAvailable,
        }),
        isAvailable: checked,
      },
    }));

    const draftPrice = inventoryDraft[item.id]?.vendorPrice ?? (item.vendorPrice > 0 ? String(item.vendorPrice) : "0");
    const numericPrice = Number(draftPrice);

    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      toast.error("Set a valid price before changing stock status.");
      return;
    }

    await persistInventoryItem(item, numericPrice, checked);
  };

  const handleLogout = async () => {
    toast.success("Logged out successfully.");
    await navigate({ to: "/vendor/login" });
  };

  return (
    <main className="min-h-screen bg-muted/35">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-3 py-3 sm:px-4 md:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Store className="size-5" />
              </span>
              <div>
                <h1 className="text-base font-semibold text-foreground sm:text-lg">{vendorStoreName}</h1>
                <p className="text-xs text-muted-foreground sm:text-sm">Vendor Operations Dashboard</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
                <span className="text-xs text-muted-foreground sm:text-sm">{isOnline ? "Online" : "Offline"}</span>
                <Switch checked={isOnline} onCheckedChange={setIsOnline} />
              </div>
              <Button variant="soft" className="rounded-xl" onClick={handleLogout}>
                <LogOut className="size-4" />
                Logout
              </Button>
            </div>
          </div>

          <section className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <QuickStatCard label="Pending Orders" value={String(quickStats.pendingOrders)} />
            <QuickStatCard label="Completed Today" value={String(quickStats.completedToday)} />
            <QuickStatCard
              label="Today's Earnings"
              value={`${quickStats.earningsTodayMad.toFixed(2)} MAD`}
              tone="accent"
            />
          </section>
        </div>
      </header>

      <section className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-4 md:px-6 md:py-6">
        <ViewSwitcherMobile value={mainView} onChange={setMainView} />

        <div className="mt-4 grid gap-4 md:mt-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-6">
          <aside className="hidden md:block">
            <div className="sticky top-36 space-y-2 rounded-2xl border border-border bg-card p-3 shadow-sm">
              <ViewNavButton
                label="Live Orders"
                icon={ShoppingBag}
                active={mainView === "orders"}
                onClick={() => setMainView("orders")}
              />
              <ViewNavButton
                label="Store Inventory"
                icon={Boxes}
                active={mainView === "inventory"}
                onClick={() => setMainView("inventory")}
              />
            </div>
          </aside>

          <div>
            {mainView === "orders" ? (
              <LiveOrdersView
                activeTab={activeTab}
                onTabChange={setActiveTab}
                queue={queue}
                isLoading={dashboardQuery.isLoading}
                isUpdating={isUpdating}
                onOpenOrder={(orderId) => setSelectedOrderId(orderId)}
                onAcceptOrder={handleAcceptOrder}
                onMarkReady={handleMarkReady}
                onRejectOrder={handleRejectOrder}
                timeTick={timeTick}
              />
            ) : (
              <StoreInventoryView
                items={inventoryItems}
                drafts={inventoryDraft}
                isLoading={inventoryQuery.isLoading}
                isSavingInventoryFor={isSavingInventoryFor}
                onDraftChange={setInventoryDraft}
                onSave={handleSaveInventoryItem}
                onQuickToggle={handleToggleAvailability}
              />
            )}
          </div>
        </div>
      </section>

      <Dialog
        open={selectedOrder !== null}
        onOpenChange={(isOpen) => setSelectedOrderId(isOpen ? selectedOrderId : null)}
      >
        <DialogContent className="w-[95vw] max-w-lg rounded-2xl border border-border bg-card">
          <DialogHeader>
            <DialogTitle>Order Details</DialogTitle>
            <DialogDescription>{selectedOrder ? `Order #${shortOrderId(selectedOrder.id)}` : ""}</DialogDescription>
          </DialogHeader>

          {selectedOrder ? (
            <div className="space-y-3">
              <div className="space-y-1 rounded-xl border border-border bg-muted/30 p-3">
                <p className="text-sm text-muted-foreground">Customer</p>
                <p className="text-sm font-medium text-foreground">{selectedOrder.customerName}</p>
                <p className="text-xs text-muted-foreground">{selectedOrder.customerPhone}</p>
                {selectedOrder.deliveryNotes ? (
                  <p className="text-xs text-muted-foreground">{selectedOrder.deliveryNotes}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                {selectedOrder.items.map((item, index) => (
                  <div
                    key={`${selectedOrder.id}-${index}`}
                    className="flex items-center justify-between rounded-xl border border-border p-3"
                  >
                    <p className="text-sm text-foreground">
                      {item.quantity}x {item.name}
                    </p>
                    <p className="text-sm font-semibold text-foreground">{item.quantity * item.unitPriceMad} MAD</p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-border pt-2">
                <p className="text-sm text-muted-foreground">Total</p>
                <p className="text-base font-semibold text-foreground">{selectedOrder.totalMad} MAD</p>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" className="w-full rounded-xl" onClick={() => setSelectedOrderId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function ViewSwitcherMobile({ value, onChange }: { value: MainView; onChange: (view: MainView) => void }) {
  return (
    <div className="md:hidden">
      <div className="inline-flex w-full items-center rounded-2xl border border-border bg-card p-1 shadow-sm">
        <Button
          type="button"
          variant={value === "orders" ? "default" : "ghost"}
          className="h-10 flex-1 rounded-xl"
          onClick={() => onChange("orders")}
        >
          <ShoppingBag className="size-4" />
          Live Orders
        </Button>
        <Button
          type="button"
          variant={value === "inventory" ? "default" : "ghost"}
          className="h-10 flex-1 rounded-xl"
          onClick={() => onChange("inventory")}
        >
          <Boxes className="size-4" />
          Store Inventory
        </Button>
      </div>
    </div>
  );
}

function ViewNavButton({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: typeof ShoppingBag;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "bg-background text-foreground hover:bg-muted"
      }`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function LiveOrdersView({
  activeTab,
  onTabChange,
  queue,
  isLoading,
  isUpdating,
  onOpenOrder,
  onAcceptOrder,
  onMarkReady,
  onRejectOrder,
  timeTick,
}: {
  activeTab: OrderQueueTab;
  onTabChange: (tab: OrderQueueTab) => void;
  queue: { new: DashboardOrder[]; preparing: DashboardOrder[]; ready: DashboardOrder[] };
  isLoading: boolean;
  isUpdating: string | null;
  onOpenOrder: (orderId: string) => void;
  onAcceptOrder: (orderId: string) => void;
  onMarkReady: (orderId: string) => void;
  onRejectOrder: (orderId: string) => void;
  timeTick: number;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Live Orders</h2>
          <p className="text-xs text-muted-foreground">Manage urgent orders by operational stage.</p>
        </div>
        {isLoading ? <span className="text-sm text-muted-foreground">Loading...</span> : null}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => (v === "new" || v === "preparing" || v === "ready" ? onTabChange(v) : undefined)}>
        <TabsList className="h-11 w-full justify-start gap-1 overflow-x-auto rounded-xl">
          <TabsTrigger value="new" className="rounded-lg">
            New ({queue.new.length})
          </TabsTrigger>
          <TabsTrigger value="preparing" className="rounded-lg">
            Preparing ({queue.preparing.length})
          </TabsTrigger>
          <TabsTrigger value="ready" className="rounded-lg">
            Ready / Delivering ({queue.ready.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="new" className="mt-4 space-y-3">
          {queue.new.length === 0 ? (
            <EmptyState label="No new orders right now." />
          ) : (
            queue.new.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                tab="new"
                isUpdating={isUpdating === order.id}
                onOpenDetails={() => onOpenOrder(order.id)}
                onAccept={() => onAcceptOrder(order.id)}
                onReject={() => onRejectOrder(order.id)}
                timeTick={timeTick}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="preparing" className="mt-4 space-y-3">
          {queue.preparing.length === 0 ? (
            <EmptyState label="No orders are currently being prepared." />
          ) : (
            queue.preparing.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                tab="preparing"
                isUpdating={isUpdating === order.id}
                onOpenDetails={() => onOpenOrder(order.id)}
                onMarkReady={() => onMarkReady(order.id)}
                timeTick={timeTick}
              />
            ))
          )}
        </TabsContent>

        <TabsContent value="ready" className="mt-4 space-y-3">
          {queue.ready.length === 0 ? (
            <EmptyState label="No orders waiting for pickup." />
          ) : (
            queue.ready.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                tab="ready"
                isUpdating={false}
                onOpenDetails={() => onOpenOrder(order.id)}
                timeTick={timeTick}
              />
            ))
          )}
        </TabsContent>
      </Tabs>
    </section>
  );
}

function StoreInventoryView({
  items,
  drafts,
  isLoading,
  isSavingInventoryFor,
  onDraftChange,
  onSave,
  onQuickToggle,
}: {
  items: InventoryItem[];
  drafts: Record<string, { vendorPrice: string; isAvailable: boolean }>;
  isLoading: boolean;
  isSavingInventoryFor: string | null;
  onDraftChange: Dispatch<SetStateAction<Record<string, { vendorPrice: string; isAvailable: boolean }>>>;
  onSave: (item: InventoryItem) => Promise<void>;
  onQuickToggle: (item: InventoryItem, checked: boolean) => Promise<void>;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-foreground">Store Inventory</h2>
        <p className="text-xs text-muted-foreground">Set your live prices and control product availability instantly.</p>
      </div>

      {isLoading ? (
        <EmptyState label="Loading inventory..." />
      ) : items.length === 0 ? (
        <EmptyState label="No master products available yet." />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((item) => {
            const draft = drafts[item.id] ?? {
              vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
              isAvailable: item.isAvailable,
            };

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-border bg-background p-4 shadow-sm transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Package className="size-5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{item.name}</p>
                      <Badge variant="outline" className="mt-1 rounded-md">
                        {item.measurementUnit}
                      </Badge>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5">
                    <span className="text-xs font-medium text-foreground">
                      {draft.isAvailable ? "In Stock" : "Out of Stock"}
                    </span>
                    <Switch checked={draft.isAvailable} onCheckedChange={(checked) => onQuickToggle(item, checked)} />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Your Price (MAD)</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.vendorPrice}
                      onChange={(event) =>
                        onDraftChange((current) => ({
                          ...current,
                          [item.id]: {
                            ...(current[item.id] ?? {
                              vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
                              isAvailable: item.isAvailable,
                            }),
                            vendorPrice: event.target.value,
                          },
                        }))
                      }
                      placeholder="0.00"
                      className="h-10 rounded-xl"
                    />
                  </div>

                  <Button
                    variant="hero"
                    className="h-10 rounded-xl sm:min-w-28"
                    onClick={() => onSave(item)}
                    disabled={isSavingInventoryFor === item.id}
                  >
                    {isSavingInventoryFor === item.id ? "Saving..." : "Save"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function OrderCard({
  order,
  tab,
  isUpdating,
  onOpenDetails,
  onAccept,
  onReject,
  onMarkReady,
  timeTick,
}: {
  order: DashboardOrder;
  tab: OrderQueueTab;
  isUpdating: boolean;
  onOpenDetails: () => void;
  onAccept?: () => void;
  onReject?: () => void;
  onMarkReady?: () => void;
  timeTick: number;
}) {
  const orderTitle = `Order #${shortOrderId(order.id)}`;
  const elapsed = elapsedLabel(order.createdAt, timeTick);
  const itemSummary = summarizeItems(order.items);

  return (
    <article className="rounded-2xl border border-border bg-background p-4 shadow-sm transition hover:shadow-md">
      <button type="button" onClick={onOpenDetails} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-semibold text-foreground">{orderTitle}</p>
            <div className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              {tab === "new" ? <span className="inline-block size-2 rounded-full bg-accent animate-pulse" /> : null}
              <Clock3 className="size-3.5" />
              {elapsed}
            </div>
          </div>

          <OrderStatusBadge tab={tab} />
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Items</p>
            <p className="text-sm text-foreground">{order.itemCount} items: {itemSummary}</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-lg font-semibold text-foreground">{order.totalMad.toFixed(2)} MAD</p>
          </div>
        </div>
      </button>

      {tab === "new" ? (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button variant="hero" className="h-10 w-full rounded-xl" onClick={onAccept} disabled={isUpdating}>
            <BadgeCheck className="size-4" />
            {isUpdating ? "Updating..." : "Accept & Prepare"}
          </Button>
          <Button variant="outline" className="h-10 w-full rounded-xl" onClick={onReject} disabled={isUpdating}>
            Reject
          </Button>
        </div>
      ) : null}

      {tab === "preparing" ? (
        <Button variant="hero" className="mt-4 h-10 w-full rounded-xl" onClick={onMarkReady} disabled={isUpdating}>
          <Truck className="size-4" />
          {isUpdating ? "Updating..." : "Mark as Ready"}
        </Button>
      ) : null}
    </article>
  );
}

function QuickStatCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "accent";
}) {
  return (
    <article
      className={`rounded-xl border px-3 py-2 shadow-sm ${
        tone === "accent"
          ? "border-primary/20 bg-primary/8 text-foreground"
          : "border-border bg-card text-foreground"
      }`}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-base font-semibold">{value}</p>
    </article>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

function OrderStatusBadge({ tab }: { tab: OrderQueueTab }) {
  if (tab === "new") {
    return <Badge className="rounded-md bg-accent/15 text-accent-foreground hover:bg-accent/15">New</Badge>;
  }

  if (tab === "preparing") {
    return <Badge className="rounded-md bg-primary/15 text-primary hover:bg-primary/15">Preparing</Badge>;
  }

  return <Badge className="rounded-md bg-success/15 text-success hover:bg-success/15">Ready</Badge>;
}

function shortOrderId(id: string) {
  return id.slice(0, 8).toUpperCase();
}

function elapsedLabel(createdAt: string, nowTick: number) {
  const created = new Date(createdAt).getTime();
  if (Number.isNaN(created)) {
    return "--";
  }

  const minutes = Math.max(0, Math.floor((nowTick - created) / 60000));
  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  }

  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function summarizeItems(items: Array<{ name: string; quantity: number; unitPriceMad: number }>) {
  if (!items.length) {
    return "No items";
  }

  const names = items.slice(0, 2).map((item) => item.name);
  return items.length > 2 ? `${names.join(", ")}...` : names.join(", ");
}
