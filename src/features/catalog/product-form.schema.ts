import { z } from 'zod'

const optionalUuid = z.string().refine((value) => !value || z.uuid().safeParse(value).success, 'Categoria inválida')
// Prices are edited in cents (MoneyInput). The API stores up to 10 integer digits.
const cents = z.number().int().min(0, 'O valor não pode ser negativo').max(999_999_999_999, 'Valor muito alto')

export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do produto').max(160, 'Use no máximo 160 caracteres'),
  categoryId: optionalUuid,
  type: z.enum(['STANDARD', 'COMBO']),
  description: z.string().trim().max(1000, 'Use no máximo 1000 caracteres'),
  sku: z.string().trim().max(80, 'Use no máximo 80 caracteres'),
  barcode: z.string().trim().max(80, 'Use no máximo 80 caracteres'),
  basePrice: cents.nullable().refine((value): boolean => value !== null, 'Informe o valor'),
  costPrice: cents.nullable(),
  active: z.boolean(),
  trackInventory: z.boolean(),
})

export type ProductForm = z.infer<typeof productFormSchema>
