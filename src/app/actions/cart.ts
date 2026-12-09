'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { readCart, writeCart, clearCart, defaultDates } from '@/lib/domain/cart';
import { isValidDateString, rentalDays } from '@/lib/dates';

export async function addToCart(formData: FormData) {
  const productId = String(formData.get('productId') ?? '');
  const quantity = Math.floor(Number(formData.get('quantity') ?? 1));
  const redirectTo = String(formData.get('redirectTo') ?? '/cart');

  if (!productId || !Number.isFinite(quantity) || quantity <= 0) return;

  const cart = await readCart();
  const existing = cart.lines.find((l) => l.productId === productId);
  if (existing) existing.quantity += quantity;
  else cart.lines.push({ productId, quantity });

  if (!cart.collectionDate || !cart.returnDate) {
    const dates = defaultDates();
    cart.collectionDate = dates.collectionDate;
    cart.returnDate = dates.returnDate;
  }

  await writeCart(cart);
  revalidatePath('/cart');
  redirect(redirectTo);
}

export async function updateCartLine(formData: FormData) {
  const productId = String(formData.get('productId') ?? '');
  const quantity = Math.floor(Number(formData.get('quantity') ?? 0));
  const cart = await readCart();

  if (quantity <= 0) {
    cart.lines = cart.lines.filter((l) => l.productId !== productId);
  } else {
    const line = cart.lines.find((l) => l.productId === productId);
    if (line) line.quantity = quantity;
  }

  await writeCart(cart);
  revalidatePath('/cart');
}

export async function removeCartLine(formData: FormData) {
  const productId = String(formData.get('productId') ?? '');
  const cart = await readCart();
  cart.lines = cart.lines.filter((l) => l.productId !== productId);
  await writeCart(cart);
  revalidatePath('/cart');
}

export async function emptyCart() {
  await clearCart();
  revalidatePath('/cart');
}

export async function setRentalDates(formData: FormData) {
  const collectionDate = String(formData.get('collectionDate') ?? '');
  const returnDate = String(formData.get('returnDate') ?? '');
  const redirectTo = String(formData.get('redirectTo') ?? '');

  if (!isValidDateString(collectionDate) || !isValidDateString(returnDate)) return;
  if (rentalDays(collectionDate, returnDate) < 1) return;

  const cart = await readCart();
  cart.collectionDate = collectionDate;
  cart.returnDate = returnDate;
  await writeCart(cart);

  revalidatePath('/cart');
  revalidatePath('/products');
  if (redirectTo) redirect(redirectTo);
}
