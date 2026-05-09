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
  zone: string;
  status: "Active" | "Offline";
  createdAt?: string;
}

const createVendorInputSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  ownerName: z.string().trim().min(1).max(120),
  phoneNumber: z.string().trim().min(1).max(20),
  zone: z.string().trim().min(1).max(120),
  isActive: z.boolean(),
});

export const listVendors = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("vendors")
    .select("id, store_name, owner_name, phone_number, assigned_zone, is_active, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch vendors: ${error.message}`);
  }

  return data.map((vendor): AdminVendorRecord => ({
    id: vendor.id,
    storeName: vendor.store_name,
    ownerName: vendor.owner_name,
    phoneNumber: vendor.phone_number,
    zone: vendor.assigned_zone,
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

      const { data: inserted, error } = await supabaseAdmin
        .from("vendors")
        .insert({
          store_name: data.storeName,
          owner_name: data.ownerName,
          phone_number: payloadPhoneNumber,
          assigned_zone: data.zone,
          is_active: data.isActive,
        })
        .select("id, store_name, owner_name, phone_number, assigned_zone, is_active, created_at")
        .single();

      if (error) {
        throw new Error(error.message);
      }

      return {
        id: inserted.id,
        storeName: inserted.store_name,
        ownerName: inserted.owner_name,
        phoneNumber: inserted.phone_number,
        zone: inserted.assigned_zone,
        status: inserted.is_active ? "Active" : "Offline",
        createdAt: inserted.created_at ?? undefined,
      } satisfies AdminVendorRecord;
    } catch (error) {
      console.error("createVendor failed:", error);
      throw new Error("Vendor save failed.");
    }
  });
