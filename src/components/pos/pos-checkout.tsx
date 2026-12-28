"use client";

import { useMemo, useState } from "react";
import { putPendingOperation } from "@/lib/offline/indexeddb";
import { formatPKR } from "@/lib/formatting/currency";
import SubmitButton from "@/components/ui/submit-button";

type ProductUnit = {
  id: string;
  product_id: string;
  name: string;
  code: string;
  conversion_factor: string;
};

type Product = {
  id: string;
  name: string;
  sku: string;
  selling_price: string;
};

export default function PosCheckout({
  products,
  units,
  branchId,
  terminalId,
  shiftId,
  businessId,
  postSale,
}: {
  products: Product[];
  units: ProductUnit[];
  branchId: string;
  terminalId: string | null;
  shiftId: string | null;
  businessId: string;
  postSale: (formData: FormData) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, { quantity: number; unitId: string }>>({});
  const [cashPaid, setCashPaid] = useState("");
  const [queuedMessage, setQueuedMessage] = useState(false);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return products;
    return products.filter((product) =>
      product.name.toLowerCase().includes(normalized)
      || product.sku.toLowerCase().includes(normalized),
    );
  }, [products, query]);

  const cartLines = Object.entries(cart).map(([productId, line]) => {
    const product = products.find((item) => item.id === productId);
    return { productId, product, ...line };
  }).filter((line) => line.product);

  const total = cartLines.reduce((sum, line) => {
    const product = line.product;
    return sum + line.quantity * Number(product?.selling_price ?? "0");
  }, 0);
  const paid = Number(cashPaid) || 0;
  const change = Math.max(paid - total, 0);

  function addProduct(productId: string) {
    const unit = units.find((item) => item.product_id === productId);
    setCart((current) => ({
      ...current,
      [productId]: {
        quantity: (current[productId]?.quantity ?? 0) + 1,
        unitId: current[productId]?.unitId ?? unit?.id ?? "",
      },
    }));
  }

  function changeQuantity(productId: string, delta: number) {
    setCart((current) => {
      const line = current[productId];
      if (!line) return current;
      const quantity = line.quantity + delta;
      if (quantity <= 0) {
        const next = { ...current };
        delete next[productId];
        return next;
      }
      return { ...current, [productId]: { ...line, quantity } };
    });
  }

  function removeProduct(productId: string) {
    setCart((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
  }

  async function submitSale(formData: FormData) {
    setQueuedMessage(false);
    const operationId = crypto.randomUUID();
    const items = cartLines.map((line) => ({
      product_id: line.productId,
      unit_id: line.unitId,
      quantity: line.quantity,
      unit_price: line.product?.selling_price ?? "0",
      discount: "0",
      tax: "0",
      cost_basis: "0",
    }));
    formData.set("items", JSON.stringify(items));
    formData.set("payments", JSON.stringify([{ method_code: "cash", amount: cashPaid, reference: null }]));
    formData.set("branchId", branchId);
    formData.set("terminalId", terminalId ?? "");
    formData.set("shiftId", shiftId ?? "");
    if (!navigator.onLine) {
      await putPendingOperation({
        operationId,
        operationType: "post_sale",
        createdAt: new Date().toISOString(),
        payload: {
          operationId,
          businessId,
          branchId,
          terminalId,
          shiftId,
          items,
          payments: [{ method_code: "cash", amount: cashPaid, reference: null }],
        },
        attemptCount: 0,
        status: "pending",
      });
      setCart({});
      setCashPaid("");
      setQueuedMessage(true);
      window.dispatchEvent(new Event("grocery-pos-operation-queued"));
      return;
    }
    formData.set("idempotencyKey", operationId);
    await postSale(formData);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
      <section className="surface p-4">
        <label className="sr-only" htmlFor="pos-search">Search products</label>
        <input
          className="min-h-12 w-full rounded-lg border border-border px-4"
          id="pos-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && filtered.length === 1) {
              addProduct(filtered[0].id);
              setQuery("");
            }
          }}
          placeholder="Search by name, or scan / type SKU and press Enter"
          autoComplete="off"
          autoFocus
        />
        {filtered.length ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((product) => (
              <button
                className="min-h-16 rounded-lg border border-border p-3 text-left hover:bg-app"
                type="button"
                key={product.id}
                onClick={() => addProduct(product.id)}
              >
                <span className="block font-medium">{product.name}</span>
                <span className="flex justify-between gap-2 text-sm text-muted">
                  <span>{product.sku}</span>
                  <span className="font-medium text-foreground">{formatPKR(product.selling_price)}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-muted">
            {products.length ? "No products match your search." : "No products yet. Add products in Admin → Products."}
          </p>
        )}
      </section>
      <aside className="surface h-fit p-4">
        <h2 className="text-lg font-bold">Cart</h2>
        {queuedMessage ? (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm" role="status">
            You&apos;re offline. The sale was saved on this device and will sync when you&apos;re back online.
          </p>
        ) : null}
        <div className="mt-4 grid min-h-28 content-start gap-2">
          {cartLines.length ? cartLines.map((line) => (
            <div className="rounded-lg border border-border p-3" key={line.productId}>
              <div className="flex justify-between gap-3">
                <p className="font-medium">{line.product?.name}</p>
                <p className="font-medium">{formatPKR(line.quantity * Number(line.product?.selling_price ?? 0))}</p>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button className="size-9 rounded-lg border border-border font-bold" type="button" aria-label={`Decrease ${line.product?.name}`} onClick={() => changeQuantity(line.productId, -1)}>−</button>
                <span className="w-8 text-center" aria-label="Quantity">{line.quantity}</span>
                <button className="size-9 rounded-lg border border-border font-bold" type="button" aria-label={`Increase ${line.product?.name}`} onClick={() => changeQuantity(line.productId, 1)}>+</button>
                <span className="text-sm text-muted">× {formatPKR(line.product?.selling_price)}</span>
                <button className="ml-auto text-sm font-bold text-error" type="button" onClick={() => removeProduct(line.productId)}>Remove</button>
              </div>
            </div>
          )) : <p className="text-sm text-muted">Tap a product to add it.</p>}
        </div>
        <div className="mt-4 border-t border-border pt-4">
          <div className="flex justify-between text-lg font-bold"><span>Total</span><span>{formatPKR(total)}</span></div>
          <div className="mt-4 flex items-end gap-2">
            <label className="flex-1 text-sm font-medium" htmlFor="cash-paid">
              Cash received
              <input className="mt-2 min-h-11 w-full rounded-lg border border-border px-3" id="cash-paid" name="cashPaid" inputMode="decimal" placeholder="0" value={cashPaid} onChange={(event) => setCashPaid(event.target.value)} />
            </label>
            <button className="button-secondary" type="button" disabled={!total} onClick={() => setCashPaid(String(total))}>Exact</button>
          </div>
          <div className="mt-2 flex justify-between text-sm"><span className="text-muted">Change</span><span className="font-medium">{formatPKR(change)}</span></div>
          {!shiftId ? <p className="mt-3 text-sm text-warning">No open shift. <a className="underline" href="/shifts">Open a shift</a> so cash is tracked.</p> : null}
          <form action={submitSale}>
            <SubmitButton className="button-primary mt-4 w-full" pendingText="Completing sale…" disabled={!cartLines.length || paid < total}>Complete sale</SubmitButton>
          </form>
          {cartLines.length ? (
            <button className="mt-2 w-full text-sm text-muted underline" type="button" onClick={() => { setCart({}); setCashPaid(""); }}>Clear cart</button>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
