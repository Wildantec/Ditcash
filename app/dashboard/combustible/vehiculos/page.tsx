import { prisma } from '@/lib/prisma'
import { usuarioActivo } from '@/lib/usuario-activo'
import { getCurrentUser, userHasPermission } from '@/lib/authorization'
import { redirect } from 'next/navigation'
import ModuloVehiculosAdmin from '../../../../components/combustible/ParametrizacionFormularios'

export const dynamic = 'force-dynamic'

export default async function ParametrizacionCombustiblePage() {
  const usuario = await getCurrentUser()
  if (!usuario) redirect('/login')
  if (
    !userHasPermission(usuario, 'vehiculos', 'ver') &&
    !userHasPermission(usuario, 'vehiculos_cont', 'ver')
  ) redirect('/dashboard')

  // 🚀 Extraemos las transacciones del Kardex para alimentar la tabla abierta
  const registrosKardex = await prisma.kardexVehiculo.findMany({
    include: {
      vehiculo: {
        include: {
          asignaciones: {
            where: { fechaFin: null },
            include: { user: true }
          }
        }
      }
    },
    orderBy: {
      fechaTransaccion: 'desc' // Orden Cronológico Inverso (Últimos movimientos primero)
    }
  })

  // Catálogo base de vehículos para alimentar listas desplegables de formularios
  const vehiculos = await prisma.vehiculo.findMany({
    orderBy: { placa: 'asc' }
  })

  const vendedoresAraujo = await prisma.user.findMany({
    where: { rol: 'VENDEDOR', ...usuarioActivo },
    orderBy: { nombre: 'asc' }
  })

  return (
    <ModuloVehiculosAdmin 
      kardexInicial={registrosKardex}
      vehiculos={vehiculos} 
      vendedores={vendedoresAraujo} 
      puedeEditarIntervalo={userHasPermission(usuario, 'vehiculos', 'editar')}
    />
  )
}
