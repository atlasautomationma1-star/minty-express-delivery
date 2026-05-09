import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  BadgeCheck,
  Clock3,
  LogOut,
  Package,
  ShoppingBag,
  Store,
  Truck,
  XCircle,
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createVendorOrder,
  createVendorOrderItem,
  transitionVendorOrder,
  type VendorOrder,
} from "@/lib/vendor-order-domain";

type VendorQueueTab = "new" | "preparing" | "ready";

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
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const queue = useMemo(
    () => ({
      new: orders.filter((order) => order.status === "placed"),
      preparing: orders.filter(
        (order) => order.status === "vendor_accepted" || order.status === "preparing",
      ),
      ready: orders.filter((order) => order.status === "ready_for_pickup"),
    }),
    [orders],
  );

  const handleAcceptOrder = (orderId: string) => {
    setOrders((current) =>
      current.map((order) => {
        if (order.id !== orderId) {
          return order;
        }

        return transitionVendorOrder(order, "vendor_accepted");
      }),
    );

    toast.success("Order accepted.");
  };

  const handleRejectOrder = (orderId: string) => {
    setOrders((current) =>
      current.map((order) =>
        order.id === orderId ? transitionVendorOrder(order, "vendor_rejected") : order,
      ),
    );

    setSelectedOrderId((current) => (current === orderId ? null : current));
    toast.success("Order rejected.");
  };

  const handleMarkReady = (orderId: string) => {
    setOrders((current) =>
      current.map((order) => {
        if (order.id !== orderId) {
          return order;
        }

        const movedToPreparing = transitionVendorOrder(order, "preparing");
        return transitionVendorOrder(movedToPreparing, "ready_for_pickup");
      }),
    );

    toast.success("Order marked as ready for pickup.");
  };

  const handleLogout = async () => {
    toast.success("Logged out successfully.");
    await navigate({ to: "/vendor/login" });
  };

  const createDemoOrder = () => {
    const bread = createVendorOrderItem({
      name: "Khobz Artisan Bread",
      quantity: 2,
      unitPriceMad: 8,
    });

    const milk = createVendorOrderItem({
      name: "Full Cream Milk",
      quantity: 1,
      unitPriceMad: 12,
    });

    const order = createVendorOrder({
      customerName: "Customer",
      status: "placed",
      items: [bread, milk],
      totalMad: bread.quantity * bread.unitPriceMad + milk.quantity * milk.unitPriceMad,
    });

    setOrders((current) => [order, ...current]);
  };

  const handleTabChange = (value: string) => {
    if (value === "new" || value === "preparing" || value === "ready") {
      setActiveTab(value);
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
                <h1 className="text-lg font-semibold text-foreground">Atlas Fresh Vendor Dashboard</h1>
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
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">Live Orders Queue</h2>
            <Button variant="outline" className="rounded-md" onClick={createDemoOrder}>
              Simulate Incoming Order
            </Button>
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
                    onOpenDetails={() => setSelectedOrderId(order.id)}
                    onAccept={() => handleAcceptOrder(order.id)}
                    onReject={() => handleRejectOrder(order.id)}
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
                    onOpenDetails={() => setSelectedOrderId(order.id)}
                  />
                ))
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
              <div className="rounded-md border border-border bg-muted/30 p-3">
                <p className="text-sm text-muted-foreground">Customer</p>
                <p className="text-sm font-medium text-foreground">{selectedOrder.customerName}</p>
              </div>

              <div className="space-y-2">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between rounded-md border border-border p-3">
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
  onOpenDetails,
  onAccept,
  onReject,
  onMarkReady,
}: {
  order: VendorOrder;
  tab: VendorQueueTab;
  onOpenDetails: () => void;
  onAccept?: () => void;
  onReject?: () => void;
  onMarkReady?: () => void;
}) {
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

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
          <InfoPill icon={Package} label={`${itemCount} items`} />
          <InfoPill icon={ShoppingBag} label={`${order.totalMad} MAD`} />
          <InfoPill icon={Clock3} label={timeElapsed(order.createdAt)} />
        </div>
      </button>

      {tab === "new" ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="hero" className="rounded-md" onClick={onAccept}>
            <BadgeCheck className="size-4" />
            Accept Order
          </Button>
          <Button variant="destructive" className="rounded-md" onClick={onReject}>
            <XCircle className="size-4" />
            Reject
          </Button>
        </div>
      ) : null}

      {tab === "preparing" ? (
        <Button variant="hero" className="mt-3 w-full rounded-md" onClick={onMarkReady}>
          <Truck className="size-4" />
          Mark as Ready for Pickup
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

function timeElapsed(createdAt?: string) {
  if (!createdAt) {
    return "0m";
  }

  const elapsedMs = Date.now() - new Date(createdAt).getTime();
  const elapsedMinutes = Math.max(0, Math.floor(elapsedMs / 60000));

  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m`;
  }

  const hours = Math.floor(elapsedMinutes / 60);
  const minutes = elapsedMinutes % 60;
  return `${hours}h ${minutes}m`;
}
