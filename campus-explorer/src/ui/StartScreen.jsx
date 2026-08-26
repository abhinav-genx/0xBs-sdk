import { campus } from '../data/campus'

const STARTS = [
  { key: 'main-gate', title: 'Main Gate 1-A', copy: 'Arrive like a new student off G.T. Road.' },
  { key: 'uni-mall', title: 'Uni-Mall', copy: 'Drop into the social heart of campus.' },
  { key: 'library', title: 'Central Library', copy: 'Start by the 10-storey library spine.' },
  { key: 'gh1', title: 'Girls Hostel GH-1', copy: 'Begin at the mall-roundabout residence.' },
  { key: 'bh1', title: 'Boys Hostel BH-1', copy: 'Begin in the west-campus hostel belt.' },
]

export function StartScreen({ onStart }) {
  return (
    <div className="start">
      <div className="start-sky" />
      <header className="start-top">
        <span className="badge">Single-player orientation</span>
        <span className="badge ghost">1 m = 1 m · OSM campus outline</span>
      </header>
      <div className="start-card">
        <p className="kicker">Lovely Professional University · Phagwara</p>
        <h1>Walk the campus before you land.</h1>
        <p className="lede">
          A 3D, first-person explorer of LPU at real scale. Learn the gates, Uni-Mall, hostels,
          library, hospital, and the Block 34 meeting point — the places every first-year actually
          needs on day one.
        </p>
        <ul className="facts">
          <li>Campus polygon ~1.7 km × 1.1 km from OpenStreetMap</li>
          <li>WASD to walk · Shift sprint · B cycle · mouse to look</li>
          <li>Orientation quest: visit the landmarks on the checklist</li>
          <li>Not multiplayer — just you, the map, and wayfinding</li>
        </ul>
        <p className="spawn-label">Start from</p>
        <div className="spawn-grid">
          {STARTS.map((s) => (
            <button key={s.key} type="button" className="spawn-btn" onClick={() => onStart(campus.spawns[s.key])}>
              <strong>{s.title}</strong>
              <span>{s.copy}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="credit">
        Built for new students. Building footprints: OpenStreetMap (ODbL). Named places follow
        published LPU gate, block, and hostel descriptions.
      </p>
    </div>
  )
}
