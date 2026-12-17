// Auth validation schemas (shared shape for screens and future web target).
import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "auth.error.required")
  .email("auth.error.invalidEmail")
  .max(254);

export const passwordSchema = z
  .string()
  .min(12, "auth.error.passwordLength")
  .max(72, "auth.error.passwordLength")
  .regex(/[a-z]/, "auth.error.passwordStrength")
  .regex(/[A-Z]/, "auth.error.passwordStrength")
  .regex(/[0-9]/, "auth.error.passwordStrength");

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "auth.error.required"),
});

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(1, "auth.error.required").max(80),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "auth.error.required"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "auth.error.passwordMatch",
    path: ["confirmPassword"],
  });

export const resetRequestSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "auth.error.required"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "auth.error.passwordMatch",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ResetRequestInput = z.infer<typeof resetRequestSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
