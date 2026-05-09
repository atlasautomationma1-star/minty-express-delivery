import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  formatMoroccoPhoneForPayload,
  isValidMoroccoPhone,
  normalizeMoroccoPhoneInput,
} from "@/lib/morocco-phone";

export interface AdminVendorRecord {
  id: string;
  storeName: string;
  ownerName: string;
  phoneNumber: string;
  neighborhoodId: string | null;
  zone: string;
  status: "Active" | "Offline";
  createdAt?: string;
}

interface VendorRow {
  id: string;
  store_name: string;
  owner_name: string;
  phone_number: string;
  neighborhood_id: string | null;
  is_active: boolean;
  created_at: string | null;
}

interface NeighborhoodRow {
  id: string;
  name: string;
  commune_id: string;
}

interface CommuneRow {
  id: string;
  name: string;
}

const createVendorInputSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  ownerName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().min(1).max(20),
  neighborhoodId: z.string().uuid(),
  isActive: z.boolean(),
});

const updateVendorDetailsInputSchema = z.object({
  vendorId: z.string().uuid(),
  storeName: z.string().trim().min(1).max(120),
  ownerName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
  neighborhoodId: z.string().uuid(),
});

const updateVendorActiveStateInputSchema = z.object({
  vendorId: z.string().uuid(),
  isActive: z.boolean(),
});

const getVendorSalesAnalyticsInputSchema = z.object({
  vendorId: z.string().uuid(),
});

type VendorOrderRow = {
  id: string;
  status: string;
  total_price: number;
  created_at: string;
};

export type VendorSalesAnalytics = {
  todaysRevenueMad: number;
  totalAllTimeSalesMad: number;
  totalCompletedOrders: number;
  lastFiveOrders: Array<{
    id: string;
    status: string;
    totalMad: number;
    createdAt: string;
  }>;
};

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const [{ data: vendors, error: vendorsError }, { data: neighborhoods, error: neighborhoodsError }, { data: communes, error: communesError }] =
    await Promise.all([
      (supabaseAdmin as any)
        .from("vendors")
        .select("id, store_name, owner_name, phone_number, neighborhood_id, is_active, created_at")
        .order("created_at", { ascending: false }),
      (supabaseAdmin as any).from("neighborhoods").select("id, name, commune_id"),
      (supabaseAdmin as any).from("communes").select("id, name"),
    ]);

  if (vendorsError) {
    throw new Error(`Failed to fetch vendors: ${vendorsError.message}`);
  }
  if (neighborhoodsError) {
    throw new Error(`Failed to fetch neighborhoods: ${neighborhoodsError.message}`);
  }
  if (communesError) {
    throw new Error(`Failed to fetch communes: ${communesError.message}`);
  }

  const communeMap = new Map(((communes ?? []) as CommuneRow[]).map((c) => [c.id, c.name]));
  const neighborhoodMap = new Map(((neighborhoods ?? []) as NeighborhoodRow[]).map((n) => [n.id, n]));

  return ((vendors ?? []) as VendorRow[]).map((vendor): AdminVendorRecord => {
    const neighborhood = vendor.neighborhood_id ? neighborhoodMap.get(vendor.neighborhood_id) : undefined;
    const communeName = neighborhood ? communeMap.get(neighborhood.commune_id) : undefined;

    return {
      id: vendor.id,
      storeName: vendor.store_name,
      ownerName: vendor.owner_name,
      phoneNumber: vendor.phone_number,
      neighborhoodId: vendor.neighborhood_id,
      zone: communeName && neighborhood ? `${communeName} / ${neighborhood.name}` : "Unassigned",
      status: vendor.is_active ? "Active" : "Offline",
      createdAt: vendor.created_at ?? undefined,
    };
  });
});

export const createVendor = createServerFn({ method: "POST" })
  .inputValidator((input) => createVendorInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const normalizedPhone = normalizeMoroccoPhoneInput(data.phoneNumber);

      if (!isValidMoroccoPhone(normalizedPhone)) {
        throw new Error("Phone number must be exactly 9 digits.");
      }

      const payloadPhoneNumber = formatMoroccoPhoneForPayload(normalizedPhone);

      const { data: inserted, error } = await (supabaseAdmin as any)
        .from("vendors")
        .insert({
          store_name: data.storeName,
          owner_name: data.ownerName,
          phone_number: payloadPhoneNumber,
          neighborhood_id: data.neighborhoodId,
          is_active: data.isActive,
        })
        .select("id, store_name, owner_name, phone_number, neighborhood_id, is_active, created_at")
        .single();

      if (error) {
        throw new Error(error.message);
      }

      const row = inserted as VendorRow;
      const { data: neighborhood } = await (supabaseAdmin as any)
        .from("neighborhoods")
        .select("id, name, commune_id")
        .eq("id", row.neighborhood_id)
        .single();

      const { data: commune } = await (supabaseAdmin as any)
        .from("communes")
        .select("name")
        .eq("id", (neighborhood as NeighborhoodRow | null)?.commune_id)
        .single();

      return {
        id: row.id,
        storeName: row.store_name,
        ownerName: row.owner_name,
        phoneNumber: row.phone_number,
        neighborhoodId: row.neighborhood_id,
        zone:
          (commune as { name?: string } | null)?.name && (neighborhood as NeighborhoodRow | null)?.name
            ? `${(commune as { name: string }).name} / ${(neighborhood as NeighborhoodRow).name}`
            : "Unassigned",
        status: row.is_active ? "Active" : "Offline",
        createdAt: row.created_at ?? undefined,
      } satisfies AdminVendorRecord;
    } catch (error) {
      console.error("createVendor failed:", error);
      throw new Error("Vendor save failed.");
    }
  });

export const updateVendorDetails = createServerFn({ method: "POST" })
  .inputValidator((input) => updateVendorDetailsInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: updated, error } = await (supabaseAdmin as any)
        .from("vendors")
        .update({
          store_name: data.storeName,
          owner_name: data.ownerName,
          phone_number: data.phoneNumber,
          neighborhood_id: data.neighborhoodId,
        })
        .eq("id", data.vendorId)
        .select("id, store_name, owner_name, phone_number, neighborhood_id, is_active, created_at")
        .single();

      if (error || !updated?.id) {
        throw new Error(error?.message ?? "Vendor update failed.");
      }

      const row = updated as VendorRow;
      const { data: neighborhood, error: neighborhoodError } = await (supabaseAdmin as any)
        .from("neighborhoods")
        .select("id, name, commune_id")
        .eq("id", row.neighborhood_id)
        .single();

      if (neighborhoodError) {
        throw new Error(neighborhoodError.message);
      }

      const { data: commune, error: communeError } = await (supabaseAdmin as any)
        .from("communes")
        .select("name")
        .eq("id", (neighborhood as NeighborhoodRow).commune_id)
        .single();

      if (communeError) {
        throw new Error(communeError.message);
      }

      return {
        id: row.id,
        storeName: row.store_name,
        ownerName: row.owner_name,
        phoneNumber: row.phone_number,
        neighborhoodId: row.neighborhood_id,
        zone: `${(commune as { name: string }).name} / ${(neighborhood as NeighborhoodRow).name}`,
        status: row.is_active ? "Active" : "Offline",
        createdAt: row.created_at ?? undefined,
      } satisfies AdminVendorRecord;
    } catch (error) {
      console.error("updateVendorDetails failed:", error);
      throw new Error("Vendor update failed.");
    }
  });

export const updateVendorActiveState = createServerFn({ method: "POST" })
  .inputValidator((input) => updateVendorActiveStateInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { error } = await (supabaseAdmin as any)
        .from("vendors")
        .update({ is_active: data.isActive })
        .eq("id", data.vendorId);

      if (error) {
        throw new Error(error.message);
      }

      return { ok: true, isActive: data.isActive };
    } catch (error) {
      console.error("updateVendorActiveState failed:", error);
      throw new Error("Failed to update vendor visibility.");
    }
  });

export const getVendorSalesAnalytics = createServerFn({ method: "POST" })
  .inputValidator((input) => getVendorSalesAnalyticsInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const startOfToday = new Date();
      startOfToday.setUTCHours(0, 0, 0, 0);
      const endOfToday = new Date(startOfToday);
      endOfToday.setUTCDate(endOfToday.getUTCDate() + 1);

      const [
        { data: deliveredOrders, error: deliveredOrdersError },
        { data: deliveredOrdersToday, error: deliveredOrdersTodayError },
        { data: recentOrders, error: recentOrdersError },
      ] = await Promise.all([
        (supabaseAdmin as any)
          .from("orders")
          .select("id, total_price")
          .eq("vendor_id", data.vendorId)
          .eq("status", "delivered"),
        (supabaseAdmin as any)
          .from("orders")
          .select("id, total_price")
          .eq("vendor_id", data.vendorId)
          .eq("status", "delivered")
          .gte("created_at", startOfToday.toISOString())
          .lt("created_at", endOfToday.toISOString()),
        (supabaseAdmin as any)
          .from("orders")
          .select("id, status, total_price, created_at")
          .eq("vendor_id", data.vendorId)
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      if (deliveredOrdersError) {
        throw new Error(deliveredOrdersError.message);
      }

      if (deliveredOrdersTodayError) {
        throw new Error(deliveredOrdersTodayError.message);
      }

      if (recentOrdersError) {
        throw new Error(recentOrdersError.message);
      }

      const allTimeDeliveredRows = (deliveredOrders ?? []) as Array<{ total_price: number }>;
      const todaysDeliveredRows = (deliveredOrdersToday ?? []) as Array<{ total_price: number }>;

      const totalAllTimeSalesMad = allTimeDeliveredRows.reduce(
        (sum, row) => sum + Number(row.total_price ?? 0),
        0,
      );

      const todaysRevenueMad = todaysDeliveredRows.reduce(
        (sum, row) => sum + Number(row.total_price ?? 0),
        0,
      );

      return {
        todaysRevenueMad,
        totalAllTimeSalesMad,
        totalCompletedOrders: allTimeDeliveredRows.length,
        lastFiveOrders: ((recentOrders ?? []) as VendorOrderRow[]).map((order) => ({
          id: order.id,
          status: order.status,
          totalMad: Number(order.total_price ?? 0),
          createdAt: order.created_at,
        })),
      } satisfies VendorSalesAnalytics;
    } catch (error) {
      console.error("getVendorSalesAnalytics failed:", error);
      throw new Error("Failed to load vendor sales analytics.");
    }
  });
