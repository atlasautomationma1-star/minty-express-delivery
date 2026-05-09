import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BadgeCheck, Clock3, LogOut, Package, ShoppingBag, Store, Truck } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getVendorInventoryData, upsertVendorInventoryItem } from "@/lib/catalog.functions";
import { getVendorDashboardData, updateVendorOrderStatus } from "@/lib/orders.functions";

type VendorQueueTab = "new" | "preparing" | "ready" | "inventory";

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
        content: "Vendor fulfillment dashboard for live order queue and preparation workflow.",
      },
    ],
  }),
  component: VendorDashboardPage,
});

function VendorDashboardPage() {
  const navigate = useNavigate({ from: "/vendor/dashboard" });
  const [isOnline, setIsOnline] = useState(true);
  const [activeTab, setActiveTab] = useState<VendorQueueTab>("new");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [inventoryDraft, setInventoryDraft] = useState<Record<string, { vendorPrice: string; isAvailable: boolean }>>({});
  const [isSavingInventoryFor, setIsSavingInventoryFor] = useState<string | null>(null);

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

  const vendorStoreName =
    dashboardQuery.data?.vendor?.storeName ?? inventoryQuery.data?.vendor?.store_name ?? "Vendor Store";

  const orders = useMemo<DashboardOrder[]>(() => {
    const rows = dashboardQuery.data?.orders ?? [];
    return rows.map((row) => ({
      id: row.id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      deliveryNotes: row.delivery_notes,
      status: row.status,
      totalMad: Number(row.total_price ?? 0),
      itemCount: Number(row.item_count ?? 0),
      items: Array.isArray(row.order_items) ? row.order_items : [],
      createdAt: row.created_at,
    }));
  }, [dashboardQuery.data]);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const queue = useMemo(
    () => ({
      new: orders.filter((order) => order.status === "new"),
      preparing: orders.filter((order) => order.status === "preparing"),
      ready: orders.filter((order) => order.status === "ready" || order.status === "delivered"),
    }),
    [orders],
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

  const handleLogout = async () => {
    toast.success("Logged out successfully.");
    await navigate({ to: "/vendor/login" });
  };

  const handleTabChange = (value: string) => {
    if (value === "new" || value === "preparing" || value === "ready" || value === "inventory") {
      setActiveTab(value);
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

    try {
      setIsSavingInventoryFor(item.id);
      await saveInventoryItem({
        data: {
          masterProductId: item.id,
          vendorPrice: numericPrice,
          isAvailable: draft.isAvailable,
        },
      });
      await inventoryQuery.refetch();
      toast.success("Inventory item saved.");
    } catch (error) {
      console.error("Failed to save inventory item:", error);
      toast.error("Failed to save inventory item.");
    } finally {
      setIsSavingInventoryFor(null);
    }
  };

  return (
    <main className="min-h-screen bg-muted/30 p-3 sm:p-4 md:p-5">
      <section className="mx-auto w-full max-w-5xl space-y-4">
        <header className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Store className="size-5" />
              </span>
              <div>
                <h1 className="text-lg font-semibold text-foreground">{vendorStoreName} Dashboard</h1>
                <p className="text-sm text-muted-foreground">Live fulfillment queue</p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2">
                <span className="text-sm text-muted-foreground">{isOnline ? "Online" : "Offline"}</span>
                <Switch checked={isOnline} onCheckedChange={setIsOnline} />
              </div>
              <Button variant="soft" className="rounded-md" onClick={handleLogout}>
                <LogOut className="size-4" />
                Logout
              </Button>
            </div>
          </div>
        </header>

        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">Live Orders Queue</h2>
            {dashboardQuery.isLoading ? <span className="text-sm text-muted-foreground">Loading...</span> : null}
          </div>

          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="h-10 w-full justify-start gap-1 overflow-x-auto">
              <TabsTrigger value="new" className="rounded-md">
                New Orders ({queue.new.length})
              </TabsTrigger>
              <TabsTrigger value="preparing" className="rounded-md">
                Preparing ({queue.preparing.length})
              </TabsTrigger>
              <TabsTrigger value="ready" className="rounded-md">
                Ready / Delivering ({queue.ready.length})
              </TabsTrigger>
              <TabsTrigger value="inventory" className="rounded-md">
                My Inventory ({inventoryItems.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="new" className="space-y-3">
              {queue.new.length === 0 ? (
                <EmptyQueueState label="No new orders right now." />
              ) : (
                queue.new.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    tab="new"
                    isUpdating={isUpdating === order.id}
                    onOpenDetails={() => setSelectedOrderId(order.id)}
                    onAccept={() => handleAcceptOrder(order.id)}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent value="preparing" className="space-y-3">
              {queue.preparing.length === 0 ? (
                <EmptyQueueState label="No orders are currently being packed." />
              ) : (
                queue.preparing.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    tab="preparing"
                    isUpdating={isUpdating === order.id}
                    onOpenDetails={() => setSelectedOrderId(order.id)}
                    onMarkReady={() => handleMarkReady(order.id)}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent value="ready" className="space-y-3">
              {queue.ready.length === 0 ? (
                <EmptyQueueState label="No orders are waiting for cyclist pickup." />
              ) : (
                queue.ready.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    tab="ready"
                    isUpdating={false}
                    onOpenDetails={() => setSelectedOrderId(order.id)}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent value="inventory" className="space-y-3">
              {inventoryQuery.isLoading ? (
                <EmptyQueueState label="Loading inventory..." />
              ) : inventoryItems.length === 0 ? (
                <EmptyQueueState label="No master products available yet." />
              ) : (
                inventoryItems.map((item) => {
                  const draft = inventoryDraft[item.id] ?? {
                    vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
                    isAvailable: item.isAvailable,
                  };

                  return (
                    <article key={item.id} className="rounded-lg border border-border bg-background p-3 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-foreground">{item.name}</p>
                          <p className="text-xs text-muted-foreground">Unit: {item.measurementUnit}</p>
                        </div>
                        <div className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5">
                          <span className="text-xs text-muted-foreground">Active</span>
                          <Switch
                            checked={draft.isAvailable}
                            onCheckedChange={(checked) =>
                              setInventoryDraft((current) => ({
                                ...current,
                                [item.id]: {
                                  ...(current[item.id] ?? {
                                    vendorPrice: item.vendorPrice > 0 ? String(item.vendorPrice) : "",
                                    isAvailable: item.isAvailable,
                                  }),
                                  isAvailable: checked,
                                },
                              }))
                            }
                          />
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <div className="min-w-[220px] flex-1 space-y-1">
                          <label className="text-xs text-muted-foreground">Your Price (MAD)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.vendorPrice}
                            onChange={(event) =>
                              setInventoryDraft((current) => ({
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
                            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                          />
                        </div>

                        <Button
                          variant="hero"
                          className="rounded-md"
                          onClick={() => handleSaveInventoryItem(item)}
                          disabled={isSavingInventoryFor === item.id}
                        >
                          {isSavingInventoryFor === item.id ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </article>
                  );
                })
              )}
            </TabsContent>
          </Tabs>
        </section>
      </section>

      <Dialog open={selectedOrder !== null} onOpenChange={(isOpen) => setSelectedOrderId(isOpen ? selectedOrderId : null)}>
        <DialogContent className="w-[95vw] max-w-lg">
          <DialogHeader>
            <DialogTitle>Order Details</DialogTitle>
            <DialogDescription>
              {selectedOrder ? `Order #${shortOrderId(selectedOrder.id)}` : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedOrder ? (
            <div className="space-y-3">
              <div className="rounded-md border border-border bg-muted/30 p-3 space-y-1">
                <p className="text-sm text-muted-foreground">Customer</p>
                <p className="text-sm font-medium text-foreground">{selectedOrder.customerName}</p>
                <p className="text-xs text-muted-foreground">{selectedOrder.customerPhone}</p>
                {selectedOrder.deliveryNotes ? (
                  <p className="text-xs text-muted-foreground">{selectedOrder.deliveryNotes}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                {selectedOrder.items.map((item, index) => (
                  <div key={`${selectedOrder.id}-${index}`} className="flex items-center justify-between rounded-md border border-border p-3">
                    <p className="text-sm text-foreground">
                      {item.quantity}x {item.name}
                    </p>
                    <p className="text-sm font-medium text-foreground">
                      {item.quantity * item.unitPriceMad} MAD
                    </p>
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
            <Button variant="outline" className="w-full rounded-md" onClick={() => setSelectedOrderId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function OrderCard({
  order,
  tab,
  isUpdating,
  onOpenDetails,
  onAccept,
  onMarkReady,
}: {
  order: DashboardOrder;
  tab: VendorQueueTab;
  isUpdating: boolean;
  onOpenDetails: () => void;
  onAccept?: () => void;
  onMarkReady?: () => void;
}) {
  return (
    <article className="rounded-lg border border-border bg-background p-3 shadow-sm transition hover:border-primary/35">
      <button type="button" onClick={onOpenDetails} className="w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Order #{shortOrderId(order.id)}</p>
            <p className="text-sm font-semibold text-foreground">{order.customerName}</p>
          </div>
          <OrderStatusBadge tab={tab} />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <InfoPill icon={Package} label={`${order.itemCount} items`} />
          <InfoPill icon={ShoppingBag} label={`${order.totalMad} MAD`} />
          <InfoPill icon={Clock3} label={createdAtLabel(order.createdAt)} />
        </div>
      </button>

      {tab === "new" ? (
        <div className="mt-3 grid grid-cols-1 gap-2">
          <Button variant="hero" className="rounded-md" onClick={onAccept} disabled={isUpdating}>
            <BadgeCheck className="size-4" />
            {isUpdating ? "Updating..." : "Accept Order"}
          </Button>
        </div>
      ) : null}

      {tab === "preparing" ? (
        <Button variant="hero" className="mt-3 w-full rounded-md" onClick={onMarkReady} disabled={isUpdating}>
          <Truck className="size-4" />
          {isUpdating ? "Updating..." : "Mark as Ready for Pickup"}
        </Button>
      ) : null}
    </article>
  );
}

function EmptyQueueState({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

function InfoPill({ icon: Icon, label }: { icon: typeof Package; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">
      <Icon className="size-3.5" />
      {label}
    </span>
  );
}

function OrderStatusBadge({ tab }: { tab: VendorQueueTab }) {
  if (tab === "new") {
    return <Badge variant="secondary">New</Badge>;
  }

  if (tab === "preparing") {
    return <Badge className="bg-primary/15 text-primary hover:bg-primary/15">Preparing</Badge>;
  }

  return <Badge className="bg-success/15 text-success hover:bg-success/15">Ready</Badge>;
}

function shortOrderId(id: string) {
  return id.slice(0, 8).toUpperCase();
}

function createdAtLabel(createdAt?: string) {
  if (!createdAt) {
    return "--:--";
  }

  return createdAt.slice(11, 16);
}
