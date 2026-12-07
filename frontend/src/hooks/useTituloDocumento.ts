import { useEffect } from 'react'

/** Título de la pestaña del navegador: "Productos | SIRA". */
export function useTituloDocumento(titulo: string): void {
  useEffect(() => {
    document.title = `${titulo} | SIRA`
  }, [titulo])
}
