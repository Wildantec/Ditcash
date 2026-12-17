'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { logoutAction } from '@/app/actions/login'
import { 
  BarChart3, Gift, ChevronDown, LogOut, Menu, X, Fuel, 
  Settings, Wrench, Search, FileText, ChevronLeft, ChevronRight
} from 'lucide-react'

interface SidebarProps {
  role: 'ADMIN' | 'MARKETING' | 'VENDEDOR' | 'CONTABILIDAD' | 'COBRANZAS' | 'FACTURACION' | 'SERVICIO_TECNICO' | string
  permisos?: any[] | null
}

export default function SidebarDitcash({ role: roleProp, permisos }: SidebarProps) {
  const pathname = usePathname()
  const role = roleProp?.trim().toUpperCase()
  const [isOpen, setIsOpen] = useState(false)
  const [colapsado, setColapsado] = useState(false)
  const [openSections, setOpenSections] = useState<{ [key: string]: boolean }>({
    operaciones: false,
    incentivos: false,
    contabilidad: false,
    finanzas: false,
    servicio_tecnico: false,
    configuracion: false
  })

  useEffect(() => {
    if (pathname.includes('/combustible/')) {
      setOpenSections(prev => ({ ...prev, contabilidad: true }))
    } else if (pathname.startsWith('/dashboard/facturacion')) {
      setOpenSections(prev => ({ ...prev, finanzas: true }))
    } else if (pathname.startsWith('/dashboard/servicio-tecnico')) {
      setOpenSections(prev => ({ ...prev, reparaciones: true }))
    } else if (pathname.includes('/vendedores') || pathname.includes('/campanas') || pathname.includes('/canjes')) {
      setOpenSections(prev => ({ ...prev, operaciones: true }))
    } else if (pathname.includes('/premios') || pathname.includes('/inventario') || pathname.includes('/bodegas')) {
      setOpenSections(prev => ({ ...prev, incentivos: true }))
    } else if (pathname.includes('/usuarios') || pathname.includes('/roles') || pathname.includes('/permisos')) {
      setOpenSections(prev => ({ ...prev, configuracion: true }))
    }
  }, [pathname])

  if (pathname === '/') return null

  const tieneAccAccessModulo = (moduloId: string) => {
    if (role === 'ADMIN') return true
    if (!Array.isArray(permisos)) return false
    const permisoEncontrado = permisos.find((p: any) => p && p.modulo === moduloId)
    return permisoEncontrado?.ver === true
  }

  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const closeSidebar = () => setIsOpen(false)

  const menuEstructura = [
    {
      id: 'operaciones',
      label: 'Auditoría Campo',
      icon: Search,
      submodulos: [
        { href: '/dashboard/vendedores', label: 'Monitoreo Asesores', permisoKey: 'vendedores' },
        { href: '/dashboard/campanas', label: 'Control Campañas', permisoKey: 'campanas' },
        { href: '/dashboard/canjes', label: 'Validar Canjes', permisoKey: 'canjes' },
        { href: '/dashboard/canjes/historial', label: 'Historial Entregas', permisoKey: 'historial' }
      ]
    },
    {
      id: 'incentivos',
      label: 'Premios & Stock',
      icon: Gift,
      submodulos: [
        { href: '/dashboard/premios', label: 'Catálogo Premios', permisoKey: 'premios' },
        { href: '/dashboard/inventario', label: 'Inventario Global', permisoKey: 'inventario' },
        { href: '/dashboard/bodegas', label: 'Bodegas', permisoKey: 'bodegas' }
      ]
    },
    {
      id: 'contabilidad',
      label: 'Contabilidad',
      icon: Fuel,
      submodulos: [
        { href: '/dashboard/combustible/estaciones', label: 'Estaciones', permisoKey: 'estaciones' },
        { href: '/dashboard/combustible/facturas', label: 'Ingresar Factura', permisoKey: 'facturas_comb' }
      ]
    },
    {
      id: 'finanzas',
      label: 'Facturación',
      icon: FileText,
      submodulos: [
        { href: '/dashboard/facturacion', label: 'Evaluación Comercial', permisoKey: 'facturacion' }
      ]
    },
    {
      id: 'servicio_tecnico',
      label: 'Control de Flota',
      icon: Wrench,
      submodulos: [
        { href: '/dashboard/combustible/vehiculos', label: 'Flota de Vehículos', permisoKey: 'vehiculos' }
      ]
    },
    {
      id: 'reparaciones',
      label: 'Servicio Técnico',
      icon: Wrench,
      submodulos: [
        { href: '/dashboard/servicio-tecnico', label: 'Reparaciones y Reportes', permisoKey: 'servicio_tecnico' }
      ]
    },
    {
      id: 'configuracion',
      label: 'Configuración',
      icon: Settings,
      submodulos: [
        { href: '/dashboard/usuarios', label: 'Gestión Usuarios', permisoKey: 'usuarios' },
        { href: '/dashboard/permisos', label: 'Roles y Permisos', permisoKey: 'roles' }
      ]
    }
  ]

  return (
    <>
      <button type="button" onClick={() => setIsOpen(!isOpen)} aria-label={isOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={isOpen} aria-controls="menu-principal" className="lg:hidden fixed top-4 left-4 z-[60] bg-[#001F3F] text-[#FFB800] p-3 rounded-xl shadow-2xl cursor-pointer">
        {isOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {isOpen && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[40] lg:hidden" onClick={closeSidebar} />}

      <aside id="menu-principal" className={`fixed top-0 left-0 h-screen bg-[#001F3F] text-white flex flex-col shrink-0 z-[50] transition-all duration-300 w-72 ${isOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:sticky ${colapsado ? 'lg:w-20' : 'lg:w-64'} border-r border-white/5`}>
        <div className={`flex items-center justify-between p-8 ${colapsado ? 'lg:justify-center lg:px-2' : ''}`}>
          <div className={colapsado ? 'lg:hidden' : ''}>
            <h2 className="text-[#FFB800] text-3xl font-black italic tracking-tighter">DIT<span className="text-white">CASH</span></h2>
            <p className="text-[10px] text-slate-400 tracking-[1px] uppercase font-bold mt-1">Panel Control</p>
          </div>
          <button type="button" onClick={() => setColapsado(valor => !valor)} aria-controls="menu-principal" aria-expanded={!colapsado} aria-label={colapsado ? 'Ampliar menú' : 'Contraer menú'} title={colapsado ? 'Ampliar menú' : 'Contraer menú'} className="hidden lg:block rounded-lg p-2 text-[#FFB800] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#FFB800]">
            {colapsado ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>
        <nav className="flex-grow flex flex-col mt-2 overflow-y-auto select-none gap-1 scrollbar-none">
          
          <NavLink href="/dashboard" label="Resumen Global" icon={BarChart3} onClick={closeSidebar} isActive={pathname === '/dashboard'} colapsado={colapsado} />
          {role === 'VENDEDOR' && (
            <NavLink href="/dashboard/mis-ventas" label="Mis ventas" icon={FileText} onClick={closeSidebar} isActive={pathname === '/dashboard/mis-ventas'} colapsado={colapsado} />
          )}
          
          {menuEstructura.map((seccion) => {
            const submodulosPermitidos = seccion.submodulos.filter((sub: any) => {
              if (role === 'VENDEDOR' && sub.permisoKey === 'facturacion') return false
              if (role === 'ADMIN') return true;
              return tieneAccAccessModulo(sub.permisoKey);
            });

            if (submodulosPermitidos.length === 0) return null;

            const isOpenSection = !!openSections[seccion.id];

            return (
              <div key={seccion.id} className="w-full">
                <button 
                  type="button"
                  onClick={() => toggleSection(seccion.id)}
                  className={`w-full flex items-center justify-between px-8 py-3.5 text-slate-400 hover:bg-[#002d5c] hover:text-white transition-all border-l-4 border-transparent uppercase text-[11px] font-black tracking-widest cursor-pointer ${colapsado ? 'lg:hidden' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    <seccion.icon size={15} strokeWidth={2.5} />
                    <span>{seccion.label}</span>
                  </div>
                  <ChevronDown size={13} className={`transform transition-transform duration-200 ${isOpenSection ? 'rotate-180 text-[#FFB800]' : ''}`} />
                </button>
                {(isOpenSection || colapsado) && (
                  <div className={`bg-[#001833]/40 border-y border-white/5 py-1 space-y-0.5 ${!isOpenSection ? 'hidden lg:block' : ''}`}>
                    {submodulosPermitidos.map((sub, sIndex) => {
                      const isSubActive = sub.href === '/dashboard/canjes'
                        ? pathname === sub.href
                        : pathname === sub.href || pathname.startsWith(`${sub.href}/`);

                      return (
                        <SubNavLink 
                          key={sIndex}
                          href={sub.href}
                          label={sub.label}
                          onClick={closeSidebar}
                          isActive={isSubActive}
                          colapsado={colapsado}
                          icon={seccion.icon}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className={`p-6 border-t border-white/10 bg-[#001730] ${colapsado ? 'lg:p-2' : ''}`}>
          <form action={logoutAction}>
            <button type="submit" title="Cerrar sesión" aria-label="Cerrar sesión" className={`flex items-center gap-4 px-8 py-3.5 text-red-400 font-black text-[11px] uppercase tracking-widest hover:bg-red-500/10 rounded-xl w-full text-left transition-all cursor-pointer ${colapsado ? 'lg:px-0 lg:justify-center' : ''}`}>
              <LogOut size={15} /> <span className={colapsado ? 'lg:hidden' : ''}>Cerrar Sesión</span>
            </button>
          </form>
        </div>
      </aside>
    </>
  )
}

function NavLink({ href, icon: IconComponent, label, onClick, isActive, colapsado }: any) {
  return (
    <Link 
      href={href} 
      onClick={onClick} 
      title={label}
      aria-label={label}
      className={`flex items-center gap-4 px-8 py-3.5 transition-all border-l-4 ${
        isActive 
          ? 'bg-[#FFB800]/10 text-[#FFB800] border-[#FFB800] font-black' 
          : 'text-slate-400 border-transparent hover:bg-[#002d5c] hover:text-white font-black'
      } ${colapsado ? 'lg:px-0 lg:justify-center' : ''}`}
    >
      <IconComponent size={15} strokeWidth={2.5} />
      <span className={`text-[11px] uppercase tracking-widest ${colapsado ? 'lg:hidden' : ''}`}>{label}</span>
    </Link>
  )
}

function SubNavLink({ href, label, onClick, isActive, colapsado, icon: IconComponent }: { href: string; label: string; onClick: () => void; isActive: boolean; colapsado: boolean; icon: typeof Wrench }) {
  return (
    <Link 
      href={href} 
      onClick={onClick} 
      title={label}
      aria-label={label}
      className={`flex items-center pl-16 py-2.5 text-[10px] uppercase tracking-widest transition-all font-bold ${
        isActive 
          ? 'text-[#FFB800] font-black bg-white/5' 
          : 'text-slate-400 hover:text-white hover:pl-17'
      } ${colapsado ? 'lg:pl-0 lg:hover:pl-0 lg:justify-center lg:mx-2 lg:rounded-lg' : ''}`}
    >
      {colapsado && <IconComponent size={17} className="hidden lg:block" />}
      <span className={colapsado ? 'lg:hidden' : ''}><span className={`mr-2.5 transition-colors ${isActive ? 'text-[#FFB800]' : 'text-slate-500'}`}>•</span>{label}</span>
    </Link>
  )
}
