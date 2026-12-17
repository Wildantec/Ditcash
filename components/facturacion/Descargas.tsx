import { useState, type ReactNode } from 'react'

type Tabla = { columnas: string[]; filas: (string | number)[][] }

type Datos = Tabla & { hojas?: (Tabla & { nombre: string })[] }

export async function excel(nombre: string, datos: Datos) {
  const { Workbook } = await import('exceljs')
  const libro = new Workbook()
  for (const { nombre: titulo, columnas, filas } of [{ ...datos, nombre }, ...datos.hojas ?? []]) {
    const hoja = libro.addWorksheet(titulo.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] })
    hoja.addRow(columnas)
    hoja.addRows(filas)
    hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF001F3F' } }
    hoja.autoFilter = { from: 'A1', to: { row: 1, column: columnas.length } }
    columnas.forEach((titulo, i) => {
      const columna = hoja.getColumn(i + 1)
      columna.width = /Vendedor|Motivo|Referencia|Período/.test(titulo) ? 36 : 22
      if (titulo.includes('$')) columna.numFmt = '"$"#,##0.00'
    })
  }
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()]))
  enlace.download = nombre + '.xlsx'
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000)
}

async function pdf({ columnas, filas }: Datos) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF('landscape')
  doc.text('Contratos pendientes de sumar', 14, 15)
  autoTable(doc, { head: [columnas], body: filas, startY: 21, headStyles: { fillColor: [0, 31, 63] } })
  doc.save('Pendientes.pdf')
}

export default function Descargas({ pendientes, datos, nombre, claseBoton, etiquetaExcel }: {
  pendientes?: boolean; datos: () => Datos; nombre?: string; claseBoton?: string; etiquetaExcel?: ReactNode
}) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  async function descargar(formato: string) {
    setOcupado(true)
    setError('')
    try {
      if (formato === 'PDF') await pdf(datos())
      else await excel(nombre ?? (pendientes ? 'Pendientes' : 'Reporte comercial'), datos())
    } catch { setError('No se pudo generar el archivo.') }
    finally { setOcupado(false) }
  }
  return <div className="flex items-center gap-2">
    {(pendientes ? ['Excel', 'PDF'] : ['Excel']).map(tipo =>
      <button key={tipo} disabled={ocupado} className={claseBoton ?? "rounded-lg border bg-white px-3 py-2 text-xs font-bold"} onClick={() => descargar(tipo)}>{tipo === 'Excel' && etiquetaExcel ? etiquetaExcel : 'Descargar ' + tipo}</button>)}
    {error && <span role="alert">{error}</span>}
  </div>
}
