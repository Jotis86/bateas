/**
 * Dirección pública del juego. ESTE ES EL ÚNICO SITIO QUE HAY QUE CAMBIAR AL PUBLICAR.
 * Ejemplo: 'https://bateas.example'. Vacía, los enlaces usan la dirección en la que esté abierto el juego.
 */
export const SITE = 'https://bateas.vercel.app';

/** Con una sola barra al final, para pegarle el reto detrás. */
export const address = (site: string = SITE) => (site ? `${site.replace(/\/+$/, '')}/` : location.origin + location.pathname);
