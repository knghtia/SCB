import { z } from 'zod';

export const ProfileUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  address: z.string().min(1).max(200).optional(),
  phone: z.string().min(3).max(30).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  notifications: z.boolean().optional(),
});

export const HistoryEntrySchema = z.object({
  action: z.string().min(1).max(200),
});

export const ParcelCreateSchema = z.object({
  courierId: z.string().nullable().optional(),
  createdAt: z.union([z.string(), z.number(), z.date()]).nullable().optional(),
  deliveredAt: z.union([z.string(), z.number(), z.date()]).nullable().optional(),
  deliveryAddress: z.string().nullable().optional(),
  qrKeyId: z.string().nullable().optional(),
  recipientId: z.string().nullable().optional(),
  retrievedAt: z.union([z.string(), z.number(), z.date()]).nullable().optional(),
  status: z.string().nullable().optional(),
  areaId: z.union([z.string(), z.number()]).nullable().optional(),
  serialNumber: z.union([z.string(), z.number()]).nullable().optional(),
});
