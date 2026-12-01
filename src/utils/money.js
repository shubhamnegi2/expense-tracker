export function inr(value) {
  const n = Math.abs(Math.round(value * 100) / 100);
  const [int, dec] = n.toFixed(2).split('.');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${value < 0 ? '-' : ''}₹${rest ? `${rest},` : ''}${last3}${dec !== '00' ? `.${dec}` : ''}`;
}

export function inrShort(value) {
  const n = Math.abs(value);
  if (n >= 1e7) return `₹${+(value / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${+(value / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${+(value / 1e3).toFixed(1)}k`;
  return `₹${Math.round(value)}`;
}

export function pctChange(now, before) {
  if (!before) return now ? null : 0;
  return Math.round(((now - before) / before) * 100);
}
