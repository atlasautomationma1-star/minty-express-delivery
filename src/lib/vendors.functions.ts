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
  neighborhoods?: {
    id: string;
    name: string;
    commune?: {
      name: string;
    };
  } | null;
}

const createVendorInputSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  ownerName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().min(1).max(20),
  neighborhoodId: z.string().uuid(),
  isActive: z.boolean(),
});

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await (supabaseAdmin as any)
    .from("vendors")
    .select(
      "id, store_name, owner_name, phone_number, assigned_zone, neighborhood_id, is_active, created_at, neighborhoods:neighborhood_id(id, name, commune:commune_id(name))",
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch vendors: ${error.message}`);
  }

  return ((data ?? []) as VendorRow[]).map((vendor): AdminVendorRecord => ({
    id: vendor.id,
    storeName: vendor.store_name,
    ownerName: vendor.owner_name,
    phoneNumber: vendor.phone_number,
    neighborhoodId: vendor.neighborhood_id,
    zone:
      vendor.neighborhoods?.commune?.name && vendor.neighborhoods?.name
        ? `${vendor.neighborhoods.commune.name} / ${vendor.neighborhoods.name}`
        : vendor.assigned_zone || "Unassigned",
    status: vendor.is_active ? "Active" : "Offline",
    createdAt: vendor.created_at ?? undefined,
  }));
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
        .select(
          "id, store_name, owner_name, phone_number, assigned_zone, neighborhood_id, is_active, created_at, neighborhoods:neighborhood_id(id, name, commune:commune_id(name))",
        )
        .single();

      if (error) {
        throw new Error(error.message);
      }

      const row = inserted as VendorRow;

      return {
        id: row.id,
        storeName: row.store_name,
        ownerName: row.owner_name,
        phoneNumber: row.phone_number,
        neighborhoodId: row.neighborhood_id,
        zone:
          row.neighborhoods?.commune?.name && row.neighborhoods?.name
            ? `${row.neighborhoods.commune.name} / ${row.neighborhoods.name}`
            : row.assigned_zone || "Unassigned",
        status: row.is_active ? "Active" : "Offline",
        createdAt: row.created_at ?? undefined,
      } satisfies AdminVendorRecord;
    } catch (error) {
      console.error("createVendor failed:", error);
      throw new Error("Vendor save failed.");
    }
  });
