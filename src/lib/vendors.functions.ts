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
  assigned_zone: string;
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

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const [{ data: vendors, error: vendorsError }, { data: neighborhoods, error: neighborhoodsError }, { data: communes, error: communesError }] =
    await Promise.all([
      (supabaseAdmin as any)
        .from("vendors")
        .select("id, store_name, owner_name, phone_number, assigned_zone, neighborhood_id, is_active, created_at")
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
      zone: communeName && neighborhood ? `${communeName} / ${neighborhood.name}` : vendor.assigned_zone || "Unassigned",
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
          assigned_zone: "Managed by service zones",
          neighborhood_id: data.neighborhoodId,
          is_active: data.isActive,
        })
        .select("id, store_name, owner_name, phone_number, assigned_zone, neighborhood_id, is_active, created_at")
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
            : row.assigned_zone || "Unassigned",
        status: row.is_active ? "Active" : "Offline",
        createdAt: row.created_at ?? undefined,
      } satisfies AdminVendorRecord;
    } catch (error) {
      console.error("createVendor failed:", error);
      throw new Error("Vendor save failed.");
    }
  });
