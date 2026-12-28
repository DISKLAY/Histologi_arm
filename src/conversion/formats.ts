export type OfficeKind = 'writer' | 'calc' | 'impress' | 'draw'
export type Kind = OfficeKind | 'image'
export type Layout = 'original' | 'portrait' | 'landscape'
export function extension(name: string): string {
  const dot=name.lastIndexOf('.')
  return dot>0?name.slice(dot).toLowerCase():''
}
