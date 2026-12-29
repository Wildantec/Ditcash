// Prisma traduce equals + insensitive a ILIKE, donde _ y % son comodines: se escapan con \.
export function igualSinMayusculas(valor: string) {
  return { equals: valor.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }
}
