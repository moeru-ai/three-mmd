/* eslint-disable @masknet/no-top-level -- worker entry point: wiring the scope is the whole module */
import type { AmmoWorkerInboundMessage } from './worker-protocol'

import { createAmmoWorkerHandler } from './worker-transport'

interface WorkerScope {
  addEventListener: (type: 'message', listener: (event: { data: AmmoWorkerInboundMessage }) => void) => void
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}

const scope: WorkerScope = globalThis as WorkerScope

const handler = createAmmoWorkerHandler({
  postMessage: (message, transfer) => scope.postMessage(message, transfer),
})

scope.addEventListener('message', (event) => {
  void handler.handleMessage(event.data)
})

const delay = async (ms: number) => {
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    void timer
  })
}

// SAB mode: sleep in Atomics.wait until the main thread notifies a new
// frame. The loop must yield to the event loop every iteration so queued
// onmessage events (init, dispose, ...) drain; a bare Atomics.wait loop
// would starve them and spin the CPU while the core is not ready.
const runSabLoop = async () => {
  while (!handler.isDisposed()) {
    if (handler.isReadyForSab()) {
      try {
        handler.waitForSabWork(50)
      }
      catch {
        // waitForSabWork already reports errors via ammo:error.
      }
      await delay(0)
    }
    else {
      await delay(5)
    }
  }
}

void runSabLoop()
