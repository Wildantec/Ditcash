import { cookies } from 'next/headers'
import { AUTH_SESSION_COOKIE } from '@/lib/auth-session'
import { prisma } from '@/lib/prisma'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ShieldCheck, Trophy, Medal, AlertTriangle, Camera } from 'lucide-react'
import { getCurrentUser, userHasPermission } from '@/lib/authorization'
import { esVendedor, evaluacionesPropias, ultimaEvaluacionVista } from '@/lib/facturacion-acceso'

export default async function DashboardVendedor() {
  const usuarioBD = await getCurrentUser()
  if (!usuarioBD) redirect('/login')
  const userId = usuarioBD.id
  const mostrarMisVentas = esVendedor(usuarioBD)

  const puedeVerPremios = userHasPermission(usuarioBD, 'premios', 'ver')
  const puedeVerCampanas = userHasPermission(usuarioBD, 'campanas', 'ver')

  const vendedor = await prisma.vendedor.findUnique({
    where: { usuarioId: userId }
  })

  if (!vendedor) {
    async function logoutDeEmergencia() {
      'use server'
      const cookiesActuales = await cookies()
      cookiesActuales.delete('user_id')
      cookiesActuales.delete('user_role')
      cookiesActuales.delete(AUTH_SESSION_COOKIE)
      redirect('/login')
    }

    return (
      <div className="min-h-screen bg-[#F4F7FA] flex flex-col items-center justify-center p-6 text-[#001F3F]">
        <div className="bg-white p-10 md:p-14 rounded-[2.5rem] shadow-2xl border border-slate-100 text-center max-w-md space-y-6">
          <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <AlertTriangle size={28} strokeWidth={2.5} />
          </div>
          <div>
            <h3 className="font-black text-lg uppercase italic tracking-tight">Perfil No Detectado</h3>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-2 leading-relaxed">
              Tu ID de usuario corporativo ({userId}) no se encuentra vinculado a la tabla de vendedores en Ditec.
            </p>
          </div>
          
          <form action={logoutDeEmergencia} className="w-full">
            <button 
              type="submit"
              className="w-full bg-[#001F3F] text-[#FFB800] py-4 rounded-xl font-black text-[11px] uppercase tracking-widest hover:bg-[#FFB800] hover:text-[#001F3F] transition-all shadow-md"
            >
              ➔ Limpiar Sesión y Reintentar
            </button>
          </form>
        </div>
      </div>
    )
  }

  const stats = await prisma.evidencia.aggregate({
    where: { vendedorId: vendedor.id, estado: 'aprobado' },
    _count: { id: true }
  })
  const saldo = Number(vendedor.puntosAcumulados || 0) - Number(vendedor.saldoGastado || 0)
  const totalAprobadas = stats._count.id
  
  const premios = puedeVerPremios 
    ? await prisma.premio.findMany({
        where: { activo: true },
        orderBy: { puntos: 'asc' }
      })
    : []

  const proximoPremio = premios.find((p: any) => Number(p.puntos) > saldo) || premios[premios.length - 1];
  const metaPremio = proximoPremio ? Number(proximoPremio.puntos) : 100;
  const progresoPremio = Math.min((saldo / metaPremio) * 100, 100);
  const vendedoresRaw = await prisma.vendedor.findMany()

  const topVendedores = vendedoresRaw
    .map((v: any) => ({
      id: v.id,
      nombre: v.nombre,
      puntosReales: Number(v.puntosAcumulados || 0) - Number(v.saldoGastado || 0)
    }))
    .sort((a: any, b: any) => b.puntosReales - a.puntosReales)
    .slice(0, 3)

  const campanasActivas = puedeVerCampanas 
    ? await prisma.campana.findMany({
        where: { activa: true },
        orderBy: { fechaInicio: 'desc' }
      })
    : []

  const nombreRealUsuario = (usuarioBD?.nombre || vendedor.nombre || "Vendedor Ditec").toUpperCase();

  const semanasSinRevisar = mostrarMisVentas ? await prisma.evaluacionVendedor.count({
    where: { ...evaluacionesPropias(userId), id: { gt: await ultimaEvaluacionVista(userId) } }
  }) : 0

  return (
    <div className="min-h-screen bg-[#F4F7FA] p-4 md:p-12 text-[#001F3F] font-sans">

      <header className="flex flex-col md:flex-row justify-between items-center gap-6 mb-8 md:mb-12">
        <div className="text-center md:text-left">
          <h1 className="text-xl md:text-2xl font-black uppercase italic tracking-tighter leading-none">Panel de Ventas</h1>
          <p className="text-slate-400 font-bold text-[10px] uppercase tracking-[0.2em] mt-2">DITCASH | ASESORES DE CAMPO</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-white px-5 py-3 rounded-2xl shadow-xl border border-slate-100 flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-[9px] font-black text-slate-300 uppercase tracking-widest leading-none">Canal Comercial</p>
              <p className="text-xs font-black text-[#001F3F] uppercase tracking-tighter mt-1">{nombreRealUsuario}</p>
            </div>
            <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center text-[#001F3F] shadow-inner">
              <ShieldCheck size={18} strokeWidth={2.5} className="text-[#FFB800]" />
            </div>
          </div>
        </div>
      </header>
      {mostrarMisVentas && (
        <Link href="/dashboard/mis-ventas" prefetch={false} className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <span>
            <strong className="block text-sm">Mis ventas</strong>
            <span className="text-sm text-slate-700">
              {semanasSinRevisar > 0
                ? `${semanasSinRevisar} ${semanasSinRevisar === 1 ? 'semana sin revisar' : 'semanas sin revisar'}`
                : 'Consulta tus evaluaciones y contratos pendientes.'}
            </span>
          </span>
          <span className="text-sm font-bold underline">Ver mis ventas</span>
        </Link>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 mb-8 md:mb-12">
        <div className="lg:col-span-5 bg-[#001F3F] rounded-[2rem] md:rounded-[2.5rem] p-8 md:p-10 text-white shadow-2xl relative overflow-hidden flex flex-col justify-center border-b-8 border-[#FFB800]">
          <div className="absolute -right-10 -top-10 w-40 h-40 bg-white/5 rounded-full" />
          <p className="text-[10px] md:text-[11px] font-black uppercase tracking-[0.3em] md:tracking-[0.4em] text-[#FFB800] mb-4">Saldo Disponible DitCash</p>
          <h2 className="text-5xl md:text-6xl font-black italic tracking-tighter flex items-start">
            <span className="text-[#FFB800] text-2xl md:text-3xl mt-2 mr-1">$</span>
            {saldo.toFixed(2)}
          </h2>
          <p className="text-[10px] md:text-xs font-bold uppercase mt-4 opacity-60 italic">{totalAprobadas} Validaciones verificadas</p>
        </div>
        
        {puedeVerPremios && (
          <div className="lg:col-span-7 bg-white rounded-[2rem] md:rounded-[2.5rem] p-8 md:p-10 border border-slate-100 shadow-xl flex flex-col justify-between group">
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
              <div>
                <p className="text-[9px] md:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 md:mb-2">Tu siguiente meta</p>
                <h3 className="text-xl md:text-2xl font-black uppercase italic text-[#001F3F] group-hover:text-[#FFB800] transition-colors leading-tight">
                  {proximoPremio?.nombre || 'Catálogo de Premios'}
                </h3>
              </div>
              <Link href="/dashboard/premios" className="w-full sm:w-auto">
                <button className="w-full bg-slate-50 text-[#001F3F] p-4 rounded-2xl font-black text-[10px] md:text-xs uppercase hover:bg-[#001F3F] hover:text-white transition-all shadow-sm">
                  Ver Catálogo ➔
                </button>
              </Link>
            </div>
            
            <div className="mt-8">
              <div className="flex justify-between mb-3">
                <span className="text-[10px] md:text-xs font-black uppercase opacity-40 italic tracking-widest">Progreso del canje</span>
                <span className="text-[10px] md:text-xs font-black text-[#001F3F]">
                  ${saldo.toFixed(2)} /${metaPremio.toFixed(2)}
                </span>
              </div>
              <div className="w-full h-4 bg-slate-100 rounded-full overflow-hidden p-1">
                <div 
                  className="h-full bg-[#001F3F] rounded-full transition-all duration-1000 shadow-[0_0_10px_rgba(0,31,63,0.2)]" 
                  style={{ width: `${progresoPremio}%` }} 
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 md:gap-10">
        <div className="lg:col-span-8 space-y-6 md:space-y-10">
          {puedeVerCampanas && (
            <section>
              <div className="flex items-center gap-4 mb-6 md:mb-8">
                <div className="w-2 h-8 bg-[#FFB800] rounded-full" />
                <h3 className="text-xl md:text-2xl font-black uppercase italic tracking-tighter">Campañas Activas</h3>
              </div>
              
              <div className="grid gap-4 md:gap-6">
                {campanasActivas.length > 0 ? (
                  campanasActivas.map((c: any) => (
                    <div key={c.id} className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 flex flex-col md:flex-row items-center justify-between hover:shadow-2xl transition-all border-l-[12px] border-[#001F3F] gap-6">
                      <div className="flex flex-col md:flex-row items-center gap-4 md:gap-8 text-center md:text-left">
                        <div className="w-16 h-16 md:w-20 md:h-20 bg-slate-50 rounded-[1.5rem] flex items-center justify-center text-[#001F3F] shadow-inner shrink-0 relative">
                          <Camera size={26} strokeWidth={2} />
                          <div className="absolute -top-2 -right-2 bg-[#FFB800] text-[#001F3F] text-[10px] font-black px-2 py-1 rounded-lg shadow-md border border-white">
                            ${Number(c.valor || 0).toFixed(2)}
                          </div>
                        </div>
                        <div className="flex-1">
                          <h4 className="text-lg md:text-xl font-black uppercase text-[#001F3F] tracking-tighter">{c.nombre}</h4>
                          <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-tight mt-1 opacity-80 line-clamp-2">
                            {c.descripcion || 'Sube tus fotos de evidencias y gana recompensas.'}
                          </p>
                        </div>
                      </div>
                      <Link href={`/dashboard/campanas/${c.id}`} className="w-full md:w-auto">
                        <button className="w-full bg-[#001F3F] text-[#FFB800] px-8 md:px-10 py-4 md:py-5 rounded-2xl font-black text-[10px] md:text-[11px] uppercase tracking-[0.2em] shadow-lg hover:scale-105 transition-all">
                          SUBIR EVIDENCIA
                        </button>
                      </Link>
                    </div>
                  ))
                ) : (
                  <div className="bg-white rounded-[2.5rem] p-16 md:p-20 text-center border-2 border-dashed border-slate-200">
                      <p className="text-xs font-black uppercase tracking-widest text-slate-300 italic">No hay campañas disponibles actualmente.</p>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
        
        <div className="lg:col-span-4">
          <div className="bg-white rounded-[2.5rem] md:rounded-[3rem] p-8 md:p-10 shadow-xl border border-slate-50 lg:sticky lg:top-10">
            <h3 className="text-lg md:text-xl font-black uppercase tracking-[0.2em] mb-8 md:mb-10 pb-4 border-b border-slate-100 italic text-center lg:text-left">Top DitCash</h3>
            <div className="space-y-4 md:space-y-6">
              {topVendedores.map((v: any, index: any) => (
                <div key={v.id} className={`flex justify-between items-center p-4 md:p-6 rounded-[1.5rem] transition-all ${v.id === vendedor.id ? 'bg-[#001F3F] text-white shadow-xl scale-105' : 'bg-slate-50 text-[#001F3F]'}`}>
                  <div className="flex items-center gap-4 md:gap-5">
                    <span className="text-[10px] font-black w-7 h-7 md:w-8 md:h-8 flex items-center justify-center rounded-xl bg-white/20">
                      {index + 1}
                    </span>
                    <p className="text-xs md:text-sm font-black uppercase tracking-tight truncate max-w-[100px] md:max-w-[120px]">
                      {v.id === vendedor.id ? 'TÚ' : v.nombre.split(' ')[0]}
                    </p>
                  </div>
                  
                  <div>
                    {index === 0 ? (
                      <Trophy size={18} className="text-[#FFB800]" strokeWidth={2.5} />
                    ) : (
                      <Medal size={16} className={v.id === vendedor.id ? 'text-slate-300' : 'text-slate-400'} strokeWidth={2.5} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
