import type { BoardSize, Point } from '../../api/types'

/** В го букву I пропускают, чтобы не путать с J. */
const COLUMNS = 'ABCDEFGHJKLMNOPQRST'

export const formatPoint = ({ x, y }: Point, size: BoardSize) => `${COLUMNS[x]}${size - y}`

export const parsePoint = (name: string, size: BoardSize): Point => ({
  x: COLUMNS.indexOf(name[0]!),
  y: size - Number(name.slice(1)),
})
