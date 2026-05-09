import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bike,
  Search,
  ShoppingCart,
  UserCircle2,
  Plus,
  Minus,
  Trash2,
  X,
  MapPin,
  HandCoins,
  CreditCard,
  CheckCircle2,
  House,
  Sparkles,
  ShieldCheck,
  Carrot,
  Apple,
  Milk,
  Croissant,
  Package,
  MessageCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import {
  formatMoroccoPhoneForPayload,
  isValidMoroccoPhone,
  normalizeMoroccoPhoneInput,
} from "@/lib/morocco-phone";
import { getCustomerCatalogByNeighborhood } from "@/lib/catalog.functions";
import type { ProductCategory } from "@/lib/catalog.functions";
import {
  createOtpRequest,
  getCustomerProfileByPhone,
  upsertCustomerNeighborhood,
  verifyOtpCode,
} from "@/lib/customers.functions";
import { listServiceZones } from "@/lib/locations.functions";
import { createCustomerOrder, upsertCustomerProfile } from "@/lib/orders.functions";
import heroImage from "@/assets/morocco-cyclist-hero.jpg";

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

type Product = {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  measurementUnit: "Kg" | "Liter" | "Piece" | "Pack";
  image: string;
  alt: string;
};

type CategoryChip = {
  category: ProductCategory;
  count: number;
};

const categoryIconMap: Record<ProductCategory, typeof Carrot> = {
  Vegetables: Carrot,
  Fruits: Apple,
  Dairy: Milk,
  Bakery: Croissant,
  Pantry: Package,
};

type CartItem = Product & {
  quantity: number;
};

type CheckoutStep = "details" | "success";
const LOCATION_STORAGE_KEY = "bzaf_fresh_location";
const CUSTOMER_SESSION_STORAGE_KEY = "bzaf.customerSession";
const OTP_WEBHOOK_URL = "https://n8n.srv961724.hstgr.cloud/webhook/otpwtss";

type PersistedLocation = {
  communeId: string;
  neighborhoodId: string;
  locationLabel: string;
};

type CustomerAuthStep = "phone" | "otp";

type CustomerSession = {
  phoneNumber: string;
};

function Index() {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isCustomerAuthModalOpen, setIsCustomerAuthModalOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<CheckoutStep>("details");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [authStep, setAuthStep] = useState<CustomerAuthStep>("phone");
  const [authPhoneInput, setAuthPhoneInput] = useState("");
  const [authPhoneForOtp, setAuthPhoneForOtp] = useState("");
  const [authOtpCode, setAuthOtpCode] = useState("");
  const [isSendingAuthCode, setIsSendingAuthCode] = useState(false);
  const [isVerifyingAuthOtp, setIsVerifyingAuthOtp] = useState(false);
  const [customerSession, setCustomerSession] = useState<CustomerSession | null>(null);
  const locationSyncRef = useRef<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [selectedCommuneId, setSelectedCommuneId] = useState("");
  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState("");
  const [activeCategory, setActiveCategory] = useState<ProductCategory | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const submitOrder = useServerFn(createCustomerOrder);
  const saveCustomerProfile = useServerFn(upsertCustomerProfile);
  const fetchServiceZones = useServerFn(listServiceZones);
  const fetchCatalogByNeighborhood = useServerFn(getCustomerCatalogByNeighborhood);
  const fetchCustomerProfileByPhone = useServerFn(getCustomerProfileByPhone);
  const syncCustomerNeighborhood = useServerFn(upsertCustomerNeighborhood);
  const createOtpRequestFn = useServerFn(createOtpRequest);
  const verifyOtpCodeFn = useServerFn(verifyOtpCode);
  const serviceZonesQuery = useQuery({
    queryKey: ["customer", "service-zones"],
    queryFn: () => fetchServiceZones(),
  });
  const catalogQuery = useQuery({
    queryKey: ["customer", "catalog", selectedNeighborhoodId],
    queryFn: () => fetchCatalogByNeighborhood({ data: { neighborhoodId: selectedNeighborhoodId } }),
    enabled: !!selectedNeighborhoodId,
    refetchInterval: selectedNeighborhoodId ? 5_000 : false,
  });
  const customerProfileQuery = useQuery({
    queryKey: ["customer", "profile", customerSession?.phoneNumber ?? null],
    queryFn: () =>
      fetchCustomerProfileByPhone({
        data: { phoneNumber: customerSession!.phoneNumber },
      }),
    enabled: !!customerSession?.phoneNumber,
  });

  const serviceZones = serviceZonesQuery.data ?? [];
  const neighborhoodOptions =
    serviceZones.find((zone) => zone.id === selectedCommuneId)?.neighborhoods ?? [];

  const selectedLocationLabel = useMemo(() => {
    if (!selectedCommuneId || !selectedNeighborhoodId) {
      return "Select delivery location";
    }

    const commune = serviceZones.find((zone) => zone.id === selectedCommuneId);
    const neighborhood = commune?.neighborhoods.find((zone) => zone.id === selectedNeighborhoodId);

    if (!commune || !neighborhood) {
      return "Select delivery location";
    }

    return `${commune.name} / ${neighborhood.name}`;
  }, [selectedCommuneId, selectedNeighborhoodId, serviceZones]);

  const resolveLocationByNeighborhoodId = (neighborhoodId: string) => {
    for (const commune of serviceZones) {
      const neighborhood = commune.neighborhoods.find((zone) => zone.id === neighborhoodId);
      if (neighborhood) {
        return {
          communeId: commune.id,
          neighborhoodId: neighborhood.id,
          locationLabel: `${commune.name} / ${neighborhood.name}`,
        } satisfies PersistedLocation;
      }
    }

    return null;
  };

  const persistLocation = (location: PersistedLocation) => {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
  };

  const applyLocation = (location: PersistedLocation) => {
    setSelectedCommuneId(location.communeId);
    setSelectedNeighborhoodId(location.neighborhoodId);
    persistLocation(location);
    setIsLocationModalOpen(false);
  };

  const readPersistedLocation = () => {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as
        | PersistedLocation
        | {
            communeId?: string;
            neighborhoodId?: string;
          };

      if (!parsed.neighborhoodId) {
        return null;
      }

      const resolved = resolveLocationByNeighborhoodId(parsed.neighborhoodId);
      if (!resolved) {
        return null;
      }

      if (!parsed.communeId || parsed.communeId !== resolved.communeId) {
        persistLocation(resolved);
      }

      return resolved;
    } catch {
      localStorage.removeItem(LOCATION_STORAGE_KEY);
      return null;
    }
  };

  const categories = useMemo(() => {
    const counts = new Map<ProductCategory, number>();
    for (const item of catalogQuery.data?.items ?? []) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(
      ([category, count]): CategoryChip => ({
        category,
        count,
      }),
    );
  }, [catalogQuery.data]);

  const products = useMemo<Product[]>(() => {
    const rows = catalogQuery.data?.items ?? [];
    return rows.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      price: item.vendorPrice,
      measurementUnit: item.measurementUnit,
      image: heroImage,
      alt: `${item.name} product image`,
    }));
  }, [catalogQuery.data]);

  const displayedProducts = useMemo(
    () => (activeCategory ? products.filter((product) => product.category === activeCategory) : products),
    [activeCategory, products],
  );

  useEffect(() => {
    if (activeCategory && !categories.some((item) => item.category === activeCategory)) {
      setActiveCategory(null);
    }
  }, [activeCategory, categories]);

  useEffect(() => {
    const persistedCustomerSession = localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY);
    if (!persistedCustomerSession) {
      return;
    }

    try {
      const parsed = JSON.parse(persistedCustomerSession) as CustomerSession;
      if (typeof parsed?.phoneNumber === "string" && /^\+212[0-9]{9}$/.test(parsed.phoneNumber)) {
        setCustomerSession({ phoneNumber: parsed.phoneNumber });
      }
    } catch {
      localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    if (serviceZones.length === 0) {
      return;
    }

    const persistedLocation = readPersistedLocation();
    if (persistedLocation) {
      applyLocation(persistedLocation);
      return;
    }

    if (!customerSession?.phoneNumber && !selectedNeighborhoodId) {
      setIsLocationModalOpen(true);
    }
  }, [serviceZones, customerSession?.phoneNumber]);

  useEffect(() => {
    if (customerSession?.phoneNumber) {
      setPhoneNumber(customerSession.phoneNumber);
    } else {
      setPhoneNumber("");
    }
  }, [customerSession]);

  useEffect(() => {
    const profile = customerProfileQuery.data;
    if (customerSession?.phoneNumber && customerProfileQuery.isLoading) {
      return;
    }

    const persistedLocation = readPersistedLocation();
    if (persistedLocation) {
      applyLocation(persistedLocation);

      if (
        customerSession?.phoneNumber &&
        locationSyncRef.current !== `${customerSession.phoneNumber}:${persistedLocation.neighborhoodId}` &&
        profile?.neighborhoodId !== persistedLocation.neighborhoodId
      ) {
        locationSyncRef.current = `${customerSession.phoneNumber}:${persistedLocation.neighborhoodId}`;
        void syncCustomerNeighborhood({
          data: {
            phoneNumber: customerSession.phoneNumber,
            neighborhoodId: persistedLocation.neighborhoodId,
          },
        }).catch((error) => {
          console.error("Failed to sync customer neighborhood:", error);
          locationSyncRef.current = null;
        });
      }

      return;
    }

    if (profile) {
      setFullName((current) => (current.trim().length > 0 ? current : (profile.fullName ?? "")));
      setDeliveryNotes((current) =>
        current.trim().length > 0 ? current : (profile.savedInstructions ?? ""),
      );

      const profileLocation = resolveLocationByNeighborhoodId(profile.neighborhoodId);
      if (profileLocation) {
        applyLocation(profileLocation);
        return;
      }
    }

    setIsLocationModalOpen(true);
  }, [
    customerProfileQuery.data,
    customerProfileQuery.isLoading,
    customerSession?.phoneNumber,
    serviceZones,
    syncCustomerNeighborhood,
  ]);

  const normalizedAuthPhone = useMemo(
    () => normalizeMoroccoPhoneInput(authPhoneInput),
    [authPhoneInput],
  );
  const isAuthPhoneValid = isValidMoroccoPhone(normalizedAuthPhone);

  const sendCustomerOtp = async () => {
    if (!isAuthPhoneValid) {
      toast.error("Please enter a valid Moroccan phone number.");
      return;
    }

    setIsSendingAuthCode(true);
    try {
      const fullPhoneNumber = formatMoroccoPhoneForPayload(normalizedAuthPhone);
      const otpPayload = await createOtpRequestFn({
        data: { phoneNumber: fullPhoneNumber },
      });

      setAuthPhoneForOtp(fullPhoneNumber);
      toast.success("Code sent on WhatsApp.");
      setAuthStep("otp");

      fetch(OTP_WEBHOOK_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phoneNumber: otpPayload.phoneNumber,
          otpCode: otpPayload.otpCode,
        }),
      }).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Webhook request failed with status ${response.status}`);
        }
      }).catch((error) => {
        console.error("OTP webhook trigger failed:", error);
        toast.error("Code generated, but WhatsApp delivery is delayed. Please retry in a moment.");
      });
    } catch {
      toast.error("Unable to send code right now. Please try again.");
    } finally {
      setIsSendingAuthCode(false);
    }
  };

  const verifyCustomerOtpAndLogin = async () => {
    if (authOtpCode.length !== 4) {
      toast.error("Please enter the 4-digit code.");
      return;
    }

    setIsVerifyingAuthOtp(true);
    try {
      const phoneNumberToVerify = authPhoneForOtp || formatMoroccoPhoneForPayload(normalizedAuthPhone);
      const verification = await verifyOtpCodeFn({
        data: {
          phoneNumber: phoneNumberToVerify,
          otpCode: authOtpCode,
        },
      });

      if (!verification.verified) {
        toast.error("Wrong Code");
        return;
      }

      const session = {
        phoneNumber: phoneNumberToVerify,
      } satisfies CustomerSession;

      setCustomerSession(session);
      localStorage.setItem(CUSTOMER_SESSION_STORAGE_KEY, JSON.stringify(session));
      setIsCustomerAuthModalOpen(false);
      setAuthStep("phone");
      setAuthPhoneForOtp("");
      setAuthOtpCode("");
      toast.success("Logged in successfully.");
    } catch {
      toast.error("Unable to verify code right now. Please try again.");
    } finally {
      setIsVerifyingAuthOtp(false);
    }
  };

  const logoutCustomer = () => {
    localStorage.removeItem(CUSTOMER_SESSION_STORAGE_KEY);
    setCustomerSession(null);
    setAuthStep("phone");
    setAuthPhoneForOtp("");
    setAuthOtpCode("");
    setAuthPhoneInput("");
    setIsCustomerAuthModalOpen(false);
    toast.success("Logged out.");
  };

  const addToCart = (product: Product) => {
    if (!selectedNeighborhoodId) {
      setIsLocationModalOpen(true);
      toast.error("Select your delivery location first.");
      return;
    }

    setCartItems((currentItems) => {
      const existingItem = currentItems.find((item) => item.id === product.id);

      if (existingItem) {
        return currentItems.map((item) =>
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }

      return [...currentItems, { ...product, quantity: 1 }];
    });

    toast.success("Added to cart", {
      description: product.name,
      duration: 1400,
    });
  };

  const increaseQuantity = (productId: string) => {
    setCartItems((currentItems) =>
      currentItems.map((item) =>
        item.id === productId ? { ...item, quantity: item.quantity + 1 } : item,
      ),
    );
  };

  const decreaseQuantity = (productId: string) => {
    setCartItems((currentItems) =>
      currentItems
        .map((item) => (item.id === productId ? { ...item, quantity: item.quantity - 1 } : item))
        .filter((item) => item.quantity > 0),
    );
  };

  const removeItem = (productId: string) => {
    setCartItems((currentItems) => currentItems.filter((item) => item.id !== productId));
  };

  const openCheckout = () => {
    if (!selectedNeighborhoodId) {
      setIsLocationModalOpen(true);
      toast.error("Select your delivery location first.");
      return;
    }

    if (!customerSession?.phoneNumber) {
      setIsCartOpen(false);
      setIsCustomerAuthModalOpen(true);
      toast.error("Login is required before checkout.");
      return;
    }

    setIsCartOpen(false);
    setCheckoutStep("details");
    setIsCheckoutOpen(true);
  };

  const confirmOrder = async () => {
    if (!customerSession?.phoneNumber) {
      setIsCustomerAuthModalOpen(true);
      toast.error("Please login first.");
      return;
    }

    if (!fullName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }

    if (!selectedNeighborhoodId) {
      setIsLocationModalOpen(true);
      toast.error("Select your delivery location first.");
      return;
    }

    try {
      setIsSubmittingOrder(true);

      await saveCustomerProfile({
        data: {
          phoneNumber: customerSession.phoneNumber,
          fullName: fullName.trim(),
          savedInstructions: deliveryNotes.trim(),
          neighborhoodId: selectedNeighborhoodId,
        },
      });

      await submitOrder({
        data: {
          customerName: fullName.trim(),
          customerPhone: customerSession.phoneNumber,
          neighborhoodId: selectedNeighborhoodId,
          deliveryNotes: deliveryNotes.trim(),
          totalPrice: cartTotal,
          itemCount: cartCount,
          items: cartItems.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unitPriceMad: item.price,
          })),
        },
      });

      setCheckoutStep("success");
      setCartItems([]);
      toast.success("Order confirmed successfully.");
    } catch (error) {
      console.error("Failed to confirm order:", error);
      toast.error("Failed to confirm order. Please try again.");
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const returnToHome = () => {
    setIsCheckoutOpen(false);
    setCheckoutStep("details");
  };

  const cartCount = useMemo(
    () => cartItems.reduce((total, item) => total + item.quantity, 0),
    [cartItems],
  );

  const cartTotal = useMemo(
    () => cartItems.reduce((total, item) => total + item.price * item.quantity, 0),
    [cartItems],
  );

  const cartLabel = useMemo(() => `${cartCount} item${cartCount === 1 ? "" : "s"}`, [cartCount]);

  const canConfirmOrder =
    !isSubmittingOrder &&
    cartItems.length > 0 &&
    fullName.trim().length > 0 &&
    !!customerSession?.phoneNumber &&
    !!selectedNeighborhoodId;

  const saveLocationSelection = async () => {
    if (!selectedCommuneId || !selectedNeighborhoodId) {
      toast.error("Please select both commune and neighborhood.");
      return;
    }

    const commune = serviceZones.find((zone) => zone.id === selectedCommuneId);
    const neighborhood = commune?.neighborhoods.find((zone) => zone.id === selectedNeighborhoodId);

    if (!commune || !neighborhood) {
      toast.error("Invalid location selection. Please try again.");
      return;
    }

    const location = {
      communeId: commune.id,
      neighborhoodId: neighborhood.id,
      locationLabel: `${commune.name} / ${neighborhood.name}`,
    } satisfies PersistedLocation;

    persistLocation(location);

    if (customerSession?.phoneNumber) {
      try {
        locationSyncRef.current = `${customerSession.phoneNumber}:${location.neighborhoodId}`;
        await syncCustomerNeighborhood({
          data: {
            phoneNumber: customerSession.phoneNumber,
            neighborhoodId: location.neighborhoodId,
          },
        });
      } catch (error) {
        console.error("Failed to sync customer neighborhood:", error);
        locationSyncRef.current = null;
        toast.error("Location saved locally, but cloud sync failed. Please retry.");
      }
    }

    setIsLocationModalOpen(false);
    toast.success("Delivery location saved.");
  };

  return (
    <>
      <main className="app-shell min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-50 border-b border-border/70 glass-panel">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
            <a href="#" className="inline-flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Bike className="size-5" />
              </span>
              <span className="text-base font-semibold tracking-tight text-gradient-brand">
                Bzaf Fresh
              </span>
            </a>

            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="ml-1 hidden items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted sm:inline-flex"
            >
              <MapPin className="size-3.5 text-primary" />
              {selectedLocationLabel}
            </button>

            <div className="relative ml-auto hidden min-w-0 max-w-md flex-1 sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                aria-label="Search products"
                placeholder="Search essentials"
                className="h-10 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
              />
            </div>

            <button
              aria-label="User profile"
              onClick={() => setIsCustomerAuthModalOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
            >
              <UserCircle2 className="size-5" />
            </button>

            <button
              aria-label={cartLabel}
              onClick={() => setIsCartOpen(true)}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
            >
              <ShoppingCart className="size-5" />
              <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-destructive-foreground">
                {cartCount}
              </span>
            </button>
          </div>
          <div className="mx-auto w-full max-w-6xl px-4 pb-3 sm:hidden">
            <button
              type="button"
              onClick={() => setIsLocationModalOpen(true)}
              className="mb-2 inline-flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted"
            >
              <MapPin className="size-3.5 text-primary" />
              {selectedLocationLabel}
            </button>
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
          <div className="animate-fade-in flex flex-col justify-center gap-4">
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

          <div className="signature-tilt animate-enter overflow-hidden rounded-2xl border border-border/70 bg-card">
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
            <span className="text-xs font-medium text-muted-foreground">
              {activeCategory ? `${activeCategory} selected` : "Essentials first"}
            </span>
          </div>
          <div className="category-scroll flex gap-3 overflow-x-auto pb-1">
            {categories.length === 0 ? (
              <span className="text-sm text-muted-foreground">No categories available in your area yet.</span>
            ) : (
              categories.map((item) => {
                const Icon = categoryIconMap[item.category];
                const isActive = activeCategory === item.category;

                return (
                  <button
                    type="button"
                    key={item.category}
                    onClick={() => setActiveCategory((current) => (current === item.category ? null : item.category))}
                    className={`inline-flex min-w-max items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium transition-all duration-200 ${
                      isActive
                        ? "border-primary bg-primary/10 text-primary shadow-sm"
                        : "border-border bg-card text-foreground shadow-sm hover:border-primary/40 hover:text-primary hover:shadow-md"
                    }`}
                    aria-pressed={isActive}
                  >
                    <Icon className="size-4" />
                    <span>{item.category}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      {item.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <section className="mx-auto mt-8 w-full max-w-6xl px-4 pb-10 sm:px-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Featured products</h2>
            <span className="text-xs font-medium text-muted-foreground">Prices in MAD</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {displayedProducts.map((product) => (
              <article
                key={product.id}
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
                    <p className="mt-1 text-sm font-semibold text-primary">
                      {product.price} MAD / {product.measurementUnit}
                    </p>
                  </div>
                  <Button
                    variant="soft"
                    size="sm"
                    className="w-full rounded-xl"
                    onClick={() => addToCart(product)}
                  >
                    <Plus className="size-4" />
                    Add
                  </Button>
                </div>
              </article>
            ))}
          </div>

          {displayedProducts.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No active products available in this category right now.</p>
          ) : null}
        </section>

        <section className="mx-auto mb-10 w-full max-w-6xl px-4 sm:px-6">
          <div className="surface-panel flex items-center gap-3 rounded-2xl border border-success/30 px-4 py-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">Zero Carbon Emissions</p>
              <p className="text-sm text-muted-foreground">
                Every order is delivered by bicycle, reducing traffic and keeping Moroccan air
                cleaner.
              </p>
            </div>
          </div>
        </section>
      </main>

      {isCartOpen ? (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-background shadow-2xl animate-in slide-in-from-right duration-300">
            <div className="flex items-start justify-between border-b border-border p-5">
              <div>
                <h2 className="text-left text-xl font-semibold text-foreground">Your Cart</h2>
                <p className="text-left text-sm text-muted-foreground">{cartLabel} in your basket</p>
              </div>
              <button
                aria-label="Close cart drawer"
                onClick={() => setIsCartOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            {cartItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <ShoppingCart className="size-6" />
                </div>
                <p className="mt-5 text-lg font-semibold text-foreground">Your cart is empty</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Let&apos;s get some fresh groceries!
                </p>
                <Button
                  variant="hero"
                  className="mt-6 rounded-xl"
                  onClick={() => setIsCartOpen(false)}
                >
                  Continue Shopping
                </Button>
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {cartItems.map((item) => (
                    <article
                      key={item.id}
                      className="surface-panel flex items-center gap-3 rounded-xl border border-border p-3"
                    >
                      <img
                        src={item.image}
                        alt={item.alt}
                        className="h-14 w-14 rounded-lg object-cover"
                        width={112}
                        height={112}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
                        <p className="text-sm font-medium text-primary">{item.price} MAD</p>
                        <div className="mt-2 inline-flex items-center gap-2">
                          <button
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() => decreaseQuantity(item.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-foreground transition hover:bg-muted"
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="min-w-5 text-center text-sm font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            aria-label={`Increase quantity of ${item.name}`}
                            onClick={() => increaseQuantity(item.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-foreground transition hover:bg-muted"
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                      </div>
                      <button
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeItem(item.id)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </article>
                  ))}
                </div>

                <div className="border-t border-border p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <p className="text-sm font-medium text-muted-foreground">Total Price</p>
                    <p className="text-xl font-semibold text-foreground">{cartTotal} MAD</p>
                  </div>
                  <Button variant="hero" size="lg" className="w-full rounded-xl" onClick={openCheckout}>
                    Proceed to Checkout
                  </Button>
                </div>
              </>
            )}
          </aside>
        </div>
      ) : null}

      {isCheckoutOpen ? (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-black/40" />
          <section className="absolute inset-0 flex flex-col bg-background animate-in fade-in duration-300">
            <header className="flex items-start justify-between border-b border-border px-4 py-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Checkout</h2>
                <p className="text-sm text-muted-foreground">Review and confirm your delivery</p>
              </div>
              <button
                aria-label="Close checkout"
                onClick={() => setIsCheckoutOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </header>

            {checkoutStep === "success" ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
                <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-success/15 text-success">
                  <CheckCircle2 className="size-10" />
                </span>
                <h3 className="mt-6 text-2xl font-semibold text-foreground">Order Placed Successfully!</h3>
                <p className="mt-2 max-w-xs text-sm text-muted-foreground">
                  Your cyclist is on the way.
                </p>
                <Button variant="hero" className="mt-8 rounded-xl" onClick={returnToHome}>
                  <House className="size-4" />
                  Return to Home
                </Button>
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-28 pt-4">
                  <section className="space-y-2 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">Delivery Location</p>
                    <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <MapPin className="size-4 text-primary" />
                      <span>{selectedLocationLabel}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Locked from your onboarding selection</p>
                  </section>

                  <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
                    <h3 className="text-sm font-semibold text-foreground">Delivery Details</h3>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground" htmlFor="fullName">
                        Full Name
                      </label>
                      <input
                        id="fullName"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="Enter your full name"
                        className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground" htmlFor="phoneNumber">
                        Phone Number
                      </label>
                      <div className="flex h-10 items-center overflow-hidden rounded-xl border border-input bg-muted/60">
                        <span className="px-3 text-sm font-medium text-muted-foreground">+212</span>
                        <input
                          id="phoneNumber"
                          value={phoneNumber.replace(/^\+212/, "")}
                          inputMode="numeric"
                          autoComplete="tel"
                          readOnly
                          className="h-full w-full border-0 bg-transparent px-1.5 pr-3 text-sm text-foreground outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-muted-foreground" htmlFor="deliveryNotes">
                        Delivery Instructions (Optional)
                      </label>
                      <textarea
                        id="deliveryNotes"
                        value={deliveryNotes}
                        onChange={(event) => setDeliveryNotes(event.target.value)}
                        placeholder="Example: call before arrival, leave at door, or gate code"
                        className="min-h-24 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                      />
                    </div>
                  </section>

                  <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
                    <h3 className="text-sm font-semibold text-foreground">Payment Method</h3>
                    <button className="flex w-full items-center justify-between rounded-xl border border-primary/30 bg-primary/10 p-3 text-left">
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                          <HandCoins className="size-4" />
                        </span>
                        Cash on Delivery (COD)
                      </span>
                      <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground">
                        Default
                      </span>
                    </button>
                    <button
                      disabled
                      className="flex w-full items-center justify-between rounded-xl border border-border bg-muted/50 p-3 text-left opacity-75"
                    >
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <CreditCard className="size-4" />
                        </span>
                        Credit Card
                      </span>
                      <span className="rounded-full border border-border px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                        Coming Soon
                      </span>
                    </button>
                  </section>

                  <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
                    <h3 className="text-sm font-semibold text-foreground">Order Summary</h3>
                    <div className="space-y-2">
                      {cartItems.map((item) => (
                        <div key={item.id} className="flex items-center justify-between text-sm">
                          <p className="text-foreground">
                            {item.name} <span className="text-muted-foreground">x{item.quantity}</span>
                          </p>
                          <p className="font-medium text-foreground">{item.price * item.quantity} MAD</p>
                        </div>
                      ))}
                    </div>
                    <div className="border-t border-border pt-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-muted-foreground">Final Total</p>
                        <p className="text-lg font-semibold text-foreground">{cartTotal} MAD</p>
                      </div>
                    </div>
                  </section>
                </div>

                <div className="absolute bottom-0 left-0 right-0 border-t border-border bg-background/95 p-4 backdrop-blur">
                  <Button
                    variant="hero"
                    size="lg"
                    className="w-full rounded-xl"
                    onClick={confirmOrder}
                    disabled={!canConfirmOrder}
                  >
                    {isSubmittingOrder ? "Confirming..." : "Confirm Order"}
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}

      {isCustomerAuthModalOpen ? (
        <div className="fixed inset-0 z-[95]">
          <div className="absolute inset-0 bg-black/50" />
          <section className="absolute inset-0 flex items-center justify-center px-4">
            <div className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-2xl">
              <h2 className="text-lg font-semibold text-foreground">
                {customerSession ? "Account" : "Customer Login"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {customerSession
                  ? "You are currently signed in."
                  : "Sign in with your WhatsApp OTP to continue."}
              </p>

              {customerSession ? (
                <div className="mt-4 space-y-3">
                  <section className="space-y-2 rounded-2xl border border-primary/30 bg-primary/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">Phone Number</p>
                    <p className="text-sm font-medium text-foreground">{customerSession.phoneNumber}</p>
                  </section>
                  <Button variant="soft" className="w-full rounded-xl" onClick={() => setIsCustomerAuthModalOpen(false)}>
                    Close
                  </Button>
                  <Button variant="destructive" className="w-full rounded-xl" onClick={logoutCustomer}>
                    Logout
                  </Button>
                </div>
              ) : authStep === "phone" ? (
                <div className="mt-4 space-y-3">
                  <div className="space-y-2">
                    <label htmlFor="customer-auth-phone" className="text-xs font-medium text-muted-foreground">
                      Phone Number
                    </label>
                    <div className="flex h-11 items-center overflow-hidden rounded-xl border border-input bg-background focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/30">
                      <span className="px-3 text-sm font-medium text-muted-foreground">+212</span>
                      <input
                        id="customer-auth-phone"
                        value={authPhoneInput}
                        onChange={(event) => setAuthPhoneInput(normalizeMoroccoPhoneInput(event.target.value))}
                        placeholder="6XXXXXXXX"
                        inputMode="numeric"
                        autoComplete="tel"
                        className="h-full w-full border-0 bg-transparent px-1.5 pr-3 text-sm outline-none"
                      />
                    </div>
                  </div>

                  <Button
                    variant="hero"
                    className="w-full rounded-xl"
                    onClick={sendCustomerOtp}
                    disabled={!isAuthPhoneValid || isSendingAuthCode}
                  >
                    <MessageCircle className="size-4" />
                    {isSendingAuthCode ? "Sending..." : "Send Code via WhatsApp"}
                  </Button>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <p className="text-center text-sm text-muted-foreground">Enter the 4-digit code sent to WhatsApp</p>
                  <div className="flex justify-center">
                    <InputOTP
                      value={authOtpCode}
                      onChange={(value) => setAuthOtpCode(value.replace(/\D/g, "").slice(0, 4))}
                      maxLength={4}
                      inputMode="numeric"
                    >
                      <InputOTPGroup className="gap-2">
                        <InputOTPSlot index={0} className="h-12 w-12 rounded-lg border border-input text-lg" />
                        <InputOTPSlot index={1} className="h-12 w-12 rounded-lg border border-input text-lg" />
                        <InputOTPSlot index={2} className="h-12 w-12 rounded-lg border border-input text-lg" />
                        <InputOTPSlot index={3} className="h-12 w-12 rounded-lg border border-input text-lg" />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>

                  <Button
                    variant="hero"
                    className="w-full rounded-xl"
                    onClick={verifyCustomerOtpAndLogin}
                    disabled={authOtpCode.length !== 4 || isVerifyingAuthOtp}
                  >
                    {isVerifyingAuthOtp ? "Verifying..." : "Verify & Login"}
                  </Button>

                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setAuthStep("phone");
                      setAuthPhoneForOtp("");
                      setAuthOtpCode("");
                    }}
                  >
                    Change phone number
                  </Button>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : null}

      {isLocationModalOpen ? (
        <div className="fixed inset-0 z-[90]">
          <div className="absolute inset-0 bg-black/50" />
          <section className="absolute inset-0 flex items-center justify-center px-4">
            <div className="w-full max-w-md rounded-2xl border border-border bg-background p-5 shadow-2xl">
              <h2 className="text-lg font-semibold text-foreground">Select Your Delivery Location</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose your Jamaa Tourabiya and Hay / Douar before placing orders.
              </p>

              <div className="mt-4 space-y-3">
                <div className="space-y-2">
                  <label htmlFor="location-commune" className="text-xs font-medium text-muted-foreground">
                    Jamaa Tourabiya
                  </label>
                  <select
                    id="location-commune"
                    value={selectedCommuneId}
                    onChange={(event) => {
                      setSelectedCommuneId(event.target.value);
                      setSelectedNeighborhoodId("");
                    }}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                  >
                    <option value="">Select commune</option>
                    {serviceZones.map((commune) => (
                      <option key={commune.id} value={commune.id}>
                        {commune.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label htmlFor="location-neighborhood" className="text-xs font-medium text-muted-foreground">
                    Hay / Douar
                  </label>
                  <select
                    id="location-neighborhood"
                    value={selectedNeighborhoodId}
                    onChange={(event) => setSelectedNeighborhoodId(event.target.value)}
                    disabled={!selectedCommuneId}
                    className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition disabled:cursor-not-allowed disabled:opacity-60 focus:border-primary/50 focus:ring-2 focus:ring-ring/30"
                  >
                    <option value="">Select neighborhood</option>
                    {neighborhoodOptions.map((neighborhood) => (
                      <option key={neighborhood.id} value={neighborhood.id}>
                        {neighborhood.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <Button
                variant="hero"
                className="mt-5 w-full rounded-xl"
                onClick={saveLocationSelection}
                disabled={!selectedCommuneId || !selectedNeighborhoodId || serviceZonesQuery.isLoading}
              >
                Confirm Location
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
