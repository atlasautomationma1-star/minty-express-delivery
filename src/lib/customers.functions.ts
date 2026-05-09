import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const getCustomerProfileInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
});

type CustomerRow = {
  id: string;
  phone_number: string;
  full_name: string | null;
  saved_instructions: string | null;
  neighborhood_id: string;
};

export const getCustomerProfileByPhone = createServerFn({ method: "POST" })
  .inputValidator((input) => getCustomerProfileInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: customer, error } = await (supabaseAdmin as any)
        .from("customers")
        .select("id, phone_number, full_name, saved_instructions, neighborhood_id")
        .eq("phone_number", data.phoneNumber)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      if (!customer) {
        return null;
      }

      const row = customer as CustomerRow;
      return {
        id: row.id,
        phoneNumber: row.phone_number,
        fullName: row.full_name,
        savedInstructions: row.saved_instructions,
        neighborhoodId: row.neighborhood_id,
      };
    } catch (error) {
      console.error("getCustomerProfileByPhone failed:", error);
      throw new Error("Failed to load customer profile.");
    }
  });
