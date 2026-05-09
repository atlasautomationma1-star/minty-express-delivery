import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";

const getCustomerProfileInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
});

const createOtpRequestInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
});

const verifyOtpCodeInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
  otpCode: z.string().trim().regex(/^[0-9]{4}$/),
});

const upsertCustomerNeighborhoodInputSchema = z.object({
  phoneNumber: z.string().trim().regex(/^\+212[0-9]{9}$/),
  neighborhoodId: z.string().uuid(),
});

type CustomerRow = {
  id: string;
  phone_number: string;
  full_name: string | null;
  saved_instructions: string | null;
  neighborhood_id: string;
};

type OtpRequestRow = {
  id: string;
  otp_code: string;
};

export const createOtpRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => createOtpRequestInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const otpCode = String(Math.floor(1000 + Math.random() * 9000));

      const { error } = await (supabaseAdmin as any).from("otp_requests").insert({
        phone_number: data.phoneNumber,
        otp_code: otpCode,
      });

      if (error) {
        throw new Error(error.message);
      }

      return {
        phoneNumber: data.phoneNumber,
        otpCode,
      };
    } catch (error) {
      console.error("createOtpRequest failed:", error);
      throw new Error("Failed to generate OTP request.");
    }
  });

export const verifyOtpCode = createServerFn({ method: "POST" })
  .inputValidator((input) => verifyOtpCodeInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { data: otpRequest, error: fetchError } = await (supabaseAdmin as any)
        .from("otp_requests")
        .select("id, otp_code")
        .eq("phone_number", data.phoneNumber)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      if (!otpRequest) {
        return { verified: false as const };
      }

      const latestOtp = otpRequest as OtpRequestRow;
      if (latestOtp.otp_code !== data.otpCode) {
        return { verified: false as const };
      }

      const { error: deleteError } = await (supabaseAdmin as any)
        .from("otp_requests")
        .delete()
        .eq("id", latestOtp.id);

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      return { verified: true as const };
    } catch (error) {
      console.error("verifyOtpCode failed:", error);
      throw new Error("Failed to verify OTP code.");
    }
  });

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

export const upsertCustomerNeighborhood = createServerFn({ method: "POST" })
  .inputValidator((input) => upsertCustomerNeighborhoodInputSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { error } = await (supabaseAdmin as any).from("customers").upsert(
        {
          phone_number: data.phoneNumber,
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
      console.error("upsertCustomerNeighborhood failed:", error);
      throw new Error("Failed to sync customer location.");
    }
  });
