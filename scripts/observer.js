/* global window, performance, PerformanceObserver, requestAnimationFrame, addEventListener, WebGL2RenderingContext */
// Loaded by Playwright only. Keeping this in browser JavaScript avoids
// serialising Node transpiler helpers in an isolated page.
;(() => {
  const active = () => sample.since > 0
  const sample = window.__timing = {
    since: 0, gaps: [], inputs: [], paint: [], tasks: [], animation: [], compiles: [],
    primitive: 0, linked: 0,
    start() {
      sample.since = performance.now()
      previous = 0
    },
    read() {
      return {
        elapsed: performance.now() - sample.since, since: sample.since,
        gaps: sample.gaps.splice(0), inputs: sample.inputs.splice(0),
        paint: sample.paint.splice(0), tasks: sample.tasks.splice(0),
        animation: sample.animation.splice(0), compiles: sample.compiles.splice(0),
        linked: sample.linked, primitive: sample.primitive,
        heap: performance.memory?.usedJSHeapSize ?? 0,
      }
    },
  }
  let previous = 0
  function sampleFrame(stamp) {
    if (active() && previous > 0 && stamp - previous > 33)
      sample.gaps.push([previous, stamp - previous])
    previous = stamp
    requestAnimationFrame(sampleFrame)
  }
  requestAnimationFrame(sampleFrame)
  for (const type of ['keydown', 'pointerdown']) {
    addEventListener(type, e => {
      if (!active()) return
      const delay = performance.now() - e.timeStamp
      requestAnimationFrame(() => sample.inputs.push({
        at: e.timeStamp, key: e.code || e.type, delay,
        callback: performance.now() - e.timeStamp,
      }))
    }, { capture: true, passive: true })
  }
  const observer = (type, action) => {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) return
    new PerformanceObserver(list => {
      for (const entry of list.getEntries())
        if (active() && entry.startTime >= sample.since) action(entry)
    }).observe(type === 'event' ? { type, durationThreshold: 16 } : { type })
  }
  observer('longtask', e => sample.tasks.push({ at: e.startTime, ms: e.duration, kind: e.name }))
  observer('event', e => {
    if (e.name === 'keydown' || e.name === 'pointerdown')
      sample.paint.push({ at: e.startTime, ms: e.duration, name: e.name, handler: e.processingEnd - e.processingStart })
  })
  observer('long-animation-frame', e => sample.animation.push({
    at: e.startTime, ms: e.duration, blocking: e.blockingDuration,
    render: e.renderStart, layout: e.styleAndLayoutStart,
    scripts: e.scripts.map(x => ({
      by: x.invoker, fn: x.sourceFunctionName, ms: x.duration, forced: x.forcedStyleAndLayoutDuration,
    })),
  }))
  if (typeof WebGL2RenderingContext === 'undefined') return
  const gl = WebGL2RenderingContext.prototype
  for (const name of ['compileShader', 'linkProgram']) {
    const api = gl[name]
    gl[name] = function (object) {
      const start = performance.now()
      api.call(this, object)
      if (name === 'linkProgram') sample.linked++
      else sample.primitive++
      if (active()) sample.compiles.push({ at: start, name, ms: performance.now() - start })
    }
  }
})()
