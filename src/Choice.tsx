import { useId, useState, useLayoutEffect, type ComponentType } from 'react'
import * as Select from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import './choice.css'

type Option = { value: string; label: string; address?: string }
type Props = {
  label: string
  value: string
  options: Option[]
  disabled?: boolean
  onChange: (value: string) => void
  icon?: ComponentType
  className?: string
}

export function Choice({
  label,
  value,
  options,
  disabled,
  onChange,
  icon: Icon,
  className = '',
}: Props) {
  const id = useId()
  // A modal dialog makes content portaled to document.body inert.
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (!open || !trigger) return
    // Keep the menu portal interactive, but remove the obscured page or
    // dialog content from keyboard navigation until the list closes.
    const background = trigger.closest<HTMLElement>('.modal, #root')
    if (!background || background.inert) return
    background.inert = true
    return () => {
      background.inert = false
    }
  }, [open, trigger])
  const selected = options.find((o) => o.value === value)
  return (
    <div className={'choice ' + className}>
      <label htmlFor={id}>{label}</label>
      <Select.Root
        open={open}
        onOpenChange={setOpen}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
      >
        <Select.Trigger
          id={id}
          ref={setTrigger}
          className="choice-trigger"
          aria-describedby={selected?.address ? id + '-address' : undefined}
        >
          {Icon && (
            <span className="choice-icon" aria-hidden>
              <Icon />
            </span>
          )}
          <Select.Value>{selected?.label}</Select.Value>
          <Select.Icon className="choice-arrow">
            <ChevronDown aria-hidden />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={trigger?.closest('dialog') ?? undefined}>
          <Select.Content
            className="choices"
            position="popper"
            sideOffset={6}
            collisionPadding={10}
            align="end"
            aria-label={label}
          >
            <div className="sheet-caption" aria-hidden>
              {label}
            </div>
            <Select.ScrollUpButton className="choice-scroll">
              <ChevronUp aria-hidden />
            </Select.ScrollUpButton>
            <Select.Viewport className="choice-options">
              {options.map((o) => (
                <Select.Item
                  className="choice-item"
                  key={o.value}
                  value={o.value}
                  textValue={o.label}
                  aria-description={o.address}
                >
                  <span>
                    <Select.ItemText>{o.label}</Select.ItemText>
                    {o.address && (
                      <code>
                        {o.address.slice(0, 10)}…{o.address.slice(-10)}
                      </code>
                    )}
                  </span>
                  <Select.ItemIndicator>
                    <Check aria-hidden />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="choice-scroll">
              <ChevronDown aria-hidden />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
      {selected?.address && (
        <code className="chosen-address" id={id + '-address'}>
          {selected.address}
        </code>
      )}
    </div>
  )
}
