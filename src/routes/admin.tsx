import { useMemo, useState, type ComponentType, type Dispatch, type SetStateAction } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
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
  Phone,
  User,
  Warehouse,
  ImagePlus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  type MasterProductEntity,
} from "@/lib/entities";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatMoroccoPhoneForPayload,
  isValidMoroccoPhone,
  normalizeMoroccoPhoneInput,
} from "@/lib/morocco-phone";
import {
  createCommune,
  createNeighborhood,
  listServiceZones,
  type ServiceZoneTree,
} from "@/lib/locations.functions";
import {
  createMasterProduct,
  listMasterProducts,
  type MeasurementUnit,
  type ProductCategory,
} from "@/lib/catalog.functions";
import {
  createVendor,
  getVendorSalesAnalytics,
  listVendors,
  type AdminVendorRecord,
  type VendorSalesAnalytics,
  updateVendorActiveState,
  updateVendorDetails,
} from "@/lib/vendors.functions";

type AdminTab = "overview" | "orders" | "vendors" | "service-zones" | "catalog" | "settings";

const navItems: Array<{ label: string; tab: AdminTab; icon: ComponentType<{ className?: string }> }> = [
  { label: "Overview", tab: "overview", icon: LayoutDashboard },
  { label: "Orders", tab: "orders", icon: PackageCheck },
  { label: "Vendors", tab: "vendors", icon: Store },
  { label: "Service Zones", tab: "service-zones", icon: MapPin },
  { label: "Global Catalog", tab: "catalog", icon: Boxes },
  { label: "Settings", tab: "settings", icon: Settings },
];

const initialVendors: AdminVendorRecord[] = [];
const emptyVendorAnalytics: VendorSalesAnalytics = {
  todaysRevenueMad: 0,
  totalAllTimeSalesMad: 0,
  totalCompletedOrders: 0,
  lastFiveOrders: [],
};

const initialMasterProducts: MasterProductEntity[] = [];
const measurementUnits: MeasurementUnit[] = ["Kg", "Liter", "Piece", "Pack"];
const productCategories: ProductCategory[] = ["Vegetables", "Fruits", "Dairy", "Bakery", "Pantry"];

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>) => {
    const tab = typeof search.tab === "string" ? search.tab : "overview";
    if (["overview", "orders", "vendors", "service-zones", "catalog", "settings"].includes(tab)) {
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
  const fetchVendors = useServerFn(listVendors);
  const saveVendorToDatabase = useServerFn(createVendor);
  const saveVendorDetails = useServerFn(updateVendorDetails);
  const setVendorActiveState = useServerFn(updateVendorActiveState);
  const fetchVendorSalesAnalytics = useServerFn(getVendorSalesAnalytics);
  const fetchServiceZones = useServerFn(listServiceZones);
  const saveCommune = useServerFn(createCommune);
  const saveNeighborhood = useServerFn(createNeighborhood);
  const fetchMasterProducts = useServerFn(listMasterProducts);
  const saveMasterProductToDatabase = useServerFn(createMasterProduct);
  const vendorsQuery = useQuery({
    queryKey: ["admin", "vendors"],
    queryFn: () => fetchVendors(),
  });
  const serviceZonesQuery = useQuery({
    queryKey: ["admin", "service-zones"],
    queryFn: () => fetchServiceZones(),
  });
  const masterProductsQuery = useQuery({
    queryKey: ["admin", "master-products"],
    queryFn: () => fetchMasterProducts(),
  });

  const vendors = vendorsQuery.data ?? initialVendors;
  const serviceZones = serviceZonesQuery.data ?? [];
  const masterProducts =
    masterProductsQuery.data?.map(
      (row): MasterProductEntity => ({
        id: row.id,
        name: row.product_name,
        category: row.category,
        measurementUnit: row.measurement_unit,
        createdAt: row.created_at,
      }),
    ) ?? initialMasterProducts;

  const [isVendorPanelOpen, setIsVendorPanelOpen] = useState(false);
  const [isManageVendorPanelOpen, setIsManageVendorPanelOpen] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isUpdatingVendorState, setIsUpdatingVendorState] = useState(false);
  const [isUpdatingVendorDetails, setIsUpdatingVendorDetails] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<AdminVendorRecord | null>(null);

  const [vendorForm, setVendorForm] = useState({
    storeName: "",
    ownerName: "",
    phoneNumber: "",
    communeId: "",
    neighborhoodId: "",
    isActive: true,
  });
  const [serviceZoneForm, setServiceZoneForm] = useState({
    communeName: "",
    neighborhoodCommuneId: "",
    neighborhoodName: "",
  });

  const [productForm, setProductForm] = useState({
    name: "",
    category: "Vegetables" as ProductCategory,
    measurementUnit: "Piece" as MeasurementUnit,
  });
  const [manageVendorForm, setManageVendorForm] = useState({
    vendorId: "",
    storeName: "",
    ownerName: "",
    phoneNumber: "",
    communeId: "",
    neighborhoodId: "",
    isActive: true,
  });

  const analyticsQuery = useQuery({
    queryKey: ["admin", "vendor-analytics", selectedVendor?.id],
    enabled: Boolean(isManageVendorPanelOpen && selectedVendor?.id),
    queryFn: () => fetchVendorSalesAnalytics({ data: { vendorId: selectedVendor!.id } }),
  });

  const activeVendorCount = useMemo(
    () => vendors.filter((vendor) => vendor.status === "Active").length,
    [vendors],
  );

  const totalRevenueMad = useMemo(
    () => 0,
    [],
  );

  const communeOptions = serviceZones;
  const neighborhoodOptions =
    communeOptions.find((commune) => commune.id === vendorForm.communeId)?.neighborhoods ?? [];
  const manageNeighborhoodOptions =
    communeOptions.find((commune) => commune.id === manageVendorForm.communeId)?.neighborhoods ?? [];

  const openManageVendorPanel = (vendor: AdminVendorRecord) => {
    const matchingCommune = serviceZones.find((commune) =>
      commune.neighborhoods.some((neighborhood) => neighborhood.id === vendor.neighborhoodId),
    );

    setSelectedVendor(vendor);
    setManageVendorForm({
      vendorId: vendor.id,
      storeName: vendor.storeName,
      ownerName: vendor.ownerName,
      phoneNumber: normalizeMoroccoPhoneInput(vendor.phoneNumber),
      communeId: matchingCommune?.id ?? "",
      neighborhoodId: vendor.neighborhoodId ?? "",
      isActive: vendor.status === "Active",
    });
    setIsManageVendorPanelOpen(true);
  };

  const handleVendorActiveStateToggle = async (isActive: boolean) => {
    if (!manageVendorForm.vendorId) {
      return;
    }

    setIsUpdatingVendorState(true);
    try {
      await setVendorActiveState({
        data: {
          vendorId: manageVendorForm.vendorId,
          isActive,
        },
      });

      setManageVendorForm((current) => ({ ...current, isActive }));
      await vendorsQuery.refetch();
      toast.success(isActive ? "Vendor activated." : "Vendor suspended.");
    } catch (error) {
      console.error("Failed to update vendor state:", error);
      toast.error("Failed to update vendor status.");
    } finally {
      setIsUpdatingVendorState(false);
    }
  };

  const handleUpdateVendorDetails = async () => {
    const normalizedPhone = normalizeMoroccoPhoneInput(manageVendorForm.phoneNumber);

    if (
      !manageVendorForm.vendorId ||
      !manageVendorForm.storeName.trim() ||
      !manageVendorForm.ownerName.trim() ||
      !manageVendorForm.communeId ||
      !manageVendorForm.neighborhoodId ||
      !isValidMoroccoPhone(normalizedPhone)
    ) {
      toast.error("Please complete all vendor details before updating.");
      return;
    }

    setIsUpdatingVendorDetails(true);
    try {
      await saveVendorDetails({
        data: {
          vendorId: manageVendorForm.vendorId,
          storeName: manageVendorForm.storeName.trim(),
          ownerName: manageVendorForm.ownerName.trim(),
          phoneNumber: formatMoroccoPhoneForPayload(normalizedPhone),
          neighborhoodId: manageVendorForm.neighborhoodId,
        },
      });

      await vendorsQuery.refetch();
      toast.success("Vendor details updated successfully.");
    } catch (error) {
      console.error("Failed to update vendor details:", error);
      toast.error("Failed to update vendor details.");
    } finally {
      setIsUpdatingVendorDetails(false);
    }
  };

  const saveVendor = async () => {
    const normalizedPhone = normalizeMoroccoPhoneInput(vendorForm.phoneNumber);

    if (
      !vendorForm.storeName ||
      !vendorForm.ownerName ||
      !vendorForm.communeId ||
      !vendorForm.neighborhoodId ||
      !isValidMoroccoPhone(normalizedPhone)
    ) {
      toast.error("Please complete all vendor fields.");
      return;
    }

    try {
      await saveVendorToDatabase({
        data: {
          storeName: vendorForm.storeName.trim(),
          ownerName: vendorForm.ownerName.trim(),
          phoneNumber: formatMoroccoPhoneForPayload(normalizedPhone),
          neighborhoodId: vendorForm.neighborhoodId,
          isActive: vendorForm.isActive,
        },
      });

      await vendorsQuery.refetch();
      setVendorForm({
        storeName: "",
        ownerName: "",
        phoneNumber: "",
        communeId: "",
        neighborhoodId: "",
        isActive: true,
      });
      setIsVendorPanelOpen(false);
      toast.success("Vendor saved successfully.");
    } catch (error) {
      console.error("Failed to save vendor:", error);
      toast.error("Failed to save vendor. Check console for details.");
    }
  };

  const saveCommuneHandler = async () => {
    if (!serviceZoneForm.communeName.trim()) {
      toast.error("Please enter a commune name.");
      return;
    }

    try {
      await saveCommune({ data: { name: serviceZoneForm.communeName.trim() } });
      await serviceZonesQuery.refetch();
      setServiceZoneForm((current) => ({ ...current, communeName: "" }));
      toast.success("Commune created successfully.");
    } catch (error) {
      console.error("Failed to create commune:", error);
      toast.error("Failed to create commune.");
    }
  };

  const saveNeighborhoodHandler = async () => {
    if (!serviceZoneForm.neighborhoodCommuneId || !serviceZoneForm.neighborhoodName.trim()) {
      toast.error("Please select a commune and enter a neighborhood name.");
      return;
    }

    try {
      await saveNeighborhood({
        data: {
          communeId: serviceZoneForm.neighborhoodCommuneId,
          name: serviceZoneForm.neighborhoodName.trim(),
        },
      });
      await serviceZonesQuery.refetch();
      setServiceZoneForm((current) => ({ ...current, neighborhoodName: "" }));
      toast.success("Neighborhood created successfully.");
    } catch (error) {
      console.error("Failed to create neighborhood:", error);
      toast.error("Failed to create neighborhood.");
    }
  };

  const saveMasterProduct = async () => {
    if (!productForm.name.trim()) {
      toast.error("Please enter a valid product name.");
      return;
    }

    try {
      await saveMasterProductToDatabase({
        data: {
          name: productForm.name.trim(),
          category: productForm.category,
          measurementUnit: productForm.measurementUnit,
        },
      });

      await masterProductsQuery.refetch();
      setProductForm({ name: "", category: "Vegetables", measurementUnit: "Piece" });
      setIsProductModalOpen(false);
      toast.success("Master product saved successfully.");
    } catch (error) {
      console.error("Failed to save master product:", error);
      toast.error("Failed to save master product.");
    }
  };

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
            <div key={tab} className="animate-in fade-in duration-200">
              {tab === "overview" ? (
                <OverviewSection
                  activeVendorCount={activeVendorCount}
                  totalOrdersToday={0}
                  totalRevenueMad={totalRevenueMad}
                />
              ) : null}
              {tab === "vendors" ? (
                <VendorsSection
                  vendors={vendors}
                  isLoading={vendorsQuery.isLoading}
                  onAddVendor={() => setIsVendorPanelOpen(true)}
                  onManageVendor={openManageVendorPanel}
                />
              ) : null}
              {tab === "service-zones" ? (
                <ServiceZonesSection
                  zones={serviceZones}
                  isLoading={serviceZonesQuery.isLoading}
                  form={serviceZoneForm}
                  onFormChange={setServiceZoneForm}
                  onSaveCommune={saveCommuneHandler}
                  onSaveNeighborhood={saveNeighborhoodHandler}
                />
              ) : null}
              {tab === "catalog" ? <CatalogSection products={masterProducts} onAddProduct={() => setIsProductModalOpen(true)} /> : null}
              {tab === "orders" ? <OrdersPlaceholder /> : null}
              {tab === "settings" ? <SettingsPlaceholder /> : null}
            </div>
          </main>
        </SidebarInset>
      </div>

      <Sheet open={isVendorPanelOpen} onOpenChange={setIsVendorPanelOpen}>
        <SheetContent side="right" className="w-full max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Add New Vendor</SheetTitle>
            <SheetDescription>Register a vendor for your marketplace network.</SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <label htmlFor="store-name" className="text-sm font-medium text-foreground">
                Store Name
              </label>
              <input
                id="store-name"
                value={vendorForm.storeName}
                onChange={(event) => setVendorForm((current) => ({ ...current, storeName: event.target.value }))}
                placeholder="e.g. Casa Fresh Market"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="owner-name" className="text-sm font-medium text-foreground">
                Owner Name
              </label>
              <input
                id="owner-name"
                value={vendorForm.ownerName}
                onChange={(event) => setVendorForm((current) => ({ ...current, ownerName: event.target.value }))}
                placeholder="e.g. Amal Benkirane"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="phone-number" className="text-sm font-medium text-foreground">
                Phone Number
              </label>
              <div className="flex h-10 items-center overflow-hidden rounded-md border border-input bg-background focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30">
                <span className="px-3 text-sm font-medium text-muted-foreground">+212</span>
                <input
                  id="phone-number"
                  value={vendorForm.phoneNumber}
                  onChange={(event) =>
                    setVendorForm((current) => ({
                      ...current,
                      phoneNumber: normalizeMoroccoPhoneInput(event.target.value),
                    }))
                  }
                  placeholder="6XXXXXXXX"
                  inputMode="numeric"
                  autoComplete="tel"
                  className="h-full w-full border-0 bg-transparent px-1.5 pr-3 text-sm outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="vendor-commune" className="text-sm font-medium text-foreground">
                Jamaa Tourabiya
              </label>
              <select
                id="vendor-commune"
                value={vendorForm.communeId}
                onChange={(event) =>
                  setVendorForm((current) => ({
                    ...current,
                    communeId: event.target.value,
                    neighborhoodId: "",
                  }))
                }
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              >
                <option value="">Select commune</option>
                {communeOptions.map((commune) => (
                  <option key={commune.id} value={commune.id}>
                    {commune.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="vendor-neighborhood" className="text-sm font-medium text-foreground">
                Hay / Douar
              </label>
              <select
                id="vendor-neighborhood"
                value={vendorForm.neighborhoodId}
                onChange={(event) =>
                  setVendorForm((current) => ({
                    ...current,
                    neighborhoodId: event.target.value,
                  }))
                }
                disabled={!vendorForm.communeId}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition disabled:cursor-not-allowed disabled:opacity-60 focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              >
                <option value="">Select neighborhood</option>
                {neighborhoodOptions.map((neighborhood) => (
                  <option key={neighborhood.id} value={neighborhood.id}>
                    {neighborhood.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 p-3">
              <div>
                <p className="text-sm font-medium text-foreground">Active Status</p>
                <p className="text-xs text-muted-foreground">Enable if this vendor can receive orders now.</p>
              </div>
              <Switch
                checked={vendorForm.isActive}
                onCheckedChange={(checked) => setVendorForm((current) => ({ ...current, isActive: checked }))}
              />
            </div>
          </div>

          <SheetFooter className="mt-6">
            <Button variant="hero" className="w-full rounded-md" onClick={saveVendor}>
              Save Vendor
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet
        open={isManageVendorPanelOpen}
        onOpenChange={(open) => {
          setIsManageVendorPanelOpen(open);
          if (!open) {
            setSelectedVendor(null);
          }
        }}
      >
        <SheetContent side="right" className="w-full max-w-2xl overflow-y-auto p-0">
          <div className="sticky top-0 z-10 border-b border-border bg-background/95 px-6 py-5 backdrop-blur">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Vendor Profile & Management</p>
                <h3 className="mt-1 text-lg font-semibold text-foreground">
                  {manageVendorForm.storeName || selectedVendor?.storeName || "Vendor"}
                </h3>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {manageVendorForm.isActive ? "Active" : "Suspended"}
                </span>
                <Switch
                  checked={manageVendorForm.isActive}
                  disabled={isUpdatingVendorState || !manageVendorForm.vendorId}
                  onCheckedChange={handleVendorActiveStateToggle}
                />
              </div>
            </div>
          </div>

          <div className="px-6 py-5">
            <Tabs defaultValue="edit-details" className="space-y-4">
              <TabsList className="grid w-full grid-cols-2 rounded-xl">
                <TabsTrigger value="edit-details">Edit Details</TabsTrigger>
                <TabsTrigger value="sales-analytics">Sales Analytics</TabsTrigger>
              </TabsList>

              <TabsContent value="edit-details" className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="manage-store-name" className="text-sm font-medium text-foreground">Store Name</label>
                  <input
                    id="manage-store-name"
                    value={manageVendorForm.storeName}
                    onChange={(event) =>
                      setManageVendorForm((current) => ({
                        ...current,
                        storeName: event.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="manage-owner-name" className="text-sm font-medium text-foreground">Owner Name</label>
                  <input
                    id="manage-owner-name"
                    value={manageVendorForm.ownerName}
                    onChange={(event) =>
                      setManageVendorForm((current) => ({
                        ...current,
                        ownerName: event.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="manage-phone-number" className="text-sm font-medium text-foreground">Phone Number</label>
                  <div className="flex h-10 items-center overflow-hidden rounded-md border border-input bg-background focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30">
                    <span className="px-3 text-sm font-medium text-muted-foreground">+212</span>
                    <input
                      id="manage-phone-number"
                      value={manageVendorForm.phoneNumber}
                      onChange={(event) =>
                        setManageVendorForm((current) => ({
                          ...current,
                          phoneNumber: normalizeMoroccoPhoneInput(event.target.value),
                        }))
                      }
                      placeholder="6XXXXXXXX"
                      inputMode="numeric"
                      autoComplete="tel"
                      className="h-full w-full border-0 bg-transparent px-1.5 pr-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label htmlFor="manage-vendor-commune" className="text-sm font-medium text-foreground">Jamaa Tourabiya</label>
                    <select
                      id="manage-vendor-commune"
                      value={manageVendorForm.communeId}
                      onChange={(event) =>
                        setManageVendorForm((current) => ({
                          ...current,
                          communeId: event.target.value,
                          neighborhoodId: "",
                        }))
                      }
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                    >
                      <option value="">Select commune</option>
                      {communeOptions.map((commune) => (
                        <option key={commune.id} value={commune.id}>
                          {commune.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="manage-vendor-neighborhood" className="text-sm font-medium text-foreground">Hay / Douar</label>
                    <select
                      id="manage-vendor-neighborhood"
                      value={manageVendorForm.neighborhoodId}
                      onChange={(event) =>
                        setManageVendorForm((current) => ({
                          ...current,
                          neighborhoodId: event.target.value,
                        }))
                      }
                      disabled={!manageVendorForm.communeId}
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition disabled:cursor-not-allowed disabled:opacity-60 focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                    >
                      <option value="">Select neighborhood</option>
                      {manageNeighborhoodOptions.map((neighborhood) => (
                        <option key={neighborhood.id} value={neighborhood.id}>
                          {neighborhood.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <Button
                  variant="hero"
                  className="w-full rounded-lg"
                  disabled={isUpdatingVendorDetails}
                  onClick={handleUpdateVendorDetails}
                >
                  {isUpdatingVendorDetails ? "Updating..." : "Update Vendor Details"}
                </Button>
              </TabsContent>

              <TabsContent value="sales-analytics" className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <article className="rounded-xl border border-border bg-card p-4 shadow-sm transition hover:shadow-md">
                    <p className="text-xs text-muted-foreground">Today's Revenue (MAD)</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">
                      {Math.round((analyticsQuery.data ?? emptyVendorAnalytics).todaysRevenueMad)}
                    </p>
                  </article>
                  <article className="rounded-xl border border-border bg-card p-4 shadow-sm transition hover:shadow-md">
                    <p className="text-xs text-muted-foreground">Total All-Time Sales (MAD)</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">
                      {Math.round((analyticsQuery.data ?? emptyVendorAnalytics).totalAllTimeSalesMad)}
                    </p>
                  </article>
                  <article className="rounded-xl border border-border bg-card p-4 shadow-sm transition hover:shadow-md">
                    <p className="text-xs text-muted-foreground">Total Completed Orders</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">
                      {(analyticsQuery.data ?? emptyVendorAnalytics).totalCompletedOrders}
                    </p>
                  </article>
                </div>

                <div className="overflow-hidden rounded-xl border border-border">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Order ID</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Total</th>
                        <th className="px-3 py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analyticsQuery.isLoading ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-8 text-center text-sm text-muted-foreground">
                            Loading analytics...
                          </td>
                        </tr>
                      ) : (analyticsQuery.data ?? emptyVendorAnalytics).lastFiveOrders.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-3 py-8 text-center text-sm text-muted-foreground">
                            No recent orders for this vendor.
                          </td>
                        </tr>
                      ) : (
                        (analyticsQuery.data ?? emptyVendorAnalytics).lastFiveOrders.map((order) => (
                          <tr key={order.id} className="border-t border-border bg-card">
                            <td className="px-3 py-2 font-medium text-foreground">#{order.id.slice(0, 8)}</td>
                            <td className="px-3 py-2 text-muted-foreground">{order.status}</td>
                            <td className="px-3 py-2 text-muted-foreground">{Math.round(order.totalMad)} MAD</td>
                            <td className="px-3 py-2 text-muted-foreground">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={isProductModalOpen} onOpenChange={setIsProductModalOpen}>
        <DialogContent className="w-[95vw] max-w-md">
          <DialogHeader>
            <DialogTitle>Add Master Product</DialogTitle>
            <DialogDescription>Set the shared product reference for all vendors.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-md border border-dashed border-border bg-muted/40 p-4 text-center">
              <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ImagePlus className="size-5" />
              </span>
              <p className="mt-2 text-sm font-medium text-foreground">Product Image Placeholder</p>
              <p className="text-xs text-muted-foreground">Image upload integration can be connected later.</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="product-name" className="text-sm font-medium text-foreground">
                Product Name
              </label>
              <input
                id="product-name"
                value={productForm.name}
                onChange={(event) => setProductForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Olive Oil 1L"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="category" className="text-sm font-medium text-foreground">
                Category
              </label>
              <select
                id="category"
                value={productForm.category}
                  onChange={(event) =>
                    setProductForm((current) => ({
                      ...current,
                      category: event.target.value as ProductCategory,
                    }))
                  }
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              >
                  {productCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="measurement-unit" className="text-sm font-medium text-foreground">
                Measurement Unit
              </label>
              <select
                id="measurement-unit"
                value={productForm.measurementUnit}
                onChange={(event) =>
                  setProductForm((current) => ({
                    ...current,
                    measurementUnit: event.target.value as MeasurementUnit,
                  }))
                }
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              >
                {measurementUnits.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="hero" className="w-full rounded-md" onClick={saveMasterProduct}>
              Save Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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

function OverviewSection({
  activeVendorCount,
  totalOrdersToday,
  totalRevenueMad,
}: {
  activeVendorCount: number;
  totalOrdersToday: number;
  totalRevenueMad: number;
}) {
  const metrics = [
    { label: "Total Orders Today", value: String(totalOrdersToday), icon: PackageCheck },
    { label: "Active Vendors", value: String(activeVendorCount), icon: Store },
    { label: "Total Revenue", value: `${totalRevenueMad} MAD`, icon: CircleDollarSign },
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

function VendorsSection({
  vendors,
  isLoading,
  onAddVendor,
  onManageVendor,
}: {
  vendors: AdminVendorRecord[];
  isLoading: boolean;
  onAddVendor: () => void;
  onManageVendor: (vendor: AdminVendorRecord) => void;
}) {
  return (
    <section className="rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Vendors Management</h2>
          <p className="text-sm text-muted-foreground">Manage onboarding and zone availability</p>
        </div>
        <Button variant="hero" className="rounded-md" onClick={onAddVendor}>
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
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  Loading vendors...
                </td>
              </tr>
            ) : vendors.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No vendors yet. Add your first vendor to begin onboarding.
                </td>
              </tr>
            ) : (
              vendors.map((vendor) => (
              <tr key={vendor.id} className="border-t border-border bg-card">
                <td className="px-4 py-3 font-medium text-foreground">
                  <div className="space-y-0.5">
                    <p>{vendor.storeName}</p>
                    <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <User className="size-3" />
                      {vendor.ownerName}
                    </p>
                  </div>
                </td>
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
                  <div className="space-y-2">
                    <Button variant="soft" size="sm" className="rounded-md" onClick={() => onManageVendor(vendor)}>
                      Manage
                    </Button>
                    <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Phone className="size-3" />
                      {vendor.phoneNumber}
                    </p>
                  </div>
                </td>
              </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ServiceZonesSection({
  zones,
  isLoading,
  form,
  onFormChange,
  onSaveCommune,
  onSaveNeighborhood,
}: {
  zones: ServiceZoneTree;
  isLoading: boolean;
  form: {
    communeName: string;
    neighborhoodCommuneId: string;
    neighborhoodName: string;
  };
  onFormChange: Dispatch<
    SetStateAction<{
      communeName: string;
      neighborhoodCommuneId: string;
      neighborhoodName: string;
    }>
  >;
  onSaveCommune: () => void;
  onSaveNeighborhood: () => void;
}) {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
      <div>
        <h2 className="text-base font-semibold text-foreground">Service Zones</h2>
        <p className="text-sm text-muted-foreground">Define communes and neighborhoods for strict routing.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-md border border-border bg-background p-3">
          <label htmlFor="new-commune" className="text-sm font-medium text-foreground">
            New Jamaa Tourabiya
          </label>
          <input
            id="new-commune"
            value={form.communeName}
            onChange={(event) => onFormChange((current) => ({ ...current, communeName: event.target.value }))}
            placeholder="e.g. Sidi Bernoussi"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
          />
          <Button variant="hero" className="w-full rounded-md" onClick={onSaveCommune}>
            Add Commune
          </Button>
        </div>

        <div className="space-y-2 rounded-md border border-border bg-background p-3">
          <label htmlFor="neighborhood-commune" className="text-sm font-medium text-foreground">
            Commune for New Hay / Douar
          </label>
          <select
            id="neighborhood-commune"
            value={form.neighborhoodCommuneId}
            onChange={(event) =>
              onFormChange((current) => ({
                ...current,
                neighborhoodCommuneId: event.target.value,
              }))
            }
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
          >
            <option value="">Select commune</option>
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
          <input
            id="new-neighborhood"
            value={form.neighborhoodName}
            onChange={(event) => onFormChange((current) => ({ ...current, neighborhoodName: event.target.value }))}
            placeholder="e.g. Hay El Farah"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
          />
          <Button variant="hero" className="w-full rounded-md" onClick={onSaveNeighborhood}>
            Add Neighborhood / Douar
          </Button>
        </div>
      </div>

      <div className="rounded-md border border-border">
        <div className="border-b border-border bg-muted/40 px-4 py-2 text-sm font-medium text-foreground">
          Configured Zones
        </div>
        {isLoading ? (
          <p className="p-4 text-sm text-muted-foreground">Loading service zones...</p>
        ) : zones.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No service zones yet.</p>
        ) : (
          <div className="space-y-3 p-4">
            {zones.map((zone) => (
              <div key={zone.id} className="rounded-md border border-border bg-background p-3">
                <p className="text-sm font-semibold text-foreground">{zone.name}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {zone.neighborhoods.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No neighborhoods yet</span>
                  ) : (
                    zone.neighborhoods.map((neighborhood) => (
                      <span
                        key={neighborhood.id}
                        className="rounded-full border border-border bg-muted/50 px-2 py-1 text-xs text-foreground"
                      >
                        {neighborhood.name}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function CatalogSection({ products, onAddProduct }: { products: MasterProductEntity[]; onAddProduct: () => void }) {
  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-sm md:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Master Product List</h2>
          <p className="text-sm text-muted-foreground">
            Add standard grocery items once for shared vendor distribution.
          </p>
        </div>
        <Button variant="hero" className="rounded-md" onClick={onAddProduct}>
          + Add Master Product
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {products.length === 0 ? (
          <article className="col-span-full rounded-md border border-dashed border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
            No master products yet. Add your first shared product.
          </article>
        ) : (
          products.map((product) => (
          <article key={product.id} className="rounded-md border border-border bg-background p-3 transition hover:-translate-y-0.5 hover:shadow-sm">
            <div className="mb-3 flex h-24 items-center justify-center rounded-md border border-dashed border-border bg-muted/40">
              <Warehouse className="size-5 text-muted-foreground" />
            </div>
            <p className="font-medium text-foreground">{product.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{product.category}</p>
            <p className="mt-2 text-sm font-semibold text-primary">Unit: {product.measurementUnit}</p>
          </article>
          ))
        )}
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
      <Link
        to="/admin"
        search={{ tab: "overview" }}
        className="mt-4 inline-flex items-center gap-1 text-sm text-primary"
      >
        Back to Overview <ChevronRight className="size-4" />
      </Link>
    </section>
  );
}