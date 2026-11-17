import { z } from 'zod';
export const loginSchema = z.object({ email: z.string().email().max(200).transform(s => s.toLowerCase()), password: z.string().min(1).max(128), role: z.enum(['CLIENT','STAFF']) });
export const registerSchema = loginSchema.omit({role:true}).extend({ name: z.string().trim().min(2).max(100), password: z.string().min(12).max(128) });
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s, 'Invalid date');
export const identitySchema = z.object({ legalName: z.string().trim().min(2).max(100), dob: dateOnly, address: z.string().trim().min(8).max(300), documentType: z.enum(['Driver license','State photo ID','Passport']), expires: dateOnly });
export type IdentityDetails = z.infer<typeof identitySchema>;
export function adultOn(dob: string, date: Date = new Date()) {
  const birth = new Date(`${dob}T00:00:00Z`);
  const cutoff = new Date(Date.UTC(date.getUTCFullYear() - 18, date.getUTCMonth(), date.getUTCDate()));
  return birth <= cutoff && birth.getUTCFullYear() >= 1900;
}
export const waiverVersion = 'studio-review-required-v1';
export const waiverText = 'I understand that tattooing is permanent and carries risks including infection and allergic reaction. I have discussed health considerations with the artist and will review my design and follow aftercare instructions. This sample wording requires studio approval before live use.';
export const intakeSchema = z.object({ phone: z.string().trim().min(7).max(25), health: z.string().trim().max(3000), signature: z.string().trim().min(2).max(100), consent: z.literal(true) });
const vector = z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]);
export const bookingSchema = z.object({ artistId: z.string().min(1), startsAt: z.string().datetime(), service: z.string().trim().min(2).max(100), idea: z.string().trim().min(5).max(2000), bodyRegion: z.string().min(2).max(80), sizeInches: z.number().min(1).max(10), placement3D: z.object({region:z.string().max(80),point:vector,normal:vector}).optional() });
export const reviewDecisionSchema = z.object({ status:z.enum(['APPROVED','CHANGES_NEEDED']), note:z.string().trim().max(500), originalSeen:z.boolean(), nameMatches:z.boolean(), ageChecked:z.boolean() });
export const appointmentDecisionSchema = z.object({status:z.enum(['CONFIRMED','DECLINED','CANCELLED']),quoteCents:z.number().int().min(0).max(10000000).optional()});
export const messageSchema = z.object({text:z.string().trim().min(1).max(3000)});
export const serviceSchema = z.object({ originalIdRechecked:z.literal(true), soberAttestation:z.literal(true), aftercareGiven:z.literal(true), clientSignature:z.string().trim().min(2).max(100), design:z.string().trim().min(3).max(2000) });
