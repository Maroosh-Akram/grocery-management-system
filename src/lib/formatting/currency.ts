const pkr = new Intl.NumberFormat("en-PK", {
  style: "currency",
  currency: "PKR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPKR(value: string | number | null | undefined): string {
  const amount = Number(value ?? 0);
  return pkr.format(Number.isFinite(amount) ? amount : 0);
}
