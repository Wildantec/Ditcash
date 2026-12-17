import { servicioTecnicoAPI } from '@/lib/servicio-tecnico-api'

export const GET = (req: Request) => servicioTecnicoAPI(req, 'gastos-empresa')
export const POST = (req: Request) => servicioTecnicoAPI(req, 'gastos-empresa')
export const PATCH = (req: Request) => servicioTecnicoAPI(req, 'gastos-empresa')
export const DELETE = (req: Request) => servicioTecnicoAPI(req, 'gastos-empresa')
