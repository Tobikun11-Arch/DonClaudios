'use client';

import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {
  getCategoryByName,
  isCateringCategory,
  stockUnitLabel
} from '@/lib/categories/categoryUtils';
import {type Category} from '@/lib/types/category';
import {type IngredientItem} from '@/lib/types/ingredient';
import {
  type ProductAllergen,
  type ProductIngredient
} from '@/lib/types/product';
import {cn} from '@/lib/utils';
import {sanitizeDecimal, sanitizeInteger} from '@/lib/validation/numeric';
import {useDefaultPrepMinutes} from '@/lib/hooks/useDefaultPrepMinutes';
import {Minus, Plus, Upload, X} from 'lucide-react';
import Image from 'next/image';
import {type DragEvent, type FormEvent} from 'react';
import {type ProductFormState} from '@/lib/types/products';
import {SERVING_UNIT_LABELS, SERVING_UNITS, type Product} from '@/lib/types/product';
import {
  isPreOrderCategory,
  PRE_ORDER_CATEGORIES,
  todayInStoreTimezone
} from '@/lib/preOrder/preOrder';
import {AllergenChecklist} from './AllergenChecklist';
import {IngredientChipsInput} from './IngredientChipsInput';
import {enterNavigation} from '@/shared/utils/enterNavigation';
import {Modal} from './Modal';
import {MoneyInput} from '@/shared/components/MoneyInput';

interface Props {
  open: boolean;
  mode: 'create' | 'edit';
  form: ProductFormState;
  formError: string | null;
  previewUrl: string | null;
  isDragging: boolean;
  submitStatus: 'idle' | 'uploading' | 'submitting';
  isPending: boolean;
  categories: Category[];
  categoriesLoading?: boolean;
  /** Products a Bundle Deal may include. */
  bundleChoices: Product[];
  ingredientLibrary: IngredientItem[];
  ingredientLibraryLoading: boolean;
  onAddIngredientToLibrary?: (name: string) => Promise<IngredientItem | null>;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  onFormChange: (
    field: keyof ProductFormState,
    value:
      | string
      | boolean
      | ProductIngredient[]
      | ProductAllergen[]
      | Array<{productId: string; qty: number}>
  ) => void;
  /** Routed through the hook so picking a non-eligible category clears pre-order. */
  onCategoryChange: (category: string) => void;
  /** Same reason: turning pre-order off clears the limit, date and batches. */
  onPreOrderChange: (value: 'yes' | 'no') => void;
  /** How many batch windows the owner wants (1–4). */
  onBatchCountChange: (count: number) => void;
  /** Edit one field of one batch window. */
  onBatchChange: (
    index: number,
    field: 'startTime' | 'endTime' | 'stock',
    value: string
  ) => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDrop: (e: DragEvent<HTMLButtonElement>) => void;
  onDragEnter: () => void;
  onDragLeave: () => void;
}

export function ProductFormModal({
  open,
  mode,
  form,
  formError,
  previewUrl,
  isDragging,
  submitStatus,
  isPending,
  categories,
  categoriesLoading = false,
  bundleChoices,
  ingredientLibrary,
  ingredientLibraryLoading,
  onAddIngredientToLibrary,
  onClose,
  onSubmit,
  onFormChange,
  onCategoryChange,
  onPreOrderChange,
  onBatchCountChange,
  onBatchChange,
  onFileChange,
  onDrop,
  onDragEnter,
  onDragLeave
}: Props) {
  const isDisabled = submitStatus !== 'idle' || isPending;
  const defaultPrepMinutes = useDefaultPrepMinutes();
  const selectedCategory = getCategoryByName(categories, form.category);
  const legacyCategory =
    form.category && !selectedCategory ? form.category : null;
  const bulk = isCateringCategory(categories, form.category);
  // A Bundle Deal: its stock, ingredients and allergens come from its items.
  const promoBundle = form.category.toLowerCase() === 'promo' && form.promoType === 'bundle';
  const choiceById = new Map(bundleChoices.map(p => [p._id, p]));
  const bundleTotal = form.bundleItems.reduce(
    (sum, i) => sum + (choiceById.get(i.productId)?.price ?? 0) * i.qty,
    0
  );
  const bundlePrice = Number(form.price);
  const hasBundlePrice = form.price.trim().length > 0 && Number.isFinite(bundlePrice);
  const bundleSavings = bundleTotal - bundlePrice;
  const peso = (n: number) => `\u20b1${n.toLocaleString('en-PH', {maximumFractionDigits: 2})}`;
  const setBundleItems = (next: Array<{productId: string; qty: number}>) => onFormChange('bundleItems', next);
  const addBundleItem = (productId: string) => {
    if (!productId) return;
    const existing = form.bundleItems.find(i => i.productId === productId);
    setBundleItems(
      existing
        ? form.bundleItems.map(i => (i.productId === productId ? {...i, qty: Math.min(99, i.qty + 1)} : i))
        : [...form.bundleItems, {productId, qty: 1}]
    );
  };
  const setBundleQty = (productId: string, qty: number) =>
    setBundleItems(form.bundleItems.map(i => (i.productId === productId ? {...i, qty: Math.min(99, Math.max(1, qty))} : i)));
  const removeBundleItem = (productId: string) =>
    setBundleItems(form.bundleItems.filter(i => i.productId !== productId));
  const canPreOrder = isPreOrderCategory(form.category);
  const preOrderOn = canPreOrder && form.isPreOrder === 'yes';
  const minDeadline = todayInStoreTimezone();

  const batchCount = Number(form.preOrderBatchCount) || 1;
  const batchRows = form.preOrderBatches.slice(0, batchCount);
  const batchStockTotal = batchRows.reduce(
    (sum, row) => sum + (Number(row.stock) || 0),
    0
  );

  return (
    <Modal
      open={open}
      title={mode === 'create' ? 'Add Product' : 'Edit Product'}
      onClose={onClose}
    >
      <form onSubmit={onSubmit} onKeyDown={enterNavigation} className="space-y-4">
        <input
          id="productImage"
          type="file"
          accept="image/*"
          onChange={onFileChange}
          className="hidden"
          disabled={isDisabled}
        />

        <div className="w-full flex justify-center items-center">
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('productImage');
              if (el instanceof HTMLInputElement) el.click();
            }}
            onDragOver={e => e.preventDefault()}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            disabled={isDisabled}
            className={cn(
              'relative mt-1 w-full rounded-2xl border-2 border-dashed transition-colors overflow-hidden bg-white dark:bg-gray-900',
              'aspect-[16/9]',
              isDragging
                ? 'border-[#2d4a35] dark:border-[#7ed4a0]/60 bg-[#e9f5ee] dark:bg-[#7ed4a0]/10'
                : 'border-[#c9e7d4] dark:border-[#7ed4a0]/30 hover:border-[#2d4a35] dark:hover:border-[#7ed4a0]/60'
            )}
          >
            {previewUrl ? (
              <>
                <Image
                  src={previewUrl}
                  alt="Product image preview"
                  fill
                  className="object-cover object-center"
                  unoptimized
                  sizes="512px"
                />
                <div className="absolute inset-x-0 bottom-0 bg-black/45 text-white text-xs px-3 py-2 z-10">
                  Click to replace or drag and drop
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#2d4a35] dark:text-[#7ed4a0]">
                <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-2xl bg-[#e9f5ee] dark:bg-[#7ed4a0]/10 flex items-center justify-center">
                  <Upload className="h-5 w-5 sm:h-7 sm:w-7" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-extrabold">Upload product image</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Click to choose or drag and drop here
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Image will be auto-cropped to 16:9
                  </p>
                </div>
              </div>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              required
              value={form.name}
              onChange={e => onFormChange('name', e.target.value)}
              placeholder="e.g. Lechon Belly 1kg"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="category">Category</Label>
            <select
              id="category"
              required
              value={form.category}
              onChange={e => onCategoryChange(e.target.value)}
              disabled={isDisabled || categoriesLoading}
              className={cn(
                'h-9 w-full min-w-0 rounded-md border border-input bg-transparent dark:bg-gray-900 px-2.5 text-base shadow-xs outline-none transition-[color,box-shadow]',
                'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
                'disabled:cursor-not-allowed disabled:opacity-50 md:text-sm'
              )}
            >
              {categoriesLoading ? (
                <option value="">Loading categories...</option>
              ) : (
                <>
                  <option value="">
                    {legacyCategory ? 'Choose a category' : 'Select a category'}
                  </option>
                  {legacyCategory && (
                    <option value={form.category} disabled>
                      {form.category} (not in your list — pick one below)
                    </option>
                  )}
                  {categories.map(c => (
                    <option key={c._id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </>
              )}
            </select>
            {!categoriesLoading && selectedCategory && (
              <p className="text-xs text-gray-500 dark:text-gray-400 hidden" />
            )}
            {legacyCategory && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                &quot;{legacyCategory}&quot; is not in your category list. Pick
                a category above to keep this product working.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="price">Price</Label>
            <MoneyInput
              id="price"
              required
              value={form.price}
              onValueChange={n => onFormChange('price', n == null ? '' : String(n))}
              placeholder="e.g. 4,500.00"
            />
          </div>
          {promoBundle ? (
            <div className="space-y-1.5">
              <Label>Stock</Label>
              <p className="rounded-md border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
                Comes from the included items. Customers can order as many as
                their stock can make.
              </p>
            </div>
          ) : (
          <div className="space-y-1.5">
            <Label htmlFor="stock">Stock</Label>
            <div className="relative">
              <Input
                id="stock"
                inputMode="numeric"
                value={preOrderOn ? String(batchStockTotal) : form.stock}
                onChange={e => onFormChange('stock', sanitizeInteger(e.target.value))}
                readOnly={preOrderOn}
                placeholder="0"
                className="pr-16"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                {selectedCategory
                  ? stockUnitLabel(selectedCategory.stockUnit)
                  : legacyCategory
                    ? 'unit?'
                    : categoriesLoading
                      ? '...'
                      : 'unit'}
              </span>
            </div>
            <p
              className={
                preOrderOn ? 'text-xs text-gray-500 dark:text-gray-400' : 'text-xs text-gray-500 dark:text-gray-400 hidden'
              }
            >
              {preOrderOn ? 'Totals the batch windows below automatically.' : ''}
            </p>
          </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="minNoticeHours">Minimum notice</Label>
          <div className="relative">
            <Input
              id="minNoticeHours"
              inputMode="numeric"
              value={form.minNoticeHours}
              onChange={e => onFormChange('minNoticeHours', sanitizeInteger(e.target.value).slice(0, 2))}
              placeholder="Category default"
              className="pr-16"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
              hours
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            How much notice customers must give to order this (e.g. lechon). Orders that
            include it cannot be ASAP. Leave blank to use the category&apos;s notice
            (Settings &gt; Menu Categories / Ordering Rules).
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prepTimeMinutes">Prep time</Label>
          <div className="relative">
            <Input
              id="prepTimeMinutes"
              inputMode="numeric"
              value={form.prepTimeMinutes}
              onChange={e => onFormChange('prepTimeMinutes', sanitizeInteger(e.target.value))}
              placeholder={String(defaultPrepMinutes)}
              className="pr-14"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
              min
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            How long the kitchen takes to make this. An order is estimated by
            its slowest item, and cashiers get alerted if it runs past that.
            {form.prepTimeMinutes.trim() === '' && (
              <>
                {' '}
                Leave blank to use the store default of {
                  defaultPrepMinutes
                }{' '}
                min.
              </>
            )}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="description">Description</Label>
          <Input
            id="description"
            value={form.description}
            onChange={e => onFormChange('description', e.target.value)}
            placeholder="Short description"
          />
        </div>

        {/* A Bundle Deal shows its item count instead of a serving size. */}
        {promoBundle ? null : (
        <div className="space-y-1.5">
          <Label htmlFor="servingQty">
            Serving size <span className="font-normal text-gray-400">(optional)</span>
          </Label>
          <div className="flex gap-2">
            <Input
              id="servingQty"
              inputMode="decimal"
              value={form.servingQty}
              onChange={e => onFormChange('servingQty', sanitizeDecimal(e.target.value))}
              placeholder="e.g. 6"
              className="w-28"
            />
            <select
              id="servingUnit"
              aria-label="Serving unit"
              value={form.servingUnit}
              onChange={e => onFormChange('servingUnit', e.target.value)}
              className="h-9 flex-1 rounded-md border border-input bg-transparent px-2.5 py-1 text-base shadow-xs outline-none md:text-sm dark:bg-gray-900"
            >
              <option value="">No unit</option>
              {SERVING_UNITS.map(unit => (
                <option key={unit} value={unit}>
                  {SERVING_UNIT_LABELS[unit]}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            What one order includes, shown on the menu card (e.g. 6 pieces,
            good for 4 pax). It does not change stock.
          </p>
        </div>
        )}

        {/* Holiday Pre-orders: the product is sold only on dated pre-orders. */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-800/40 p-4">
          <input
            type="checkbox"
            checked={form.preOrderOnly}
            onChange={e => onFormChange('preOrderOnly', e.target.checked)}
            disabled={isDisabled}
            className="mt-0.5 h-4 w-4 accent-[#4a7c59]"
          />
          <span>
            <span className="block text-sm font-semibold text-gray-900 dark:text-gray-100">
              Pre-order only
            </span>
            <span className="block text-xs text-gray-600 dark:text-gray-300">
              Hidden from the menu, the counter and inventory. Customers order it
              through Holiday Pre-orders, where you set the sizes, prices and limits
              per date.
            </span>
          </span>
        </label>

        {/* Old same-day pre-order windows: kept only for products that still
            use them, so the owner can switch them off. */}
        {canPreOrder && form.isPreOrder === 'yes' && !form.preOrderOnly && (
          <div className="space-y-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="isPreOrder">Pre-order</Label>
              <select
                id="isPreOrder"
                value={form.isPreOrder}
                onChange={e =>
                  onPreOrderChange(e.target.value as 'yes' | 'no')
                }
                disabled={isDisabled}
                className={cn(
                  'h-9 w-full min-w-0 rounded-md border border-input bg-white dark:bg-gray-900 px-2.5 text-base shadow-xs outline-none transition-[color,box-shadow]',
                  'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
                  'disabled:cursor-not-allowed disabled:opacity-50 md:text-sm'
                )}
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Pre-order items are only visible to signed-in customers, and
                customers can only order them while a batch window is open.
              </p>
            </div>

            {preOrderOn && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="preOrderPurchaseLimit">
                      Purchase limit per batch
                    </Label>
                    <div className="relative">
                      <Input
                        id="preOrderPurchaseLimit"
                        type="number"
                        inputMode="numeric"
                        step={1}
                        min={1}
                        required
                        value={form.preOrderPurchaseLimit}
                        onChange={e =>
                          onFormChange('preOrderPurchaseLimit', sanitizeInteger(e.target.value))
                        }
                        placeholder="e.g. 2"
                        className="pr-16"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                        max
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      The most one customer can order of this item per batch
                      window.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="preOrderDeadline">Pre-order date</Label>
                    <Input
                      id="preOrderDeadline"
                      type="date"
                      required
                      min={minDeadline}
                      value={form.preOrderDeadline}
                      onChange={e =>
                        onFormChange('preOrderDeadline', e.target.value)
                      }
                    />
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      The day customers can pre-order. Every batch window below
                      runs on this date.
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="preOrderBatchCount">Batches</Label>
                  <select
                    id="preOrderBatchCount"
                    value={form.preOrderBatchCount}
                    onChange={e =>
                      onBatchCountChange(Number(e.target.value))
                    }
                    disabled={isDisabled}
                    className={cn(
                      'h-9 w-full min-w-0 rounded-md border border-input bg-white dark:bg-gray-900 px-2.5 text-base shadow-xs outline-none transition-[color,box-shadow]',
                      'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
                      'disabled:cursor-not-allowed disabled:opacity-50 md:text-sm'
                    )}
                  >
                    {[1, 2, 3, 4].map(n => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'batch' : 'batches'}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    Stock is split across the windows, and customers can only
                    add to cart while one of them is running.
                  </p>
                </div>

                <div className="space-y-2">
                  {batchRows.map((row, index) => (
                    <div
                      key={index}
                      className="rounded-lg border border-purple-200 dark:border-purple-500/30 bg-white dark:bg-gray-900 p-3"
                    >
                      <p className="text-xs font-bold text-purple-800 dark:text-purple-200 mb-2">
                        Batch {index + 1}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`batchStart-${index}`}
                            className="text-xs text-gray-600 dark:text-gray-300"
                          >
                            Starts
                          </Label>
                          <Input
                            id={`batchStart-${index}`}
                            type="time"
                            required
                            value={row.startTime}
                            onChange={e =>
                              onBatchChange(index, 'startTime', e.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`batchEnd-${index}`}
                            className="text-xs text-gray-600 dark:text-gray-300"
                          >
                            Ends
                          </Label>
                          <Input
                            id={`batchEnd-${index}`}
                            type="time"
                            required
                            value={row.endTime}
                            onChange={e =>
                              onBatchChange(index, 'endTime', e.target.value)
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor={`batchStock-${index}`}
                            className="text-xs text-gray-600 dark:text-gray-300"
                          >
                            Stock
                          </Label>
                          <Input
                            id={`batchStock-${index}`}
                            type="number"
                            inputMode="numeric"
                            step={1}
                            min={1}
                            required
                            value={row.stock}
                            onChange={e =>
                              onBatchChange(index, 'stock', sanitizeInteger(e.target.value))
                            }
                            placeholder="e.g. 30"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Remind the owner why pre-order is unavailable here, instead of
            silently hiding it. */}
        {mode === 'create' &&
          form.category.trim() &&
          !canPreOrder &&
          form.category.toLowerCase() !== 'promo' && (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Pre-order is available for:{' '}
              {PRE_ORDER_CATEGORIES.join(', ')}.
            </p>
          )}

        {/* Promo-specific fields - shown when category is 'promo' */}
        {form.category.toLowerCase() === 'promo' && (
          <>
            <div className="rounded-xl border border-[#2d4a35]/20 dark:border-[#7ed4a0]/30 bg-[#e9f5ee]/50 dark:bg-[#7ed4a0]/10 p-4">
              <p className="text-sm font-semibold text-[#2d4a35] dark:text-[#7ed4a0] mb-3">
                Promo Settings
              </p>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="promoType">Promo Type</Label>
                  <select
                    id="promoType"
                    value={form.promoType}
                    onChange={e =>
                      onFormChange(
                        'promoType',
                        e.target.value as
                          | 'percentage'
                          | 'fixed_amount'
                          | 'bundle'
                      )
                    }
                    disabled={isDisabled}
                    className="h-9 w-full rounded-md border border-input bg-transparent dark:bg-gray-900 px-2.5 py-1 text-base shadow-xs outline-none disabled:opacity-50 md:text-sm"
                  >
                    <option value="percentage">Percentage Discount</option>
                    <option value="fixed_amount">Fixed Amount Discount</option>
                    <option value="bundle">Bundle Deal</option>
                  </select>
                </div>

                {promoBundle && (
                  <div className="space-y-2">
                    <Label htmlFor="bundleAdd">Included items</Label>
                    <select
                      id="bundleAdd"
                      value=""
                      onChange={e => addBundleItem(e.target.value)}
                      disabled={isDisabled}
                      data-enter="skip"
                      className="h-9 w-full rounded-md border border-input bg-transparent dark:bg-gray-900 px-2.5 py-1 text-base shadow-xs outline-none disabled:opacity-50 md:text-sm"
                    >
                      <option value="">+ Add an item to the bundle</option>
                      {bundleChoices.map(p => (
                        <option key={p._id} value={p._id}>
                          {`${p.name} (${p.category}) \u00b7 ${peso(p.price)}`}
                        </option>
                      ))}
                    </select>

                    {form.bundleItems.length === 0 ? (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Pick at least 2 items (or 2 of one item). Customers see
                        each one on the bundle&apos;s page.
                      </p>
                    ) : (
                      <div className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
                        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                          {form.bundleItems.map(i => {
                            const p = choiceById.get(i.productId);
                            return (
                              <li key={i.productId} className="flex items-center gap-2 px-2.5 py-2">
                                <span className="min-w-0 flex-1 truncate text-sm text-gray-800 dark:text-gray-100">
                                  {p?.name ?? 'Removed item'}
                                </span>
                                <div className="flex items-center gap-1" data-enter="skip">
                                  <button
                                    type="button"
                                    onClick={() => setBundleQty(i.productId, i.qty - 1)}
                                    disabled={isDisabled || i.qty <= 1}
                                    aria-label={`Fewer ${p?.name ?? 'items'}`}
                                    className="grid h-7 w-7 place-items-center rounded-full border border-gray-200 disabled:opacity-40 dark:border-gray-700"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="w-6 text-center text-sm font-semibold tabular-nums">{i.qty}</span>
                                  <button
                                    type="button"
                                    onClick={() => setBundleQty(i.productId, i.qty + 1)}
                                    disabled={isDisabled || i.qty >= 99}
                                    aria-label={`More ${p?.name ?? 'items'}`}
                                    className="grid h-7 w-7 place-items-center rounded-full border border-gray-200 disabled:opacity-40 dark:border-gray-700"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                                <span className="w-20 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
                                  {peso((p?.price ?? 0) * i.qty)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeBundleItem(i.productId)}
                                  disabled={isDisabled}
                                  aria-label={`Remove ${p?.name ?? 'item'}`}
                                  className="grid h-7 w-7 place-items-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                        <div className="space-y-1 border-t border-gray-100 bg-gray-50 px-2.5 py-2 text-sm dark:border-gray-700 dark:bg-gray-800/60">
                          <div className="flex justify-between text-gray-600 dark:text-gray-300">
                            <span>Items bought separately</span>
                            <span className="tabular-nums">{peso(bundleTotal)}</span>
                          </div>
                          <div className="flex justify-between text-gray-600 dark:text-gray-300">
                            <span>Bundle price (Price above)</span>
                            <span className="tabular-nums">{hasBundlePrice ? peso(bundlePrice) : '\u2014'}</span>
                          </div>
                          {hasBundlePrice && (
                            <div
                              className={cn(
                                'flex justify-between font-semibold',
                                bundleSavings > 0 ? 'text-[#2d4a35] dark:text-[#7ed4a0]' : 'text-[#c30010] dark:text-red-400'
                              )}
                            >
                              <span>{bundleSavings > 0 ? 'Customers save' : 'Not a deal: price must be lower'}</span>
                              {bundleSavings > 0 && (
                                <span className="tabular-nums">
                                  {peso(bundleSavings)} ({Math.round((bundleSavings / bundleTotal) * 100)}%)
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {form.promoType === 'percentage' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="discountRate">Discount Rate (%)</Label>
                    <Input
                      id="discountRate"
                      inputMode="decimal"
                      value={form.discountRate}
                      onChange={e =>
                        onFormChange('discountRate', sanitizeDecimal(e.target.value))
                      }
                      placeholder="e.g. 20"
                      disabled={isDisabled}
                    />
                  </div>
                )}

                {form.promoType === 'fixed_amount' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="discountAmount">Discount Amount (₱)</Label>
                    <MoneyInput
                      id="discountAmount"
                      value={form.discountAmount}
                      onValueChange={n => onFormChange('discountAmount', n == null ? '' : String(n))}
                      placeholder="e.g. 50.00"
                      disabled={isDisabled}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="promoStartDate">Start Date</Label>
                    <Input
                      id="promoStartDate"
                      type="date"
                      value={form.promoStartDate}
                      onChange={e =>
                        onFormChange('promoStartDate', e.target.value)
                      }
                      disabled={isDisabled}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="promoEndDate">End Date</Label>
                    <Input
                      id="promoEndDate"
                      type="date"
                      value={form.promoEndDate}
                      onChange={e =>
                        onFormChange('promoEndDate', e.target.value)
                      }
                      disabled={isDisabled}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    id="isPromoActive"
                    type="checkbox"
                    checked={form.isPromoActive}
                    onChange={e =>
                      onFormChange('isPromoActive', e.target.checked)
                    }
                    disabled={isDisabled}
                    className="h-4 w-4"
                  />
                  <Label htmlFor="isPromoActive">Active Promo</Label>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="promoPurchaseLimit">Limit per customer</Label>
                  <Input
                    id="promoPurchaseLimit"
                    type="number"
                    inputMode="numeric"
                    step={1}
                    min={1}
                    max={999}
                    value={form.promoPurchaseLimit}
                    onChange={e => onFormChange('promoPurchaseLimit', sanitizeInteger(e.target.value))}
                    placeholder="No limit"
                    disabled={isDisabled}
                  />
                  <p className="text-xs text-gray-600 dark:text-gray-300">
                    How many one customer can buy while this promo runs. Leave blank for no limit.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}

        {bulk || promoBundle ? null : (
          <>
            <div className="space-y-1.5">
              <Label>Ingredients</Label>
              <IngredientChipsInput
                ingredients={form.ingredients}
                onChange={value => onFormChange('ingredients', value)}
                library={ingredientLibrary}
                isLibraryLoading={ingredientLibraryLoading}
                onAddToLibrary={onAddIngredientToLibrary}
                disabled={isDisabled}
              />
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Search the ingredient library and select to add. At least 1 is
                required. Not in the library? Type it and choose &quot;Add as
                new ingredient&quot;.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label>Allergens</Label>
              <AllergenChecklist
                value={form.allergens}
                onChange={value => onFormChange('allergens', value)}
                disabled={isDisabled}
              />
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Optional. Leave empty for &quot;No known allergens&quot;.
              </p>
            </div>
          </>
        )}

        {formError && (
          <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/30 rounded-xl px-4 py-3">
            {formError}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isDisabled}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="bg-[#2d4a35] hover:bg-[#24402c] dark:text-white"
            disabled={isDisabled}
          >
            {submitStatus === 'uploading'
              ? 'Uploading...'
              : submitStatus === 'submitting'
                ? 'Uploading...'
                : mode === 'create'
                  ? 'Save Product'
                  : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
