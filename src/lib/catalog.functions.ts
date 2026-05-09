import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const measurementUnitSchema = z.enum(["Kg", "Liter", "Piece", "Pack"]);
const productCategorySchema = z.enum(["Vegetables", "Fruits", "Dairy", "Bakery", "Pantry"]);

const createMasterProductInputSchema = z.object({
  name: z.string().trim().min(1).max(140),
  category: productCategorySchema,
  measurementUnit: measurementUnitSchema,
});

const customerCatalogInputSchema = z.object({
  neighborhoodId: z.string().uuid(),
});

const upsertVendorProductInputSchema = z.object({
  masterProductId: z.string().uuid(),
  vendorPrice: z.number().min(0),
  isAvailable: z.boolean(),
});

type MasterProductRow = {
  id: string;
  product_name: string;
  category: "Vegetables" | "Fruits" | "Dairy" | "Bakery" | "Pantry";
  measurement_unit: "Kg" | "Liter" | "Piece" | "Pack";
  created_at: string;
};

type VendorProductRow = {
  id: string;
  master_product_id: string;
  vendor_price: number;
  is_available: boolean;
};

type VendorRow = {
  id: string;
  store_name: string;
  neighborhood_id: string;
};

export const listMasterProducts = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { data, error } = await (supabaseAdmin as any)
      .from("master_products")
      .select("id, product_name, category, measurement_unit, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []) as MasterProductRow[];
  } catch (error) {
    console.error("listMasterProducts failed:", error);
    throw new Error("Failed to load master products.");
  }
});

export const createMasterProduct = createServerFn({ method: "POST" })
  .inputValidator((input) => createMasterProductInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: inserted, error } = await (supabaseAdmin as any)
        .from("master_products")
        .insert({
          product_name: data.name,
          category: data.category,
          measurement_unit: data.measurementUnit,
        })
        .select("id, product_name, category, measurement_unit, created_at")
        .single();

      if (error || !inserted?.id) {
        throw new Error(error?.message ?? "Master product insert failed.");
      }

      return inserted as MasterProductRow;
    } catch (error) {
      console.error("createMasterProduct failed:", error);
      throw new Error("Failed to save master product.");
    }
  });

function getCurrentVendorQuery() {
  return (supabaseAdmin as any)
    .from("vendors")
    .select("id, store_name, neighborhood_id")
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .single();
}

export const getVendorInventoryData = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const { data: vendor, error: vendorError } = await getCurrentVendorQuery();

    if (vendorError || !vendor?.id) {
      return {
        vendor: null,
        products: [] as Array<{
          id: string;
          name: string;
          category: "Vegetables" | "Fruits" | "Dairy" | "Bakery" | "Pantry";
          measurementUnit: "Kg" | "Liter" | "Piece" | "Pack";
          vendorProductId: string | null;
          vendorPrice: number;
          isAvailable: boolean;
        }>,
      };
    }

    const [{ data: masterProducts, error: masterError }, { data: vendorProducts, error: vendorProductsError }] =
      await Promise.all([
        (supabaseAdmin as any)
          .from("master_products")
          .select("id, product_name, category, measurement_unit, created_at")
          .order("created_at", { ascending: false }),
        (supabaseAdmin as any)
          .from("vendor_products")
          .select("id, master_product_id, vendor_price, is_available")
          .eq("vendor_id", vendor.id),
      ]);

    if (masterError) {
      throw new Error(masterError.message);
    }

    if (vendorProductsError) {
      throw new Error(vendorProductsError.message);
    }

    const vendorMap = new Map<string, VendorProductRow>(
      ((vendorProducts ?? []) as VendorProductRow[]).map((row) => [row.master_product_id, row]),
    );

    return {
      vendor: vendor as VendorRow,
      products: ((masterProducts ?? []) as MasterProductRow[]).map((masterProduct) => {
        const linked = vendorMap.get(masterProduct.id);
        return {
          id: masterProduct.id,
          name: masterProduct.product_name,
          category: masterProduct.category,
          measurementUnit: masterProduct.measurement_unit,
          vendorProductId: linked?.id ?? null,
          vendorPrice: Number(linked?.vendor_price ?? 0),
          isAvailable: linked?.is_available ?? false,
        };
      }),
    };
  } catch (error) {
    console.error("getVendorInventoryData failed:", error);
    throw new Error("Failed to load vendor inventory.");
  }
});

export const upsertVendorInventoryItem = createServerFn({ method: "POST" })
  .inputValidator((input) => upsertVendorProductInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: vendor, error: vendorError } = await getCurrentVendorQuery();

      if (vendorError || !vendor?.id) {
        throw new Error("No active vendor available.");
      }

      const { error } = await (supabaseAdmin as any).from("vendor_products").upsert(
        {
          vendor_id: (vendor as VendorRow).id,
          master_product_id: data.masterProductId,
          vendor_price: data.vendorPrice,
          is_available: data.isAvailable,
        },
        {
          onConflict: "vendor_id,master_product_id",
        },
      );

      if (error) {
        throw new Error(error.message);
      }

      return { ok: true };
    } catch (error) {
      console.error("upsertVendorInventoryItem failed:", error);
      throw new Error("Failed to save vendor inventory item.");
    }
  });

export const getCustomerCatalogByNeighborhood = createServerFn({ method: "POST" })
  .inputValidator((input) => customerCatalogInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: vendor, error: vendorError } = await (supabaseAdmin as any)
        .from("vendors")
        .select("id, store_name, neighborhood_id")
        .eq("neighborhood_id", data.neighborhoodId)
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .limit(1)
        .single();

      if (vendorError || !vendor?.id) {
        return {
          vendor: null,
          items: [] as Array<{
            id: string;
            name: string;
            category: "Vegetables" | "Fruits" | "Dairy" | "Bakery" | "Pantry";
            measurementUnit: "Kg" | "Liter" | "Piece" | "Pack";
            vendorPrice: number;
            isAvailable: boolean;
          }>,
        };
      }

      const { data: rows, error: rowsError } = await (supabaseAdmin as any)
        .from("vendor_products")
        .select(
          "vendor_price, is_available, master_products:master_product_id(id, product_name, category, measurement_unit)",
        )
        .eq("vendor_id", vendor.id)
        .eq("is_available", true)
        .order("created_at", { ascending: false });

      if (rowsError) {
        throw new Error(rowsError.message);
      }

      return {
        vendor: vendor as VendorRow,
        items: ((rows ?? []) as Array<{
          vendor_price: number;
          is_available: boolean;
          master_products: {
            id: string;
            product_name: string;
            category: "Vegetables" | "Fruits" | "Dairy" | "Bakery" | "Pantry";
            measurement_unit: "Kg" | "Liter" | "Piece" | "Pack";
          } | null;
        }>)
          .filter((row) => !!row.master_products)
          .map((row) => ({
            id: row.master_products!.id,
            name: row.master_products!.product_name,
            category: row.master_products!.category,
            measurementUnit: row.master_products!.measurement_unit,
            vendorPrice: Number(row.vendor_price ?? 0),
            isAvailable: row.is_available,
          })),
      };
    } catch (error) {
      console.error("getCustomerCatalogByNeighborhood failed:", error);
      throw new Error("Failed to load marketplace products.");
    }
  });

export type MeasurementUnit = z.infer<typeof measurementUnitSchema>;
export type ProductCategory = z.infer<typeof productCategorySchema>;