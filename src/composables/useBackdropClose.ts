import { isTextField } from '@/utils/textField'

const isBackdrop = (target: EventTarget | null) =>
  target instanceof HTMLElement && 'backdrop' in target.dataset

/**
 * Closes a dialog that fills the window by a click beside its content: Reka only knows clicks
 * outside the dialog, and there is no outside. Every empty surface carries `data-backdrop`.
 *
 * The press has to start there too, as a stroke drawn off the image ends in a click on what is
 * behind it. A press that leaves a text field or an open list does only that.
 */
export const useBackdropClose = (close: () => void) => {
  let isPressed = false

  // In the capture phase, before the same press closes the list or blurs the field.
  const handlePress = (event: PointerEvent) => {
    const dialog = event.currentTarget
    isPressed =
      isBackdrop(event.target) &&
      !isTextField(document.activeElement) &&
      !(dialog instanceof HTMLElement && dialog.querySelector('[aria-expanded="true"]'))
  }

  const handleClick = (event: MouseEvent) => {
    // The second click of a double click on what opened the dialog lands here already.
    const isDoubleClick = event.detail > 1
    if (isPressed && !isDoubleClick && isBackdrop(event.target)) close()
    isPressed = false
  }

  return { handlePress, handleClick }
}
