import { z } from 'zod';
import { isValidDateKey } from '@/utils/date';
import { parseDecimalInput } from '@/utils/number';

export const decimalQuantitySchema = z
  .union([z.number(), z.string()])
  .transform((val, ctx) => {
    const parsed = typeof val === 'number' ? val : parseDecimalInput(val);
    if (parsed === null || !Number.isFinite(parsed)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số lượng phải là số hợp lệ',
      });
      return z.NEVER;
    }
    if (parsed <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số lượng phải lớn hơn 0',
      });
      return z.NEVER;
    }
    if (parsed > 1_000_000_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số lượng vượt quá giới hạn cho phép',
      });
      return z.NEVER;
    }
    return parsed;
  });

export const dateKeySchema = z
  .string()
  .trim()
  .refine((val) => isValidDateKey(val), {
    message: 'Ngày không hợp lệ (định dạng YYYY-MM-DD)',
  });

export const ingredientFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Tên nguyên liệu không được để trống')
    .max(120, 'Tên nguyên liệu tối đa 120 ký tự'),
  unit: z
    .string()
    .trim()
    .min(1, 'Đơn vị không được để trống')
    .max(24, 'Đơn vị tối đa 24 ký tự')
    .default('Kg'),
});

export type IngredientFormInput = z.input<typeof ingredientFormSchema>;
export type IngredientFormValues = z.output<typeof ingredientFormSchema>;

export const proposalItemFormSchema = z.object({
  id: z.string().optional(),
  ingredientId: z.string().min(1, 'Vui lòng chọn nguyên liệu'),
  ingredientNameSnapshot: z.string().min(1, 'Thiếu tên nguyên liệu'),
  unitSnapshot: z.string().min(1).default('Kg'),
  proposedQuantity: decimalQuantitySchema,
  notes: z.string().trim().max(300, 'Ghi chú dòng tối đa 300 ký tự').default(''),
});

export const proposalFormSchema = z
  .object({
    code: z.string().trim().min(1, 'Mã phiếu không được trống').max(40),
    title: z
      .string()
      .trim()
      .min(1, 'Tên phiếu không được để trống')
      .max(200, 'Tên phiếu tối đa 200 ký tự'),
    startDate: dateKeySchema,
    endDate: dateKeySchema,
    notes: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').default(''),
    items: z
      .array(proposalItemFormSchema)
      .min(1, 'Phiếu đề xuất phải có ít nhất 1 nguyên liệu'),
  })
  .superRefine((data, ctx) => {
    if (data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Ngày kết thúc kỳ phải lớn hơn hoặc bằng ngày bắt đầu kỳ',
      });
    }
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.ingredientId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items', index, 'ingredientId'],
          message: `Nguyên liệu "${item.ingredientNameSnapshot}" bị trùng trong phiếu`,
        });
      }
      seen.add(item.ingredientId);
    });
  });

export type ProposalFormInput = z.input<typeof proposalFormSchema>;
export type ProposalFormValues = z.output<typeof proposalFormSchema>;

export const receiptFormSchema = z.object({
  receiptDate: dateKeySchema,
  ingredientId: z.string().min(1, 'Vui lòng chọn nguyên liệu'),
  quantity: decimalQuantitySchema,
  notes: z.string().trim().max(300, 'Ghi chú tối đa 300 ký tự').default(''),
});

export type ReceiptFormInput = z.input<typeof receiptFormSchema>;
export type ReceiptFormValues = z.output<typeof receiptFormSchema>;
