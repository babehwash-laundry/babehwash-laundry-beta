import type { WorkspaceSetupStatus } from '@babehwash-laundry-beta/shared/contracts'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { refreshActiveSessionProfile } from '@/lib/organizations'
import {
  buildSetupStepViewItems,
  calculateSetupProgressPercent,
  fetchWorkspaceSetupStatus,
  resolveNextPendingStep,
  runWorkspaceSetupStep,
  workspaceSetupQueryKey,
  type SetupFailedStepState,
  type SetupStepViewItem,
  type WorkspaceSetupPhase,
} from '@/lib/setup'

export type UseWorkspaceSetupRunnerOptions = {
  organizationId: string
  initialSetup?: WorkspaceSetupStatus | null
  enabled?: boolean
  completionPathname?: string
}

export type UseWorkspaceSetupRunnerResult = {
  phase: WorkspaceSetupPhase
  setup: WorkspaceSetupStatus | null
  steps: SetupStepViewItem[]
  progressPercent: number
  isComplete: boolean
  errorMessage: string | null
  failedStep: SetupFailedStepState | null
  retry: () => void
}

function getSetupErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim().length > 0 ? error.message : fallback
}

/** Runs pending workspace seeding steps strictly sequentially to respect Hyperdrive max:1 pooling. */
export function useWorkspaceSetupRunner({
  organizationId,
  initialSetup = null,
  enabled = true,
  completionPathname = '/',
}: UseWorkspaceSetupRunnerOptions): UseWorkspaceSetupRunnerResult {
  const queryClient = useQueryClient()
  const router = useRouter()

  const [phase, setPhase] = useState<WorkspaceSetupPhase>(initialSetup ? 'running' : 'loading')
  const [setup, setSetup] = useState<WorkspaceSetupStatus | null>(initialSetup)
  const [activeStepId, setActiveStepId] = useState<SetupFailedStepState['id'] | null>(null)
  const [failedStep, setFailedStep] = useState<SetupFailedStepState | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [runAttempt, setRunAttempt] = useState(0)

  const mountedRef = useRef(true)
  // Guard keyed by `${organizationId}:${runAttempt}` so React StrictMode never double-fires a step.
  const startedKeyRef = useRef<string | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const finalizeSessionAfterSetup = useCallback(async () => {
    await refreshActiveSessionProfile({
      queryClient,
      router,
      pathname: completionPathname,
    })
    await queryClient.invalidateQueries({ queryKey: ['vouchers'] })
  }, [completionPathname, queryClient, router])

  useEffect(() => {
    if (!enabled || !organizationId) return

    const attemptKey = `${organizationId}:${runAttempt}`
    if (startedKeyRef.current === attemptKey) return
    startedKeyRef.current = attemptKey

    const seedStatus =
      runAttempt === 0 && initialSetup !== null && initialSetup.organizationId === organizationId
        ? initialSetup
        : null

    const executeSequence = async () => {
      if (mountedRef.current) {
        setErrorMessage(null)
        setFailedStep(null)
        setActiveStepId(null)
        setPhase(seedStatus ? 'running' : 'loading')
      }

      let currentSetup: WorkspaceSetupStatus
      try {
        currentSetup = seedStatus ?? (await fetchWorkspaceSetupStatus(organizationId))
      } catch (error) {
        if (!mountedRef.current) return
        setErrorMessage(getSetupErrorMessage(error, 'Gagal memeriksa status penyiapan organisasi.'))
        setPhase('error')
        return
      }

      queryClient.setQueryData(workspaceSetupQueryKey(organizationId), currentSetup)
      if (mountedRef.current) {
        setSetup(currentSetup)
      }

      while (currentSetup.needsSetup) {
        const nextStep = resolveNextPendingStep(currentSetup)
        if (!nextStep) break

        if (mountedRef.current) {
          setActiveStepId(nextStep.id)
          setPhase('running')
        }

        try {
          const result = await runWorkspaceSetupStep(nextStep.id, organizationId)
          currentSetup = result.setup
          queryClient.setQueryData(workspaceSetupQueryKey(organizationId), currentSetup)
          if (mountedRef.current) {
            setSetup(currentSetup)
            setActiveStepId(null)
          }
        } catch (error) {
          if (!mountedRef.current) return
          const message = getSetupErrorMessage(
            error,
            `Gagal menyiapkan ${nextStep.label.toLowerCase()}.`,
          )
          setActiveStepId(null)
          setFailedStep({ id: nextStep.id, message })
          setErrorMessage(message)
          setPhase('error')
          return
        }
      }

      if (mountedRef.current) {
        setActiveStepId(null)
        setPhase('finalizing')
      }

      try {
        await finalizeSessionAfterSetup()
      } catch (error) {
        if (!mountedRef.current) return
        setErrorMessage(
          getSetupErrorMessage(error, 'Data awal sudah siap, tetapi sesi gagal diperbarui.'),
        )
        setPhase('error')
        return
      }

      if (mountedRef.current) {
        setPhase('complete')
      }
    }

    void executeSequence()
  }, [enabled, finalizeSessionAfterSetup, initialSetup, organizationId, queryClient, runAttempt])

  const retry = useCallback(() => {
    setRunAttempt((current) => current + 1)
  }, [])

  const steps = useMemo(
    () => buildSetupStepViewItems(setup, activeStepId, failedStep),
    [activeStepId, failedStep, setup],
  )

  const progressPercent = useMemo(() => {
    if (phase === 'complete' || phase === 'finalizing') return 100
    return calculateSetupProgressPercent(steps, { loaded: setup !== null })
  }, [phase, setup, steps])

  return {
    phase,
    setup,
    steps,
    progressPercent,
    isComplete: phase === 'complete',
    errorMessage,
    failedStep,
    retry,
  }
}
