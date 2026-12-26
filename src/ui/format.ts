const euros = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0, useGrouping: 'always' });
const dec = (n: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: n, maximumFractionDigits: n });
const one = dec(1), two = dec(2);

export const eur = (v: number) => `${euros.format(v)} €`;
export const eurKg = (v: number) => `${two.format(v)} €/kg`;
export const tons = (kg: number) => `${one.format(kg / 1000)} t`;
export const months = (age: number) => {
  const m = Math.floor(age);
  return `${m} ${m === 1 ? 'mes' : 'meses'}`;
};
export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
