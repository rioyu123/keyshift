import { lazy, StrictMode, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Download,
  Play,
  FlaskConical,
  Layers,
  Calendar,
  ArrowRight,
  Fingerprint,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import './instrument.css'
import './surfaces.css'
import './rehearsal.css'
import { DeviceDrill } from './DeviceDrill'
import { QuickDrill } from './QuickDrill'
import { Diagram } from './Diagram'
import { Dialog, Editor, Loader, Details } from './Panels'
import {
  keys,
  start,
  report,
  downloadJson,
  shortKey,
  active,
  savePolicy,
  type Workspace,
} from './model'
import type { Policy } from './engine'
import PolicyTest from './PolicyTest'
import { defaults, fixture } from './limits'
import records from '../proof/results.json'

import Story from './Story'
const LidTest = lazy(() => import('./LidTest'))

function watchRoute(listener: () => void) {
  window.addEventListener('hashchange', listener)
  return () => window.removeEventListener('hashchange', listener)
}
const currentRoute = () => window.location.hash
const JoinDrill = lazy(() => import('./JoinDrill'))
const Evidence = lazy(() => import('./Evidence'))
const Checkins = lazy(() => import('./Checkins'))
const titles = {
  quick: 'One laptop, two keys',
  join: 'Join a check-in',
  load: 'Load account',
  edit: 'Edit policy',
  details: 'How this works',
  check: 'Signer check-in',
}
export function App() {
  const route = useSyncExternalStore(watchRoute, currentRoute)
  const [data, setData] = useState(start)
  const [page, setPage] = useState<'home' | 'evidence' | 'goals'>('home')
  const [goals, setGoals] = useState(defaults)
  const evidence = page === 'evidence'
  const [modal, setModal] = useState<keyof typeof titles | null>(() =>
    window.location.hash === '#drill' ? 'quick' : null,
  )
  useEffect(() => {
    // A deep link can be opened again via history without remounting App.
    setModal(route === '#drill' ? 'quick' : null)
    if (route !== '#film') window.scrollTo(0, 0)
  }, [route])
  if (route === '#devices' || route === '#film')
    return (
      <Suspense fallback={<p>Opening the laptop demo…</p>}>
        <LidTest film={route === '#film'} openSimulator={() => nav('home')} />
      </Suspense>
    )
  if (route !== '#lab' && route !== '#drill') return <Story open={nav} />
  const close = () => setModal(null)
  function nav(value: typeof page) {
    setPage(value)
    window.scrollTo(0, 0)
  }
  function reset() {
    setData(start)
    setGoals(defaults)
    close()
    nav('home')
  }
  function onLoad(p: Policy, address: string) {
    setData({
      label: shortKey(address),
      current: p,
      proposed: p,
      source: 'Testnet',
      offline: [],
      groups: {},
      view: 'current',
      readAt: new Date().toISOString(),
    })
    close()
  }
  function save(p: Policy, groups: Workspace['groups']) {
    setData(savePolicy(data, p, groups))
    close()
  }
  function changeLoss(list: string[]) {
    const visible = new Set(active(data[data.view]).map((s) => s.id))
    setData({ ...data, offline: [...data.offline.filter((id) => !visible.has(id)), ...list] })
  }
  const demoDraft = data.source === 'Demo' && data.view === 'proposed'
  const owner = data.current.signers.find((s) => s.id === keys.Owner)?.name
  const spare = data.proposed.signers.find((s) => s.id === keys.Reserve)?.name
  const live = !!data.readAt && data.view === 'current'
  return (
    <>
      <header>
        <div className="bar">
          <a
            className="brand"
            href="#"
            title="Back to the walkthrough"
            aria-label="Keyshift walkthrough"
          >
            <img src="/key.svg" alt="" width="46" height="38" />
            Keyshift
          </a>
          <nav aria-label="Views">
            <button aria-current={page === 'home' ? 'page' : undefined} onClick={() => nav('home')}>
              <Play aria-hidden /> Rehearsal
            </button>
            <button
              aria-current={page === 'goals' ? 'page' : undefined}
              onClick={() => nav('goals')}
            >
              <FlaskConical aria-hidden /> Policy test
            </button>
            <button
              aria-label="Testnet evidence"
              aria-current={evidence ? 'page' : undefined}
              onClick={() => nav('evidence')}
            >
              <Layers aria-hidden />{' '}
              <span>
                <span className="nav-detail">Testnet evidence</span>
                <span className="nav-short">Evidence</span>
              </span>
            </button>

            <button aria-haspopup="dialog" className="shortcut" onClick={() => setModal('check')}>
              <Calendar aria-hidden /> Check-in
            </button>
          </nav>
          <span className="network" title="Network scope only. The rehearsal runs locally.">
            Stellar Testnet
          </span>
          <button
            className="export"
            aria-label={
              page === 'goals' ? 'Export test' : evidence ? 'Export evidence' : 'Export report'
            }
            title={
              page === 'goals' ? 'Export test' : evidence ? 'Export evidence' : 'Export report'
            }
            onClick={() =>
              page === 'goals'
                ? downloadJson('keyshift-policy.json', fixture(data, goals))
                : evidence
                  ? downloadJson('keyshift-demo.json', records)
                  : downloadJson('keyshift-report.json', report(data))
            }
          >
            <Download />
            <span>
              Export <span>{page === 'goals' ? 'test' : evidence ? 'evidence' : 'report'}</span>
            </span>
          </button>
        </div>
      </header>
      <main key={page} data-page={page}>
        {page === 'goals' ? (
          <PolicyTest
            data={data}
            goals={goals}
            setGoals={setGoals}
            review={(view) => {
              setData({ ...data, view })
              nav('home')
            }}
          />
        ) : evidence ? (
          <Suspense fallback={<p>Opening receipts…</p>}>
            <Evidence
              replay={() => {
                if (
                  (data === start && goals === defaults) ||
                  window.confirm('Reset local policy, device groups and rehearsal to the demo?')
                )
                  reset()
              }}
            />
          </Suspense>
        ) : (
          <>
            <div className="intro rehearsal-intro">
              <h1>Signer rehearsal</h1>
              <button
                className="btn drill-start"
                aria-haspopup="dialog"
                aria-label="Try a 60-second drill"
                onClick={() => setModal('quick')}
              >
                <Play aria-hidden />
                <span>60-second drill</span>
                <span aria-hidden>60-second drill</span>
              </button>
              <p>
                {demoDraft && owner && spare
                  ? data.offline.includes(keys.Owner)
                    ? owner + ' must return to approve ' + spare + '.'
                    : owner +
                      ' and ' +
                      spare +
                      ' would each have weight 1. Nothing has been signed.'
                  : data.source === 'Demo' &&
                      owner &&
                      data.offline.length === 1 &&
                      data.offline[0] === keys.Owner
                    ? owner + ' is missing. Preview adding a spare key.'
                    : 'Toggle any key to test a loss.'}
              </p>
            </div>
            <Diagram
              data={data}
              setLost={changeLoss}
              view={(view) => setData({ ...data, view })}
              details={() => setModal('details')}
              edit={() => setModal('edit')}
              load={() => setModal('load')}
            />
            <DeviceDrill
              data={data}
              setLost={(ids) => {
                changeLoss(ids)
                window.scrollTo(0, 0)
              }}
              test={() => nav('goals')}
              assign={(groups) => setData({ ...data, groups })}
            />
            <section className="note check">
              <div>
                <h3>
                  <Fingerprint />
                  Can your team still sign?
                </h3>
                <p>
                  {live
                    ? 'Verify fresh SEP-0053 signatures for the snapshot read at ' +
                      new Date(data.readAt!).toLocaleTimeString() +
                      '. Reload if the account has changed.'
                    : 'Practice with temporary keys or load a Testnet account.'}
                </p>
              </div>
              <button className="btn" onClick={() => setModal('check')}>
                {live ? 'Start check-in' : 'Practice check-in'}
                <ArrowRight />
              </button>
            </section>
            <footer>
              <a href="#devices">Laptop drill</a>
              Testnet only · No transaction signing or broadcasting
              <button className="link" onClick={reset}>
                Reset demo
              </button>
            </footer>
          </>
        )}
      </main>
      {modal && (
        <Dialog title={titles[modal]} close={close}>
          {modal === 'quick' && <QuickDrill finish={close} />}
          {modal === 'load' && (
            <Loader onLoad={onLoad} reset={reset} join={() => setModal('join')} />
          )}
          {modal === 'edit' && <Editor state={data} save={save} />}
          {modal === 'join' && (
            <Suspense fallback={<p>Opening check-in…</p>}>
              <JoinDrill />
            </Suspense>
          )}
          {modal === 'details' && <Details state={data} />}
          {modal === 'check' && (
            <Suspense fallback={<p>Opening check-in…</p>}>
              <Checkins state={data} goals={goals} />
            </Suspense>
          )}
        </Dialog>
      )}
    </>
  )
}
const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
