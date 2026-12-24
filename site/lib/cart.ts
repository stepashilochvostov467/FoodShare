export type Cart = Record<string, number>;
export const cartKey = 'foodshare_cart';

export function readCart(): Cart {
  try {
    const value = JSON.parse(localStorage.getItem(cartKey) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, quantity]) =>
      /^\d+$/.test(id) && Number.isSafeInteger(quantity) && Number(quantity) > 0,
    ).map(([id, quantity]) => [id, Number(quantity)]));
  } catch {
    return {};
  }
}

export function saveCart(cart: Cart) {
  localStorage.setItem(cartKey, JSON.stringify(cart));
  window.dispatchEvent(new Event('foodshare-cart-change'));
}

export function cartCount(cart: Cart) {
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}
