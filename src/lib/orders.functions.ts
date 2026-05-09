import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const orderItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().int().min(1).max(99),
  unitPriceMad: z.number().min(0).max(100000),
});

const createCustomerOrderInputSchema = z.object({
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().regex(/^\+212[0-9]{9}$/),
  neighborhoodId: z.string().uuid(),
  deliveryNotes: z.string().max(600),
  totalPrice: z.number().min(0),
  itemCount: z.number().int().min(1),
  items: z.array(orderItemSchema).min(1),
});

const updateOrderStatusInputSchema = z.object({
  orderId: z.string().uuid(),
  nextStatus: z.enum(["preparing", "ready"]),
});

const upsertCustomerProfileInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
  fullName: z.string().trim().min(1).max(120),
  savedInstructions: z.string().trim().max(600),
  neighborhoodId: z.string().uuid(),
});

type VendorRow = {
  id: string;
  store_name: string;
};

type OrderRow = {
  id: string;
  vendor_id: string;
  customer_name: string;
  customer_phone: string;
  delivery_notes: string;
  status: "new" | "preparing" | "ready" | "delivered";
  total_price: number;
  item_count: number;
  order_items: Array<{ name: string; quantity: number; unitPriceMad: number }>;
  created_at: string;
};

export const createCustomerOrder = createServerFn({ method: "POST" })
  .inputValidator((input) => createCustomerOrderInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: vendor, error: vendorError } = await (supabaseAdmin as any)
        .from("vendors")
        .select("id")
        .eq("is_active", true)
        .eq("neighborhood_id", data.neighborhoodId)
        .order("created_at", { ascending: true })
        .limit(1)
        .single();

      if (vendorError || !vendor?.id) {
        throw new Error("No active vendor available in selected neighborhood.");
      }

      const { data: inserted, error } = await (supabaseAdmin as any)
        .from("orders")
        .insert({
          vendor_id: vendor.id,
          customer_name: data.customerName,
          customer_phone: data.customerPhone,
          neighborhood_id: data.neighborhoodId,
          delivery_notes: data.deliveryNotes,
          status: "new",
          total_price: data.totalPrice,
          item_count: data.itemCount,
          order_items: data.items,
        })
        .select("id")
        .single();

      if (error || !inserted?.id) {
        throw new Error(error?.message ?? "Order insert failed.");
      }

      return { id: inserted.id as string };
    } catch (error) {
      console.error("createCustomerOrder failed:", error);
      throw new Error("Order confirmation failed.");
    }
  });

export const getVendorDashboardData = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { data: vendor, error: vendorError } = await (supabaseAdmin as any)
      .from("vendors")
      .select("id, store_name")
      .eq("is_active", true)
      .order("created_at", { ascending: true })
      .limit(1)
      .single();

    if (vendorError || !vendor?.id) {
      return {
        vendor: null,
        orders: [] as Array<OrderRow>,
      };
    }

    const { data: orders, error: ordersError } = await (supabaseAdmin as any)
      .from("orders")
      .select(
        "id, vendor_id, customer_name, customer_phone, delivery_notes, status, total_price, item_count, order_items, created_at",
      )
      .eq("vendor_id", vendor.id)
      .order("created_at", { ascending: false });

    if (ordersError) {
      throw new Error(ordersError.message);
    }

    return {
      vendor: {
        id: (vendor as VendorRow).id,
        storeName: (vendor as VendorRow).store_name,
      },
      orders: (orders ?? []) as Array<OrderRow>,
    };
  } catch (error) {
    console.error("getVendorDashboardData failed:", error);
    throw new Error("Failed to load vendor queue.");
  }
});

export const updateVendorOrderStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => updateOrderStatusInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: order, error: orderError } = await (supabaseAdmin as any)
        .from("orders")
        .select("id, status")
        .eq("id", data.orderId)
        .single();

      if (orderError || !order?.id) {
        throw new Error("Order not found.");
      }

      const currentStatus = (order as { status: string }).status;
      const allowed =
        (currentStatus === "new" && data.nextStatus === "preparing") ||
        (currentStatus === "preparing" && data.nextStatus === "ready");

      if (!allowed) {
        throw new Error("Invalid status transition.");
      }

      const { error: updateError } = await (supabaseAdmin as any)
        .from("orders")
        .update({ status: data.nextStatus })
        .eq("id", data.orderId);

      if (updateError) {
        throw new Error(updateError.message);
      }

      return { ok: true };
    } catch (error) {
      console.error("updateVendorOrderStatus failed:", error);
      throw new Error("Order status update failed.");
    }
  });

export const upsertCustomerProfile = createServerFn({ method: "POST" })
  .inputValidator((input) => upsertCustomerProfileInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { error } = await (supabaseAdmin as any).from("customers").upsert(
        {
          phone_number: data.phoneNumber,
          full_name: data.fullName,
          saved_instructions: data.savedInstructions,
          neighborhood_id: data.neighborhoodId,
        },
        {
          onConflict: "phone_number",
          ignoreDuplicates: false,
        },
      );

      if (error) {
        throw new Error(error.message);
      }

      return { ok: true };
    } catch (error) {
      console.error("upsertCustomerProfile failed:", error);
      throw new Error("Failed to save customer profile.");
    }
  });