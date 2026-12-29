import { permisosEspeciales } from '@/lib/facturacion-control'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { vendedorActivo } from '@/lib/usuario-activo'
import { getCurrentUser } from '@/lib/authorization'
import { esVendedor, puedeGestionarFacturacion } from '@/lib/facturacion-acceso'
import FacturacionClient from '@/components/facturacion/FacturacionClient'

export const dynamic = 'force-dynamic'

export default async function FacturacionPage() {
  const usuario = await getCurrentUser()
  if (!usuario) redirect('/login')
  if (esVendedor(usuario)) redirect('/dashboard/mis-ventas')
  if (!puedeGestionarFacturacion(usuario, 'ver')) redirect('/dashboard')

  const [semanas, vendedores] = await Promise.all([
    prisma.semanaComercial.findMany({ orderBy: { fechaInicio: 'desc' } }),
    prisma.vendedor.findMany({
      where: vendedorActivo,
      select: { id: true, nombre: true, apellido: true },
      orderBy: [{ nombre: 'asc' }, { apellido: { sort: 'asc', nulls: 'first' } }]
    })
  ])

  return (
    <FacturacionClient
      permisos={(await permisosEspeciales(usuario))!}
      semanas={semanas.map(semana => ({
        ...semana,
        fechaInicio: semana.fechaInicio.toISOString(),
        fechaFin: semana.fechaFin.toISOString(),
        creadaEn: semana.creadaEn.toISOString()
      }))}
      vendedores={vendedores}
      puedeCrear={puedeGestionarFacturacion(usuario, 'crear')}
      puedeEditar={puedeGestionarFacturacion(usuario, 'editar')}
      puedeEliminar={puedeGestionarFacturacion(usuario, 'eliminar')}
    />
  )
}
