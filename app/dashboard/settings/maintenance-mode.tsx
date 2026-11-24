'use client'

import { useEffect, useState } from 'react'
import {
  getMaintenanceStatus,
  saveMaintenanceMode,
  type MaintenanceStatus,
} from '@/app/actions/maintenance'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

export function MaintenanceModeCard() {
  const [status, setStatus] = useState<MaintenanceStatus | null>(null)
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState<boolean | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)

  useEffect(() => {
    getMaintenanceStatus()
      .then((next) => {
        setStatus(next)
        setMessage(next.message === next.defaultMessage ? '' : next.message)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
  }, [])

  const save = async (enabled: boolean) => {
    setIsSaving(true)
    setError(null)
    setSavedNote(null)
    const result = await saveMaintenanceMode({ enabled, message })
    setIsSaving(false)
    setConfirming(null)
    if ('error' in result) {
      setError(result.error ?? 'Failed to save maintenance mode')
      return
    }
    setStatus((prev) => (prev ? { ...prev, ...result.state } : prev))
    setSavedNote(enabled ? 'Maintenance mode is on.' : 'Maintenance mode is off.')
  }

  const enabled = Boolean(status?.enabled)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3">
          Maintenance Mode
          {status ? (
            <Badge variant={enabled ? 'destructive' : 'secondary'}>
              {enabled ? 'On: app ordering is closed' : 'Off'}
            </Badge>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>While maintenance mode is on:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>New orders, card payments and plan purchases are refused with the message below.</li>
            <li>Locations lose their &quot;Open&quot; badge in the app.</li>
            <li>
              The live queue pauses: nobody new is called up, open QR timers stop counting down,
              and kiosk scans are held. Customers keep their place.
            </li>
            <li>
              When you turn it off, the queue carries on and any open QR gets a fresh full timer.
            </li>
          </ul>
          <p>
            Orders already paid in the 10 minutes before you switch it on can still be placed,
            so nobody is charged without a drink. They wait in the paused queue.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="maintenance_message">Message shown to customers</Label>
          <Textarea
            id="maintenance_message"
            value={message}
            maxLength={300}
            placeholder={status?.defaultMessage}
            onChange={(event) => setMessage(event.target.value)}
            disabled={!status || isSaving}
          />
          <p className="text-xs text-muted-foreground">
            Leave empty to use the default (greyed out in the box). {message.length}/300
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <>
              <Button variant="default" disabled={!status || isSaving} onClick={() => setConfirming(false)}>
                Turn off maintenance mode
              </Button>
              <Button variant="outline" disabled={!status || isSaving} onClick={() => void save(true)}>
                {isSaving ? 'Saving...' : 'Save message'}
              </Button>
            </>
          ) : (
            <Button variant="destructive" disabled={!status || isSaving} onClick={() => setConfirming(true)}>
              Turn on maintenance mode
            </Button>
          )}
        </div>

        {savedNote ? <p className="text-sm text-emerald-700">{savedNote}</p> : null}
        {error ? (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
        ) : null}

        <AlertDialog
          open={confirming !== null}
          onOpenChange={(open) => {
            if (!open) setConfirming(null)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {confirming ? 'Turn on maintenance mode?' : 'Turn off maintenance mode?'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {confirming
                  ? 'Customers will not be able to order or pay in the app, and the live queue pauses until you turn it off.'
                  : 'Customers can order again and the live queue carries on straight away.'}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={isSaving}
                onClick={(event) => {
                  event.preventDefault()
                  if (confirming !== null) void save(confirming)
                }}
              >
                {isSaving ? 'Saving...' : confirming ? 'Turn on' : 'Turn off'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
