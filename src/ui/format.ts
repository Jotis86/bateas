const euros = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
const dec = (n: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: n, maximumFractionDigits: n });
const one = dec(1), two = dec(2);

export const eur = (v: number) => `${euros.format(v)}\u00a0€`;
export const eurKg = (v: number) => `${two.format(v)}\u00a0€/kg`;
/** Capacidades: sin ceros de más. */
export const plain = (v: number) => v.toLocaleString('es-ES');
export const tons = (kg: number) => `${one.format(kg / 1000)}\u00a0t`;
export const months = (age: number) => {
  const m = Math.floor(age);
  return `${m} ${m === 1 ? 'mes' : 'meses'}`;
};
