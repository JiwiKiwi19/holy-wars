import type { BoardRow } from './lib/live'
import { fmt } from './lib/wars'

export default function Leaderboard({ board, title }: { board: BoardRow[]; title?: string }) {
  const top = board.slice(0, 5)
  return (
    <div className="board">
      {title && <div className="board-title">{title}</div>}
      {top.length === 0 && <div className="board-empty">No fighters yet</div>}
      {top.map((r, i) => (
        <div key={i} className={`board-row ${r.side}${r.is_me ? ' me' : ''}`}>
          <span className="rank">#{i + 1}</span>
          <span className="nick">{r.nickname}{r.flagged ? ' 🤖' : ''}</span>
          <span className="taps">{fmt(r.taps)}</span>
        </div>
      ))}
    </div>
  )
}

export function MyRank({ board }: { board: BoardRow[] }) {
  const i = board.findIndex((r) => r.is_me)
  if (i < 0) return null
  return <div className="myrank">You: #{i + 1} · {fmt(board[i].taps)} taps</div>
}
