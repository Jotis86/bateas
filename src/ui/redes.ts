import { eur } from './format';

// Lo que se escribe al compartir y a dónde lleva cada red. Sólo se abre su página con el texto puesto:
// publicar o enviar lo hace siempre la persona.

export interface Boast { money: number; over: boolean; month: number; /** Con el tiempo acelerado no hay reto. */ fair: boolean; /** Nombre de la bandera recién ganada. */ flag?: string }

export function boast({ money, over, month, fair, flag }: Boast): string {
  const where = 'con mi batea en la ría de Vigo', cash = eur(money).replace(/\u00a0/g, ' ');
  const what = flag ? `He ganado la bandera «${flag}» ${where}.` : over ? `He ${money > 0 ? 'sacado' : 'acabado con'} ${cash} ${where}.` : `Voy por ${cash} en el mes ${month + 1} ${where}.`;
  return fair ? `${what} ¿Me superas?` : what;
}

export const NETS = [
  { id: 'x', name: 'X', url: (text: string, link: string) => `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}` },
  { id: 'whatsapp', name: 'WhatsApp', url: (text: string, link: string) => `https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}` },
  // LinkedIn sólo admite la dirección: el texto se copia aparte
  { id: 'linkedin', name: 'LinkedIn', url: (_: string, link: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}` },
] as const;
