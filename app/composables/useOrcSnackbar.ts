export interface OrcUndoAction {
  label?: string
  run: () => Promise<void>
}

export function useOrcSnackbar() {
  const message = useState<string>('orc-snackbar-message', () => '')
  const kind = useState<'status' | 'alert'>('orc-snackbar-kind', () => 'status')
  const actionKey = useState<number>('orc-snackbar-action-key', () => 0)
  const undoAction = useState<OrcUndoAction | null>('orc-snackbar-undo-action', () => null)
  const undoing = useState<boolean>('orc-snackbar-undoing', () => false)

  function clear() {
    if (undoing.value) return
    message.value = ''
    undoAction.value = null
  }

  function notifyStatus(nextMessage: string) {
    undoAction.value = null
    kind.value = 'status'
    message.value = nextMessage
    actionKey.value += 1
  }

  function notifyError(nextMessage: string) {
    undoAction.value = null
    kind.value = 'alert'
    message.value = nextMessage
    actionKey.value += 1
  }

  function notifyUndoable(nextMessage: string, action: OrcUndoAction) {
    undoAction.value = action
    kind.value = 'status'
    message.value = nextMessage
    actionKey.value += 1
  }

  async function triggerUndo() {
    const current = undoAction.value
    if (!current || undoing.value) return

    undoing.value = true
    try {
      await current.run()
      undoAction.value = null
      kind.value = 'status'
      message.value = 'Ação desfeita.'
      actionKey.value += 1
    } catch (err: any) {
      undoAction.value = null
      kind.value = 'alert'
      message.value = err?.message ?? 'Não foi possível desfazer a ação.'
      actionKey.value += 1
    } finally {
      undoing.value = false
    }
  }

  return {
    message,
    kind,
    actionKey,
    undoAction,
    undoing,
    clear,
    notifyStatus,
    notifyError,
    notifyUndoable,
    triggerUndo,
  }
}