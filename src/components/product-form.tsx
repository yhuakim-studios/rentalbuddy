'use client';

import { ActionForm, SubmitButton, type FormState } from '@/components/action-form';
import { koboToNaira } from '@/lib/money';
import type { Category, Product } from '@/lib/domain/types';

export function ProductForm({
  action,
  categories,
  product,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  categories: Category[];
  product?: Product;
}) {
  return (
    <ActionForm action={action} className="space-y-4">
      {product && <input type="hidden" name="id" value={product.id} />}

      <div>
        <label className="label" htmlFor="name">Product name</label>
        <input id="name" name="name" className="field" defaultValue={product?.name} required />
      </div>

      <div>
        <label className="label" htmlFor="categoryId">Category</label>
        <select
          id="categoryId"
          name="categoryId"
          className="field"
          defaultValue={product?.category_id ?? ''}
        >
          <option value="">Uncategorised</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor="description">Description</label>
        <textarea
          id="description"
          name="description"
          className="field"
          rows={4}
          defaultValue={product?.description ?? ''}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="dailyPrice">Daily price (₦)</label>
          <input
            id="dailyPrice"
            name="dailyPrice"
            type="number"
            min={0}
            step="1"
            className="field"
            defaultValue={product ? koboToNaira(product.daily_price_kobo) : ''}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="totalQuantity">Units owned</label>
          <input
            id="totalQuantity"
            name="totalQuantity"
            type="number"
            min={0}
            className="field"
            defaultValue={product?.total_quantity ?? 0}
            required
          />
          {product && <p className="hint mt-1">Use the stock ledger below for corrections.</p>}
        </div>
        <div>
          <label className="label" htmlFor="minRentalDays">Minimum days</label>
          <input
            id="minRentalDays"
            name="minRentalDays"
            type="number"
            min={1}
            className="field"
            defaultValue={product?.min_rental_days ?? 1}
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isAvailable"
          defaultChecked={product ? product.is_available : true}
        />
        Available for customers to book
      </label>

      <SubmitButton>{product ? 'Save changes' : 'Create product'}</SubmitButton>
    </ActionForm>
  );
}
